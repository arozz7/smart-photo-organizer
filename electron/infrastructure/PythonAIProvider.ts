import { spawn, ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import logger from '../logger';
import { IService } from '../core/interfaces/IService';
import { IAIProvider, RequestOptions } from '../core/interfaces/IAIProvider';
import { RequestScheduler } from './RequestScheduler';
import { RequestNotAnswered, type NotAnsweredReason } from '../core/interfaces/RequestNotAnswered';
import { saveAnalysisResult } from '../core/services/AnalysisResultSaver';
import { isEngineUnable } from '../core/services/engineUnable';
import { ConfigService } from '../core/services/ConfigService';
import { getAISettings, getLibraryPath } from '../store'; // ConfigService later

/** How long the engine may take to finish its current command and exit once its input is closed. */
const EXIT_GRACE_MS = 3000;

interface PendingRequest {
    resolve: (v: any) => void;
    reject: (err: any) => void;
    payload: any;
    /** Whether the request has been written to the engine (a background request waits in line first). */
    written: boolean;
    finish?: () => void;
}

export class PythonAIProvider implements IAIProvider, IService {
    private process: ChildProcess | null = null;
    private mainWindow: BrowserWindow | null = null;
    private pending = new Map<number, PendingRequest>();
    /** Analyses that timed out: an answer that still arrives is saved as it was asked for. */
    private readonly overdueAnalyses = new Map<number, any>();
    private lastRequestId = 0;
    /** The engine while stop() waits for it to exit, so the quit deadline can still end it. */
    private stoppingProcess: ChildProcess | null = null;
    /** Decides when each request is written to the engine (background work waits for requests the user is waiting for). */
    private readonly scheduler = new RequestScheduler();
    private isShuttingDown = false;

    // [Phase 65] HTTP fallback for standalone backend mode
    private httpFallbackEnabled = false;
    private apiBaseUrl = 'http://localhost:3001';
    private standaloneCheckDone = false;

    constructor() { }

    setMainWindow(win: BrowserWindow) {
        this.mainWindow = win;
    }

    async start() {
        let pythonPath: string;
        let args: string[];

        // This relies on getLibraryPath logic which was in store.ts. 
        // We will assume it's passed or available. 
        // For now importing store.
        const LIBRARY_PATH = getLibraryPath();

        if (app.isPackaged) {
            pythonPath = path.join(process.resourcesPath, 'python-bin', 'smart-photo-ai', 'smart-photo-ai.exe');
            args = [];
        } else {
            pythonPath = path.join(process.env.APP_ROOT!, 'src', 'python', '.venv', 'Scripts', 'python.exe');
            const scriptPath = path.join(process.env.APP_ROOT!, 'src', 'python', 'main.py');
            args = [scriptPath];
        }

        logger.info(`[PythonAIProvider] Starting Python Backend: ${pythonPath}`);
        this.isShuttingDown = false;

        this.process = spawn(pythonPath, args, {
            stdio: ['pipe', 'pipe', 'pipe'],
            env: {
                ...process.env,
                API_MODE: undefined, // [Phase 65] Ensure IPC mode, not HTTP
                IS_DEV: app.isPackaged ? 'false' : 'true',
                HF_HUB_DISABLE_SYMLINKS_WARNING: '1',
                LIBRARY_PATH: LIBRARY_PATH,
                LOG_PATH: path.join(app.getPath('userData'), 'logs'),
                PYTORCH_CUDA_ALLOC_CONF: 'expandable_segments:True'
            }
        });

        this.setupListeners();

        // Initial Config
        setTimeout(() => this.syncSettings(), 2000);
    }

    private setupListeners() {
        const child = this.process;
        if (!child) return;
        // Without these listeners a write to an engine that just died, or an engine that cannot start, ends the app.
        child.stdin?.on?.('error', error => logger.warn(`[PythonAIProvider] Could not write to the engine: ${error.message}`));
        child.on('error', error => logger.error(`[PythonAIProvider] Engine process error: ${error.message}`));

        if (child.stdout) {
            const reader = createInterface({ input: child.stdout });
            reader.on('line', async (line) => {
                try {
                    const message = JSON.parse(line);
                    this.handleMessage(message);
                } catch (e) {
                    logger.info('[Python Raw]', line);
                }
            });
        }

        if (child.stderr) {
            child.stderr.on('data', (data) => {
                const msg = data.toString();
                if (msg.toLowerCase().includes('error')) {
                    logger.error(`[Python Error] ${msg}`);
                } else {
                    // Filter noisy logs
                    if (msg.includes('Applied providers:')) {
                        logger.debug(`[Python Debug] ${msg}`);
                        // Extract just the providers list for INFO
                        const providersMatch = msg.match(/Applied providers: (\[.*?\])/);
                        if (providersMatch) {
                            logger.info(`[Python Log] Applied providers: ${providersMatch[1]}`);
                        } else {
                            logger.info(`[Python Log] Applied providers (details in debug)`);
                        }
                    } else if (msg.includes('model ignore:')) {
                        logger.debug(`[Python Debug] ${msg}`);
                        // Summarize
                        const parts = msg.split('model ignore:');
                        const details = parts[1] || '';
                        // Try to get model name/path
                        logger.info(`[Python Log] Model ignored: ${details.trim().split(' ')[0]}...`);
                    } else if (msg.includes('find model:')) {
                        logger.debug(`[Python Debug] ${msg}`);
                        const parts = msg.split('find model:');
                        const details = parts[1] || '';
                        logger.info(`[Python Log] Found model: ${details.trim().split(' ')[0]}...`);
                    } else {
                        logger.info(`[Python Log] ${msg}`);
                    }
                }
            });
        }

        child.on('close', (code) => {
            logger.warn(`Python process exited with code ${code}`);
            // After stop() or a restart this is the old engine: stop() settles its requests.
            if (this.process !== child) return;
            this.process = null;
            if (this.pending.size > 0) {
                logger.error(`[PythonAIProvider] Python process died with ${this.pending.size} pending request(s) — rejecting them.`);
            }
            this.endPending('exited');
        });
    }

    /** Rejects pending requests as not answered (all of them, or only those never written). */
    private endPending(reason: NotAnsweredReason, only: (request: PendingRequest) => boolean = () => true) {
        for (const [id, request] of [...this.pending]) {
            if (!only(request)) continue;
            this.pending.delete(id);
            request.reject(new RequestNotAnswered(reason));
        }
        if (this.pending.size === 0) this.scheduler.reset();
        if (reason === 'exited') this.overdueAnalyses.clear();
    }

    private async handleMessage(message: any) {
        // 1. Resolve Promises. Only the request number identifies an answer; a progress report is not one.
        const resId = message.reqId ?? message.payload?.reqId;
        const request = message.type === 'download_progress' ? undefined : this.pending.get(resId);
        if (request) {
            this.pending.delete(resId);
            request.finish?.(); // the engine is free for the next request in line
        }

        // 2. A photo analysis is saved before whoever asked hears of it, also when the answer comes after the asker
        // stopped waiting.
        if (message.type === 'analysis_result') {
            const asked = request?.payload ?? this.overdueAnalyses.get(resId);
            this.overdueAnalyses.delete(resId);
            if (!asked) return; // not an answer to anything this app asked for
            if (message.photoId !== undefined) {
                const receivedAt = Date.now();
                try {
                    await saveAnalysisResult(message, asked, this);
                } catch (error) {
                    request?.reject(error);
                    return;
                }
                logger.info(`[Timing] Photo ${message.photoId}: result handled in ${Date.now() - receivedAt} ms`);
            }
            if (!request) message.late = true;
            if (message.error && isEngineUnable(message.error)) message.unfinished = true; // the photo stays queued
        }

        if (request) {
            if (message.error) request.reject(message.error);
            else request.resolve(message);
        }

        // Check shutdown state before attempting to send to UI
        if (this.isShuttingDown || !this.mainWindow || this.mainWindow.isDestroyed()) {
            return;
        }

        // 3. Notify UI
        if (this.mainWindow && ['scan_result', 'tags_result', 'analysis_result'].includes(message.type)) {
            this.mainWindow.webContents.send('ai:scan-result', message);
        }
        if (this.mainWindow && ['download_progress', 'download_result'].includes(message.type)) {
            this.mainWindow.webContents.send('ai:model-progress', message);
        }
    }

    /**
     * Stops the engine without cutting off what it is doing: requests still in line are refused, its input is closed, and
     * it gets a few seconds to finish its current command (the answer is still delivered) before it is ended.
     */
    async stop(): Promise<void> {
        this.isShuttingDown = true;
        const child = this.process;
        this.process = null; // new requests are refused from here on
        this.endPending('shutdown', request => !request.written);
        if (child) {
            logger.info('[PythonAIProvider] Stopping Python Backend...');
            this.stoppingProcess = child;
            await this.closeEngine(child);
            this.stoppingProcess = null;
        }
        this.endPending('shutdown');
    }

    private closeEngine(child: ChildProcess): Promise<void> {
        return new Promise(resolve => {
            const timer = setTimeout(() => {
                logger.warn('[PythonAIProvider] The engine did not exit in time; ending it.');
                child.kill();
                resolve();
            }, EXIT_GRACE_MS);
            child.once('close', () => {
                clearTimeout(timer);
                resolve();
            });
            child.stdin?.end();
        });
    }

    /** Ends the engine at once. For the quit deadline: an engine left behind would keep the GPU and the library. */
    killNow(): void {
        this.process?.kill();
        this.stoppingProcess?.kill();
    }

    syncSettings() {
        const aiSettings = getAISettings();
        const vlmEnabled = aiSettings.aiProfile === 'high';
        this.sendCommand('update_config', { config: { ...aiSettings, vlmEnabled } });
    }

    sendCommand(type: string, payload: any) {
        if (this.process && this.process.stdin) {
            this.process.stdin.write(JSON.stringify({ type, payload }) + '\n');
        }
    }

    // [Phase 65] Check if standalone backend is running (HTTP mode)
    async checkStandaloneBackend(): Promise<boolean> {
        if (this.standaloneCheckDone) return this.httpFallbackEnabled;

        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 2000);

            const response = await fetch(`${this.apiBaseUrl}/api/v1/health`, {
                method: 'GET',
                signal: controller.signal
            });
            clearTimeout(timeout);

            if (response.ok) {
                logger.info('[PythonAIProvider] Standalone backend detected at ' + this.apiBaseUrl);
                this.httpFallbackEnabled = true;
            }
        } catch {
            // Standalone not available - use IPC mode
            this.httpFallbackEnabled = false;
        }

        this.standaloneCheckDone = true;
        return this.httpFallbackEnabled;
    }

    // [Phase 65] Send HTTP request to standalone backend
    private async sendHttpRequest(type: string, payload: any, timeoutMs: number): Promise<any> {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);

        try {
            // Map command types to API endpoints
            let endpoint = '/api/v1/command';
            let method = 'POST';
            let body: string | undefined = JSON.stringify({ type, ...payload });

            // Debug-specific endpoints
            if (type === 'analyze_image') {
                endpoint = '/api/v1/debug/detect-faces';
                body = JSON.stringify({ imagePath: payload.filePath, ...payload });
            } else if (type === 'get_system_status') {
                endpoint = '/api/v1/status';
                method = 'GET';
                body = undefined;
            } else if (type === 'health_check') {
                endpoint = '/api/v1/health';
                method = 'GET';
                body = undefined;
            } else if (type === 'update_config') {
                endpoint = '/api/v1/debug/config';
                body = JSON.stringify(payload.config || payload);
            }

            const response = await fetch(`${this.apiBaseUrl}${endpoint}`, {
                method,
                headers: body ? { 'Content-Type': 'application/json' } : undefined,
                body,
                signal: controller.signal
            });

            clearTimeout(timeout);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            return await response.json();
        } finally {
            clearTimeout(timeout);
        }
    }

    sendRequest(type: string, payload: any, timeoutMs = 120000, options?: RequestOptions): Promise<any> {
        // [Phase 65] Use HTTP if standalone backend is running
        if (this.httpFallbackEnabled) {
            return this.sendHttpRequest(type, payload, timeoutMs);
        }

        // Default: IPC mode. The scheduler writes the request when it is its turn (background work waits for foreground requests) and starts
        // the timeout then. Every request ends exactly once: with the engine's answer or error, or as RequestNotAnswered.
        if (!this.process) {
            return Promise.reject(new RequestNotAnswered(this.isShuttingDown ? 'shutdown' : 'exited'));
        }
        return new Promise((resolve, reject) => {
            const requestId = ++this.lastRequestId;
            const request: PendingRequest = { resolve, reject, payload, written: false };
            this.pending.set(requestId, request);
            const turn = this.scheduler.schedule({
                lane: options?.lane ?? 'foreground',
                timeoutMs,
                start: () => {
                    request.written = true;
                    this.sendCommand(type, { ...payload, reqId: requestId });
                },
                onTimeout: () => {
                    if (!this.pending.delete(requestId)) return;
                    if (type === 'analyze_image') this.overdueAnalyses.set(requestId, payload);
                    reject(new RequestNotAnswered('timeout'));
                },
            });
            request.finish = turn.finish;
        });
    }

    // IAIProvider Implementation
    async analyzeImage(filePath: string, options?: any): Promise<any> {
        const settings = ConfigService.getSettings();
        // Inject advanced settings
        const payload = {
            filePath,
            config: settings.advancedFace,
            ...options
        };
        return this.sendRequest('analyze_image', payload);
    }

    async clusterFaces(
        faces: { id: number; descriptor: number[]; pose_yaw?: number | null }[],
        eps?: number,
        minSamples?: number,
        anchorOnlyFrontal = false,
        timeoutMs = 900000,
        requestOptions?: RequestOptions
    ): Promise<any> {
        return this.sendRequest('cluster_faces', { faces, eps, minSamples, anchor_only_frontal: anchorOnlyFrontal }, timeoutMs, requestOptions);
    }

    async searchFaces(descriptors: number[][], k?: number, threshold?: number, timeoutMs = 300000): Promise<{ id: number; distance: number; }[][]> {
        const res = await this.sendRequest('batch_search_index', { descriptors, k, threshold }, timeoutMs);
        if (res.error) throw new Error(res.error);
        return res.results;
    }

    async generateThumbnail(filePath: string, options?: any): Promise<any> {
        return this.sendRequest('generate_thumbnail', { filePath, ...options });
    }

    async rotateImage(_filePath: string, _rotation: number): Promise<any> {
        return Promise.resolve();
    }

    async checkStatus(options: any = {}): Promise<any> {
        return this.sendRequest('get_system_status', options, 15000);
    }

    // Custom helper
    addToIndex(faces: { id: number, descriptor: number[] }[]) {
        this.sendCommand('add_faces_to_vector_index', { faces });
    }

    /**
     * Extract age and pose from a face crop for age/pose backfill.
     * Used by BackgroundAgeRescanService.
     */
    async extractAgeFromFace(faceData: {
        faceId: number;
        photoId: number;
        filePath: string;
        previewPath: string | null;
        box: string;
    }, requestOptions?: RequestOptions): Promise<{
        age: number | null;
        gender: string | null;
        poseYaw: number | null;
        posePitch: number | null;
        poseRoll: number | null;
        descriptorV2: number[] | null;
        failureReason: string | null
    }> {
        try {
            const result = await this.sendRequest('extract_age', {
                faceId: faceData.faceId,
                photoId: faceData.photoId,
                filePath: faceData.filePath,
                previewPath: faceData.previewPath,
                box: faceData.box
            }, 30000, requestOptions);

            if (result.error) {
                throw new Error(result.error);
            }

            return {
                age: result.age ?? null,
                gender: result.gender ?? null,
                poseYaw: result.poseYaw ?? null,
                posePitch: result.posePitch ?? null,
                poseRoll: result.poseRoll ?? null,
                descriptorV2: result.descriptorV2 ?? null,
                failureReason: result.failureReason ?? null
            };
        } catch (e) {
            if (e instanceof RequestNotAnswered) throw e;
            const msg = e instanceof Error ? e.message : String(e);
            logger.error(`[PythonAIProvider] extractAgeFromFace failed:`, e);
            return { age: null, gender: null, poseYaw: null, posePitch: null, poseRoll: null, descriptorV2: null, failureReason: `exception:${msg.slice(0, 50)}` };
        }
    }

    /**
     * Verify if a detected region is actually a human face using VLM.
     * Used by BackgroundVerificationService (Phase 56).
     */
    async verifyFace(imagePath: string, box: { x1: number; y1: number; x2: number; y2: number }, requestOptions?: RequestOptions): Promise<{
        is_face: boolean | null;
        confidence: number;
        reason?: string;
        suggested_metadata?: { gender?: string; age?: number };
        error?: string;
    }> {
        try {
            const result = await this.sendRequest('verify_face', {
                imagePath,
                box
            }, 120000, requestOptions);

            if (result.error) {
                return {
                    is_face: null,
                    confidence: 0,
                    error: result.error
                };
            }

            return {
                is_face: result.is_face ?? null,
                confidence: result.confidence ?? 0,
                reason: result.reason,
                suggested_metadata: result.suggested_metadata,
                error: result.error
            };
        } catch (e) {
            if (e instanceof RequestNotAnswered) throw e;
            const msg = e instanceof Error ? e.message : String(e);
            logger.error(`[PythonAIProvider] verifyFace failed:`, e);
            return {
                is_face: null,
                confidence: 0,
                error: `exception:${msg.slice(0, 50)}`
            };
        }
    }

    /**
     * [Phase 58] Re-run face detection on a specific region to count/split faces.
     * Used when aspect ratio filter flags a potential multi-face box.
     */
    async detectFacesInRegion(
        filePath: string,
        box: { x: number; y: number; width: number; height: number },
        options: {
            orientation?: number;
            detThreshold?: number;
            detSize?: [number, number];
        } = {},
        requestOptions?: RequestOptions
    ): Promise<{
        faceCount: number;
        faces: Array<{
            box: { x: number; y: number; width: number; height: number };
            score: number;
            embedding: number[] | null;
        }>;
        error?: string;
    }> {
        try {
            const { orientation = 1, detThreshold = 0.5, detSize } = options;

            const result = await this.sendRequest('detect_faces_in_region', {
                filePath,
                box,
                orientation,
                detThreshold,
                detSize
            }, 30000, requestOptions);

            if (result.error) {
                return {
                    faceCount: 0,
                    faces: [],
                    error: result.error
                };
            }

            return {
                faceCount: result.faceCount ?? 0,
                faces: result.faces ?? [],
                error: result.error
            };
        } catch (e) {
            if (e instanceof RequestNotAnswered) throw e;
            const msg = e instanceof Error ? e.message : String(e);
            logger.error(`[PythonAIProvider] detectFacesInRegion failed:`, e);
            return {
                faceCount: 0,
                faces: [],
                error: `exception:${msg.slice(0, 50)}`
            };
        }
    }
}

export const pythonProvider = new PythonAIProvider();
