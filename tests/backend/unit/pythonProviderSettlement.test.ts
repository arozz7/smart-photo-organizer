import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

const spawned: FakeEngine[] = [];
vi.mock('node:child_process', () => ({ spawn: vi.fn(() => { const engine = fakeEngine(); spawned.push(engine); return engine; }) }));
vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => '' }, BrowserWindow: class {} }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock('../../../electron/core/services/AnalysisResultSaver', () => ({ saveAnalysisResult: vi.fn() }));
vi.mock('../../../electron/core/services/ConfigService', () => ({ ConfigService: { getSettings: vi.fn() } }));
vi.mock('../../../electron/store', () => ({ getAISettings: vi.fn(() => ({})), getLibraryPath: vi.fn(() => 'lib') }));

import { PythonAIProvider } from '../../../electron/infrastructure/PythonAIProvider';
import { RequestNotAnswered } from '../../../electron/core/interfaces/RequestNotAnswered';
import { saveAnalysisResult } from '../../../electron/core/services/AnalysisResultSaver';

interface Command { type: string; payload: { reqId: number } }

function fakeEngine() {
    const stdin = Object.assign(new EventEmitter(), { write: vi.fn(), end: vi.fn() });
    return Object.assign(new EventEmitter(), { stdin, stdout: null, stderr: null, kill: vi.fn() });
}
type FakeEngine = ReturnType<typeof fakeEngine>;

async function setup() {
    process.env.APP_ROOT = 'app-root';
    const provider = new PythonAIProvider();
    await provider.start();
    const engine = spawned[spawned.length - 1];
    const written = (of: FakeEngine = engine) => of.stdin.write.mock.calls.map(([line]) => JSON.parse(line as string) as Command).filter(c => c.type !== 'update_config');
    const reply = (message: Record<string, unknown>) =>
        (provider as unknown as { handleMessage(m: unknown): Promise<void> }).handleMessage(message);
    return { provider, engine, written, reply };
}

/** What became of a request: 'waiting', 'answered', or the reason it was rejected with. */
function track(request: Promise<unknown>) {
    const state: { outcome: string; reason?: unknown } = { outcome: 'waiting' };
    request.then(() => { state.outcome = 'answered'; }, reason => { state.reason = reason; state.outcome = (reason as RequestNotAnswered).reason ?? String(reason); });
    return state;
}

describe('PythonAIProvider: every request ends exactly once', () => {
    beforeEach(() => { vi.useFakeTimers(); spawned.length = 0; });
    afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

    it('gives every request its own number, whatever the random generator returns', async () => {
        const { provider, written } = await setup();
        vi.spyOn(Math, 'random').mockReturnValue(0.5);

        provider.sendRequest('verify_face', {}).catch(() => undefined);
        provider.sendRequest('generate_tags', {}).catch(() => undefined);

        const [first, second] = written().map(c => c.payload.reqId);
        expect(first).not.toBe(second);
    });

    it('does not take a message that only names a photo as the answer to a request', async () => {
        const { provider, written, reply } = await setup();
        const request = track(provider.sendRequest('verify_face', {}));

        await reply({ type: 'tags_result', photoId: written()[0].payload.reqId });

        expect(request.outcome).toBe('waiting');
    });

    it('does not take a progress message as the answer: the final result is', async () => {
        const { provider, written, reply } = await setup();
        const download = provider.sendRequest('download_model', {}, 60_000);
        const state = track(download);
        const reqId = written()[0].payload.reqId;

        await reply({ type: 'download_progress', percent: 10, reqId });
        await vi.advanceTimersByTimeAsync(0);
        expect(state.outcome).toBe('waiting');
        await reply({ type: 'download_result', success: true, reqId });

        await expect(download).resolves.toMatchObject({ success: true });
    });

    it('rejects with a typed "not answered" error when no answer comes in time', async () => {
        const { provider } = await setup();
        const request = track(provider.sendRequest('verify_face', {}, 500));

        await vi.advanceTimersByTimeAsync(500);

        expect(request.outcome).toBe('timeout');
        expect(request.reason).toBeInstanceOf(RequestNotAnswered);
    });

    it('rejects what is pending when the engine dies, and refuses later requests at once', async () => {
        const { provider, engine } = await setup();
        const running = track(provider.sendRequest('verify_face', {}));

        engine.emit('close', 1);
        const later = track(provider.sendRequest('verify_face', {}));
        await vi.advanceTimersByTimeAsync(0);

        expect(running.outcome).toBe('exited');
        expect(later.outcome).toBe('exited');
    });

    describe('a photo analysis', () => {
        const analyse = async () => {
            const setupResult = await setup();
            const shown = vi.fn();
            setupResult.provider.setMainWindow({ isDestroyed: () => false, webContents: { send: shown } } as never);
            const state = track(setupResult.provider.sendRequest('analyze_image', { photoId: 1, cleanRescan: true }, 1_000));
            const answer = { type: 'analysis_result', photoId: 1, faces: [], reqId: setupResult.written()[0].payload.reqId };
            return { ...setupResult, state, shown, answer };
        };
        beforeEach(() => { vi.mocked(saveAnalysisResult).mockReset().mockResolvedValue(undefined); });

        it('is saved before it is reported as done', async () => {
            const { reply, state, shown, answer } = await analyse();
            let finishSaving: () => void = () => undefined;
            vi.mocked(saveAnalysisResult).mockReturnValue(new Promise<void>(resolve => { finishSaving = resolve; }));

            const handled = reply(answer);
            await vi.advanceTimersByTimeAsync(0);
            expect(state.outcome).toBe('waiting');
            expect(shown).not.toHaveBeenCalled();

            finishSaving();
            await handled;
            await vi.advanceTimersByTimeAsync(0);
            expect(state.outcome).toBe('answered');
            expect(shown).toHaveBeenCalledWith('ai:scan-result', expect.objectContaining({ photoId: 1 }));
            expect(saveAnalysisResult).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ cleanRescan: true }), expect.anything());
        });

        it('is not reported as done when saving it failed', async () => {
            const { reply, state, shown, answer } = await analyse();
            vi.mocked(saveAnalysisResult).mockRejectedValue(new Error('disk full'));

            await reply(answer);
            await vi.advanceTimersByTimeAsync(0);

            expect(state.outcome).toContain('disk full');
            expect(shown).not.toHaveBeenCalled();
        });

        it('is still saved, as it was asked for, when the answer comes after the timeout', async () => {
            const { reply, state, shown, answer } = await analyse();
            await vi.advanceTimersByTimeAsync(2_000);
            expect(state.outcome).toBe('timeout');

            await reply(answer);

            expect(saveAnalysisResult).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ cleanRescan: true }), expect.anything());
            expect(shown).toHaveBeenCalledWith('ai:scan-result', expect.objectContaining({ late: true }));
        });

        it('is ignored when nothing asked for it', async () => {
            const { reply, answer } = await analyse();

            await reply({ ...answer, reqId: 999 });

            expect(saveAnalysisResult).not.toHaveBeenCalled();
        });

        it('is marked unfinished when the engine could not work at all', async () => {
            const { reply, shown, answer } = await analyse();

            await reply({ ...answer, error: 'CUDA out of memory' });

            expect(shown).toHaveBeenCalledWith('ai:scan-result', expect.objectContaining({ unfinished: true }));
        });
    });

    describe('stopping', () => {
        it('closes the engine input and refuses queued and new requests at once, without writing them', async () => {
            const { provider, engine, written } = await setup();
            provider.sendRequest('find_ungroupable_faces', {}, 600_000).catch(() => undefined);
            const queued = track(provider.sendRequest('generate_tags', {}, 60_000, { lane: 'background' }));

            const stopping = provider.stop();
            const late = track(provider.sendRequest('verify_face', {}));
            await vi.advanceTimersByTimeAsync(0);

            expect(engine.stdin.end).toHaveBeenCalled();
            expect([queued.outcome, late.outcome]).toEqual(['shutdown', 'shutdown']);
            expect(written().map(c => c.type)).toEqual(['find_ungroupable_faces']);
            engine.emit('close', 0);
            await stopping;
        });

        it('lets the command the engine is working on finish and delivers its answer', async () => {
            const { provider, engine, written, reply } = await setup();
            const running = provider.sendRequest('verify_face', {});
            const stopping = provider.stop();

            await reply({ type: 'verify_face_result', reqId: written()[0].payload.reqId });
            engine.emit('close', 0);
            await stopping;

            await expect(running).resolves.toMatchObject({ type: 'verify_face_result' });
            expect(engine.kill).not.toHaveBeenCalled();
        });

        it('kills an engine that does not exit, and ends what it never answered', async () => {
            const { provider, engine } = await setup();
            const running = track(provider.sendRequest('cluster_faces', {}, 900_000));
            let stopped = false;
            void provider.stop().then(() => { stopped = true; });

            await vi.advanceTimersByTimeAsync(10_000);

            expect(engine.kill).toHaveBeenCalled();
            expect(running.outcome).toBe('shutdown');
            expect(stopped).toBe(true);
        });

        describe('when only background work is in line', () => {
            it('ends the engine at once instead of waiting for a command that is redone later', async () => {
                const { provider, engine } = await setup();
                const checking = track(provider.sendRequest('verify_face', {}, 60_000, { lane: 'background' }));
                const queued = track(provider.sendRequest('generate_tags', {}, 60_000, { lane: 'background' }));

                void provider.stopIfOnlyBackgroundWork();
                await vi.advanceTimersByTimeAsync(10);

                expect(engine.kill).toHaveBeenCalled();
                expect([checking.outcome, queued.outcome]).toEqual(['shutdown', 'shutdown']);
            });

            it('gives the engine its time to finish when a request the user waits for is in line', async () => {
                const { provider, engine } = await setup();
                provider.sendRequest('verify_face', {}, 60_000, { lane: 'background' }).catch(() => undefined);
                provider.sendRequest('analyze_image', {}, 60_000).catch(() => undefined);

                void provider.stopIfOnlyBackgroundWork();
                await vi.advanceTimersByTimeAsync(10);

                expect(engine.kill).not.toHaveBeenCalled();
            });

            it('leaves an idle engine to the normal stop', async () => {
                const { provider, engine } = await setup();

                await provider.stopIfOnlyBackgroundWork();

                expect(engine.stdin.end).not.toHaveBeenCalled();
            });
        });

        it('works again after a restart, and the old engine closing late does not disturb the new one', async () => {
            const { provider, engine: old, written, reply } = await setup();
            void provider.stop();
            await vi.advanceTimersByTimeAsync(10_000);
            await provider.start();
            const fresh = spawned[spawned.length - 1];

            const request = provider.sendRequest('get_system_status', {});
            old.emit('close', 0);
            await reply({ type: 'system_status_result', reqId: written(fresh)[0].payload.reqId });

            await expect(request).resolves.toMatchObject({ type: 'system_status_result' });
        });
    });

    it('passes "not answered" on from the face check and region detection instead of reporting a result', async () => {
        const { provider } = await setup();
        const check = track(provider.verifyFace('a.jpg', { x1: 0, y1: 0, x2: 1, y2: 1 }));
        const region = track(provider.detectFacesInRegion('a.jpg', { x: 0, y: 0, width: 1, height: 1 }));

        void provider.stop();
        await vi.advanceTimersByTimeAsync(10_000);

        expect([check.outcome, region.outcome]).toEqual(['shutdown', 'shutdown']);
    });

    it('still reports an error the engine answered with as a result of the check', async () => {
        const { provider, written, reply } = await setup();
        const check = provider.verifyFace('a.jpg', { x1: 0, y1: 0, x2: 1, y2: 1 });

        await reply({ type: 'verify_face_result', error: 'Image load failed', reqId: written()[0].payload.reqId });

        await expect(check).resolves.toMatchObject({ is_face: null, error: expect.stringContaining('Image load failed') });
    });
});
