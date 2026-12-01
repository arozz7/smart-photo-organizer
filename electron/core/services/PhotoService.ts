import type { RequestOptions } from '../interfaces/IAIProvider';
import { ConfigService } from './ConfigService';
import { exiftoolTaskTimeoutMs } from './scannerSettings';
import { PhotoIdentityService } from './PhotoIdentityService';
import { promises as fs, constants as fsConstants } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { ExifTool } from 'exiftool-vendored';
import sharp from 'sharp';
import logger from '../../logger';
import { pythonProvider } from '../../infrastructure/PythonAIProvider';
import { getLibraryPath } from '../../store'; // Config later
import { isCameraRawExtension, isRawLikeExtension } from '../../utils/imageFormats';
import { imageJobs } from '../../services/image/ImageJobTracker';
import { PhotoRepository } from '../../data/repositories/PhotoRepository';
import { PendingRescanRepository } from '../../data/repositories/PendingRescanRepository';
import { RequestNotAnswered } from '../interfaces/RequestNotAnswered';
import { replaceFile } from '../../infrastructure/atomicFile';
// import { getDB } from '../../db'; // Transaction usage

export class PhotoService {
    private static _exiftool: ExifTool | null = null;
    private static _exiftoolInitPromise: Promise<ExifTool | null> | null = null;
    private static _scanningPhotos: Set<number> = new Set(); // Guard against concurrent scans


    static async getExifTool(): Promise<ExifTool | null> {
        if (this._exiftool) return this._exiftool;
        if (this._exiftoolInitPromise) return this._exiftoolInitPromise;

        this._exiftoolInitPromise = (async () => {
            try {
                logger.info('Initializing ExifTool in PhotoService...');
                const scanner = ConfigService.getScannerSettings();
                const taskTimeoutMillis = exiftoolTaskTimeoutMs(scanner);
                logger.info(`ExifTool worker processes: ${scanner.exiftoolProcesses}, task timeout: ${taskTimeoutMillis} ms`);
                const tool = new ExifTool({ taskTimeoutMillis, maxProcs: scanner.exiftoolProcesses });
                await tool.version();
                this._exiftool = tool;
                return tool;
            } catch (err) {
                logger.error('FAILED to initialize ExifTool.', err);
                return null;
            }
        })();
        return this._exiftoolInitPromise;
    }

    // --- PREVIEW GENERATION ---
    /**
     * @param knownTags Tags the caller already read from this file. When given, Orientation is taken from
     *   here instead of asking ExifTool again (each ExifTool round-trip costs ~30 ms).
     */
    static async extractPreview(filePath: string, previewDir: string, forceRescan = false, throwOnError = false, knownTags?: { Orientation?: unknown }): Promise<string | null> {
        const normalizedPath = filePath.replace(/\\/g, '/');
        const hash = createHash('md5').update(normalizedPath).digest('hex');
        const previewPath = path.join(previewDir, `${hash}.jpg`);

        try {
            if (!forceRescan) {
                try { await fs.access(previewPath); return previewPath; } catch { /* no preview yet: fall through and create it */ }
            }

            const ext = path.extname(filePath).toLowerCase();
            const isRaw = isRawLikeExtension(ext);
            let rotationDegrees = 0;
            let shouldRotate = false;

            // Orientation Check
            let orientation = 1;
            try {
                const tool = knownTags ? null : await this.getExifTool();
                const tags = knownTags ?? (tool ? await tool.read(filePath, ['Orientation']) : undefined);
                if (tags?.Orientation) {
                    orientation = tags.Orientation as number; // Keep raw value for Python
                    const val = tags.Orientation as any;
                    if (val === 3 || val.toString().includes('180')) { rotationDegrees = 180; shouldRotate = true; }
                    else if (val === 6 || val.toString().includes('90 CW')) { rotationDegrees = 90; shouldRotate = true; }
                    else if (val === 8 || val.toString().includes('270 CW')) { rotationDegrees = 270; shouldRotate = true; }
                }
            } catch (e) { /* orientation unreadable: treat as not rotated */ }

            let extracted = false;

            // 1. RAW Extraction (ExifTool)
            // [Phase 53] Skip ExifTool extraction for RAWs to force High Quality Python conversion (and correct rotation)
            // ExifTool often extracts small/embedded thumbnails which user reported as "bad quality".
            // eslint-disable-next-line no-constant-condition -- intentionally disabled (Phase 53); kept for reference
            if (isRaw && !['.tif', '.tiff'].includes(ext) && false) {
                try {
                    const toolResult = await this.getExifTool();
                    if (!toolResult) throw new Error("ExifTool unavailable");
                    const exiftool: ExifTool = toolResult!;

                    const tempPreviewPath = `${previewPath}.tmp`;
                    await exiftool.extractPreview(filePath, tempPreviewPath);
                    if (await fs.stat(tempPreviewPath).catch(() => null)) {
                        const meta = await sharp(tempPreviewPath).metadata();
                        if (meta.width && meta.width > 800) {
                            const pipeline = sharp(tempPreviewPath);
                            if (shouldRotate) pipeline.rotate(rotationDegrees);
                            await pipeline.resize(2560, 2560, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toFile(previewPath);
                            extracted = true;
                        } else {
                            logger.warn(`[PhotoService] ExifTool extracted small preview (${meta.width}x${meta.height}) for ${path.basename(filePath)}. Ignoring.`);
                        }
                    }
                    try { await fs.unlink(tempPreviewPath); } catch { /* best effort: remove the temporary file */ }
                } catch (e) { /* Fallback */ }
            }

            // 2. Sharp (never for camera RAW: it cannot decode them, and its native code can end the app)
            if (!extracted && !isCameraRawExtension(ext)) {
                try {
                    // limited and recorded, see ImageJobTracker (native sharp crashes took the whole app down)
                    await imageJobs.run('preview', filePath, async () => {
                        const pipeline = sharp(filePath, { failOn: 'none' });
                        if (shouldRotate) pipeline.rotate(rotationDegrees);
                        const resized = pipeline.resize(2560, 2560, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 });
                        // An existing preview is taken to be complete, so it must only ever appear complete.
                        await replaceFile(previewPath, temporary => resized.toFile(temporary));
                    });
                    extracted = true;
                } catch (e) { /* Fallback */ }
            }

            // 3. Python Fallback
            if (!extracted) {
                // Pass Orientation so rawpy logic knows how to rotate
                const res = await pythonProvider.generateThumbnail(filePath, { width: 2560, orientation: orientation });
                if (res.success && res.data) {
                    const image = Buffer.from(res.data, 'base64');
                    await replaceFile(previewPath, temporary => fs.writeFile(temporary, image));
                    extracted = true;
                }
            }

            if (extracted) return previewPath;
            if (throwOnError) throw new Error("Failed to generate preview");

        } catch (e) {
            logger.error(`Preview generation failed key=${filePath}`, e);
            if (throwOnError) throw e;
        }
        return null;
    }

    // --- ROTATION ---
    static async rotatePhoto(photoId: number, filePath: string, rotationDegrees: number) {
        const ext = path.extname(filePath).toLowerCase();
        const isRaw = ['.arw', '.nef', '.cr2', '.dng', '.orf', '.rw2'].includes(ext);
        const previewsDir = path.join(getLibraryPath(), 'previews');
        await fs.mkdir(previewsDir, { recursive: true });

        // Normalize Rotation (to 0, 90, 180, 270)
        // rotationDegrees from UI is usually +/- 90 increments
        // Positive = Clockwise? UI says "Right" -> +90.
        // Python used `angle = -int(rotation_angle)` so Python rotate is CCW by default? 
        // Pillow: rotate(90) is CCW. So -90 is CW.
        // If UI sends +90, Python did `rotate(-90)` (CW). Correct.

        if (isRaw) {
            logger.info(`[PhotoService] Rotating RAW file ${filePath} by ${rotationDegrees} via ExifTool`);
            const tool = await this.getExifTool();
            if (!tool) throw new Error("ExifTool unavailable for RAW rotation");

            // 1. Get Current Orientation
            const tags = await tool.read(filePath, ['Orientation']);
            let currentOrt = (tags?.Orientation as number) || 1; // Default TopLeft
            if (typeof currentOrt !== 'number') currentOrt = 1; // Fallback if string

            // 2. Calculate New Orientation
            // Orientation Values:
            // 1=Horizontal(Normal), 6=Rotate 90 CW, 3=Rotate 180, 8=Rotate 270 CW
            // (Ignoring mirrored states 2,4,5,7 for simplicity unless we want robust support)

            // Map Orientation to Degrees (CW from Normal)
            const ortToDeg: Record<number, number> = { 1: 0, 6: 90, 3: 180, 8: 270 };
            const degToOrt: Record<number, number> = { 0: 1, 90: 6, 180: 3, 270: 8 };

            const currentDeg = ortToDeg[currentOrt] || 0;
            // Add rotation (ensure positive mod 360)
            let newDeg = (currentDeg + rotationDegrees) % 360;
            if (newDeg < 0) newDeg += 360;

            const newOrt = degToOrt[newDeg] || 1;

            logger.info(`[PhotoService] Updating Orientation: ${currentOrt} (${currentDeg}°) + ${rotationDegrees}° -> ${newDeg}° (Ort: ${newOrt})`);

            // 3. Write New Orientation
            // Camera-imported RAW files commonly keep the read-only file
            // attribute — clear it so the write below doesn't fail with EPERM.
            try {
                await fs.access(filePath, fsConstants.W_OK);
            } catch {
                try {
                    await fs.chmod(filePath, 0o666);
                    logger.info(`[PhotoService] Cleared read-only attribute on ${filePath}`);
                } catch (chmodErr) {
                    logger.warn(`[PhotoService] Could not clear read-only attribute on ${filePath}: ${chmodErr}`);
                }
            }

            // Owed from here until the new faces are saved, so a quit in between is picked up at the next start.
            PendingRescanRepository.add({ photoId, filePath, orientation: newOrt });

            try {
                // Force numeric write and overwrite original
                // '-n' disables print conversion (writes raw number)
                // '-overwrite_original' prevents creating _original backups (which might cause permission issues or clutter)
                await tool.write(filePath, { Orientation: newOrt }, ['-n', '-overwrite_original']);
                logger.info(`[PhotoService] ExifTool write command completed checking verification...`);
            } catch (err: any) {
                logger.error(`[PhotoService] ExifTool write failed for ${filePath}: ${err.message}`);
                PendingRescanRepository.remove(photoId); // the file was not changed
                throw new Error(`ExifTool write failed: ${err.message}`);
            }

            // [Phase 53] Verify Write Success
            const vTags = await tool.read(filePath, ['Orientation']);
            const vOrt = vTags?.Orientation;
            if (vOrt !== newOrt) {
                logger.warn(`[PhotoService] Rotation Verification Failed! Expected ${newOrt}, got ${vOrt}. ExifTool might rely on backup tags or write failed.`);
            } else {
                logger.info(`[PhotoService] Verified Orientation Updated to ${vOrt}`);
            }

            // The Orientation tag was rewritten in the file: record its new identity (see the standard-file path below).
            await PhotoIdentityService.refreshAfterRewrite(photoId, filePath);

            // 2. Trigger Face Re-Scan
            // The file has physical dimensions of the original sensor (Landscape), but metadata says Portrait.
            // main.py needs 'orientation' to know to rotate the cv2 buffer before detection.
            logger.info(`[PhotoService] Triggering Face Re-Scan (with cleanRescan)...`);

            // Use the shared robust logic in analyzeImage
            try {
                await PhotoService.analyzeImage({
                    photoId,
                    filePath,
                    scanMode: 'FAST',
                    orientation: newOrt,
                    cleanRescan: true // <--- replaces the faces and carries the names over
                });
            } finally {
                // 4. Force Regenerate Preview, whether or not the rescan finished: the file has changed.
                // The `extractPreview` method handles rotation based on EXIF, so just calling it is enough
                await this.extractPreview(filePath, previewsDir, true, true);
            }

            return { success: true, rotated: true, method: 'exiftool' };
        } else {
            // Non-RAW: Use Python/Pillow (destructive but fine for JPG/PNG usually, or better for compat)
            logger.info(`[PhotoService] Rotating Standard file ${filePath} by ${rotationDegrees} via Python`);
            PendingRescanRepository.add({ photoId, filePath });
            let result;
            try {
                result = await pythonProvider.sendRequest('rotate_image', { photoId, filePath, rotation: rotationDegrees });
            } catch (error) {
                // With no answer the file may or may not have been rotated, so the rescan stays owed.
                if (!(error instanceof RequestNotAnswered)) PendingRescanRepository.remove(photoId);
                throw error;
            }
            if (!result || result.error || result.success === false) {
                PendingRescanRepository.remove(photoId);
                return result;
            }

            // The file's bytes changed on purpose: record its new identity so the next scan does not
            // mistake this for an edit made outside the app (which would queue a second re-analysis).
            await PhotoIdentityService.refreshAfterRewrite(photoId, filePath);

            // Trigger Face Re-Scan — the file's pixels are now physically rotated,
            // so old face boxes/embeddings no longer align with the image.
            logger.info(`[PhotoService] Triggering Face Re-Scan (with cleanRescan)...`);
            try {
                await PhotoService.analyzeImage({
                    photoId,
                    filePath,
                    scanMode: 'FAST',
                    cleanRescan: true
                });
            } finally {
                // Force Regenerate Preview — must use the same md5(filePath)-based naming
                // extractPreview uses everywhere else, so the UI actually picks up the change.
                await this.extractPreview(filePath, previewsDir, true, true);
            }

            return result;
        }
    }

    // --- AI WRAPPERS ---
    static async generateTags(photoId: number, filePath: string, requestOptions?: RequestOptions) {
        const result = await pythonProvider.sendRequest('generate_tags', { photoId, filePath }, 60000, requestOptions);

        if (result && !result.error && (result.description || result.tags)) {
            // Together: a saved description means the photo is captioned, so the tags must be there with it.
            PhotoRepository.saveCaption(photoId, result.description, result.tags);
            const updates: string[] = [];
            if (result.description) updates.push("Description saved");
            if (result.tags) updates.push(`Tags saved: ${result.tags.length}`);
            result.dbStatus = updates.join(", ");
        }
        return result;
    }

    static async analyzeImage(options: any) {
        const { photoId, filePath, cleanRescan } = options;

        // Guard: Prevent concurrent scans of the same photo
        if (this._scanningPhotos.has(photoId)) {
            logger.warn(`[PhotoService] Photo ${photoId} is already being scanned. Skipping duplicate request.`);
            return { success: false, error: 'Scan already in progress' };
        }

        this._scanningPhotos.add(photoId);
        logger.info(`[PhotoService] Starting scan for Photo ${photoId} (cleanRescan=${cleanRescan})`);

        try {
            // A clean rescan replaces the photo's faces only once the new ones are saved (see AnalysisResultSaver).
            const orientation = cleanRescan ? PendingRescanRepository.find(photoId)?.orientation : undefined;
            const request = orientation !== undefined && options.orientation === undefined ? { ...options, orientation } : options;

            // PythonAIProvider saves the result before this resolves
            return await pythonProvider.analyzeImage(filePath, request);
        } finally {
            // Always remove from scanning set, even if error occurs
            this._scanningPhotos.delete(photoId);
            logger.info(`[PhotoService] Scan completed for Photo ${photoId}`);
        }
    }

    /**
     * [Phase 84] Force Rescan
     * Triggers a clean rescan that wipes ALL previous face data (including ignored) for a photo.
     */
    static async forceRescan(photoId: number, filePath: string) {
        logger.info(`[PhotoService] Force Rescan requested for Photo ${photoId}`);
        return this.analyzeImage({
            photoId,
            filePath,
            scanMode: 'MACRO',
            cleanRescan: true
        });
    }
}
