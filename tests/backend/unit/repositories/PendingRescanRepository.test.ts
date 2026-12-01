import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';

let testDb: Database.Database;
vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'C:\\tmp') } }));
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { PendingRescanRepository, withPendingRescans } from '../../../../electron/data/repositories/PendingRescanRepository';

const rescan = { photoId: 4, filePath: 'C:/photos/b.cr2', orientation: 6 };

describe('photos waiting for a clean rescan', () => {
    beforeEach(() => { testDb = new Database(':memory:'); applyLegacyBaseline(testDb); });
    afterEach(() => { testDb.close(); });

    it('keeps one entry per photo until it is removed', () => {
        PendingRescanRepository.add({ photoId: 4, filePath: 'C:/photos/b.cr2' });
        PendingRescanRepository.add(rescan);

        expect(PendingRescanRepository.list()).toEqual([rescan]);
        expect(PendingRescanRepository.find(4)).toEqual(rescan);

        PendingRescanRepository.remove(4);
        expect(PendingRescanRepository.list()).toEqual([]);
    });

    it('treats an unreadable stored value as no entries', () => {
        testDb.prepare(`INSERT INTO app_state (key, value) VALUES ('pending_rescans', 'not json')`).run();

        expect(PendingRescanRepository.list()).toEqual([]);
    });

    it('adds the waiting photos to the saved scan queue', () => {
        expect(withPendingRescans([{ id: 1 }], [rescan])).toEqual([
            { id: 1 },
            { id: 4, file_path: 'C:/photos/b.cr2', scanMode: 'FAST', cleanRescan: true },
        ]);
    });

    it('turns a queued scan of a waiting photo into a clean rescan instead of adding it twice', () => {
        expect(withPendingRescans([{ id: 4, scanMode: 'MACRO' }], [rescan])).toEqual([{ id: 4, scanMode: 'MACRO', cleanRescan: true }]);
    });
});
