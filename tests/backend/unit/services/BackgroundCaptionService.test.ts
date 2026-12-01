import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { getPhotos, generateTags } = vi.hoisted(() => ({
    getPhotos: vi.fn(() => [{ id: 1, file_path: 'a.jpg' }]),
    generateTags: vi.fn(async () => ({ description: 'a photo', tags: ['x'] })),
}));

vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../../electron/data/repositories/AppStateRepository', () => ({
    AppStateRepository: { isScanActive: () => false, isAIProcessingActive: () => false, isShutdownRequested: () => false },
}));
vi.mock('../../../../electron/data/repositories/CaptionRepository', () => ({
    CaptionRepository: { getPhotosNeedingCaption: getPhotos, countPhotosNeedingCaption: () => 1 },
}));
vi.mock('../../../../electron/store', () => ({ getAISettings: () => ({ vlmEnabled: true, captionTiming: 'background' }) }));
vi.mock('../../../../electron/core/services/PhotoService', () => ({ PhotoService: { generateTags } }));

import { BackgroundCaptionService } from '../../../../electron/core/services/BackgroundCaptionService';

/** Two steps with the quiet time between them passed: the first step only starts the quiet clock. */
async function runAfterQuiet(service: BackgroundCaptionService) {
    await (service as any).tick();
    vi.advanceTimersByTime(11_000);
    await (service as any).tick();
}

describe('BackgroundCaptionService', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
    });
    afterEach(() => vi.useRealTimers());

    it('captions a photo when the work is not held', async () => {
        await runAfterQuiet(new BackgroundCaptionService({ isHeld: () => false }));

        expect(generateTags).toHaveBeenCalledTimes(1);
    });

    it('captions nothing while the user\'s choice holds the work', async () => {
        await runAfterQuiet(new BackgroundCaptionService({ isHeld: () => true }));

        expect(generateTags).not.toHaveBeenCalled();
    });
});
