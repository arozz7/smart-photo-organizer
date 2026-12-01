import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';

let testDb: Database.Database;
vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'C:\\tmp') } }));
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { AppStateRepository } from '../../../../electron/data/repositories/AppStateRepository';

describe('start-up after an interrupted session', () => {
    beforeEach(() => { testDb = new Database(':memory:'); applyLegacyBaseline(testDb); });
    afterEach(() => { testDb.close(); });

    it('clears the "working" markers a cut-off run left, so background work is not left waiting for it', () => {
        AppStateRepository.startScan();
        AppStateRepository.setFlag('ai_processing_active', '1');
        AppStateRepository.requestShutdown();

        AppStateRepository.recoverInterruptedSession();

        expect(AppStateRepository.isScanActive()).toBe(false);
        expect(AppStateRepository.getFlag('ai_processing_active')).toBe('0');
        expect(AppStateRepository.isShutdownRequested()).toBe(false);
    });

    it('queues grouping and the duplicate check for the photos of a scan that was cut off', () => {
        AppStateRepository.startScan();

        AppStateRepository.recoverInterruptedSession();

        expect(AppStateRepository.isBucketingDirty()).toBe(true);
        expect(AppStateRepository.getFlag('duplicate_check_dirty')).toBe('1');
    });

    it('asks for no extra work when the last run ended normally', () => {
        AppStateRepository.recoverInterruptedSession();

        expect(AppStateRepository.isBucketingDirty()).toBe(false);
        expect(AppStateRepository.getFlag('duplicate_check_dirty')).toBe('0');
    });
});
