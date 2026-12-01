import { describe, it, expect, vi, beforeEach } from 'vitest';

const handlers = new Map<string, () => unknown>();
vi.mock('electron', () => ({
    app: { getPath: () => '' },
    ipcMain: { handle: (channel: string, handler: () => unknown) => handlers.set(channel, handler) },
}));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { registerGroupingHandlers } from '../../../../electron/ipc/groupingHandlers';
import { NOTHING_TO_GROUP } from '../../../../electron/core/services/groupingStatus';
import type { BackgroundBucketingService } from '../../../../electron/core/services/BackgroundBucketingService';

const ask = () => handlers.get('db:getBucketingStatus')!();
const serviceWith = (getStatus: () => unknown) => ({ getStatus }) as unknown as BackgroundBucketingService;

describe('grouping status request', () => {
    beforeEach(() => handlers.clear());

    it('answers with what the grouping service reports', () => {
        const status = { ...NOTHING_TO_GROUP, state: 'running', active: true, offset: 5, total: 10, remaining: 5 };
        registerGroupingHandlers(() => serviceWith(() => status));

        expect(ask()).toEqual(status);
    });

    it('has nothing to report before the service exists', () => {
        registerGroupingHandlers(() => null);

        expect(ask()).toEqual(NOTHING_TO_GROUP);
    });

    it('has nothing to report while the library cannot be read', () => {
        registerGroupingHandlers(() => serviceWith(() => { throw new Error('The database connection is not open'); }));

        expect(ask()).toEqual(NOTHING_TO_GROUP);
    });
});
