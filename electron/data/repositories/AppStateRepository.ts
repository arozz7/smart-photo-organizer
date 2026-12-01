import { getDB } from '../../db';

/**
 * AppStateRepository - Manages app-wide state flags and checkpoints for background services.
 * 
 * Used by BackgroundBucketingService and shutdown protocol.
 */
export class AppStateRepository {
    /**
     * Get a single state flag value.
     */
    static getFlag(key: string): string | null {
        try {
            const db = getDB();
            const row = db.prepare('SELECT value FROM app_state WHERE key = ?').get(key) as { value: string | null } | undefined;
            return row?.value ?? null;
        } catch (e) {
            return null;
        }
    }

    // --- In-Memory DB Status (Atomic Switch) ---


    /**
     * Set a state flag value.
     */
    static setFlag(key: string, value: string | null): void {
        const db = getDB();
        db.prepare(`
            INSERT INTO app_state (key, value, updated_at) 
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
        `).run(key, value);
    }

    /**
     * Check if a scan is currently in progress.
     */
    static isScanActive(): boolean {
        return this.getFlag('scan_in_progress') === '1';
    }

    /**
     * Check if scanning is paused.
     */
    static isScanPaused(): boolean {
        return this.getFlag('scan_paused') === '1';
    }

    /**
     * Check if bucketing has dirty data that needs processing.
     */
    static isBucketingDirty(): boolean {
        return this.getFlag('bucketing_dirty') === '1';
    }

    /**
     * Check if shutdown has been requested.
     */
    static isShutdownRequested(): boolean {
        return this.getFlag('shutdown_requested') === '1';
    }

    /** Faces grouped since grouping last had nothing to do. */
    static getGroupingRunDone(): number {
        const val = this.getFlag('grouping_run_done');
        return val ? parseInt(val, 10) : 0;
    }

    static setGroupingRunDone(count: number): void {
        this.setFlag('grouping_run_done', String(count));
    }

    /**
     * Mark scan as started.
     */
    static startScan(): void {
        this.setFlag('scan_in_progress', '1');
    }

    /**
     * Mark scan as completed.
     */
    static endScan(): void {
        this.setFlag('scan_in_progress', '0');
        this.setFlag('bucketing_dirty', '1');
        this.setFlag('duplicate_check_dirty', '1'); // [Phase 107] Trigger duplicate check after scan
    }

    /**
     * Request graceful shutdown.
     */
    static requestShutdown(): void {
        this.setFlag('shutdown_requested', '1');
    }

    /**
     * At start-up: clears the markers a previous run left behind. A scan that was cut off is closed as one that ended
     * (so its faces are grouped and checked for duplicates); otherwise all background work would keep waiting for it.
     */
    static recoverInterruptedSession(): void {
        if (this.isScanActive()) this.endScan();
        this.setFlag('ai_processing_active', '0');
        this.clearShutdownRequest();
    }

    /**
     * Clear shutdown request (on clean restart).
     */
    static clearShutdownRequest(): void {
        this.setFlag('shutdown_requested', '0');
    }

    /**
     * Record clean shutdown timestamp.
     */
    static recordCleanShutdown(): void {
        this.setFlag('last_clean_shutdown', new Date().toISOString());
    }

    /**
     * Check if last shutdown was clean.
     */
    static wasLastShutdownClean(): boolean {
        return this.getFlag('last_clean_shutdown') !== null;
    }

    /**
     * Mark bucketing dirty flag for processing.
     */
    static markBucketingDirty(): void {
        this.setFlag('bucketing_dirty', '1');
    }

    /**
     * Clear bucketing dirty flag after processing.
     */
    /**
     * Clear bucketing dirty flag after processing.
     */
    static clearBucketingDirty(): void {
        this.setFlag('bucketing_dirty', '0');
    }

    // --- Phase B5: Ignored Re-check ---

    static isRecheckActive(): boolean {
        return this.getFlag('ignored_recheck_active') === '1';
    }

    static setRecheckActive(active: boolean): void {
        this.setFlag('ignored_recheck_active', active ? '1' : '0');
    }

    static getRecheckOffset(): number {
        const val = this.getFlag('ignored_recheck_offset');
        return val ? parseInt(val, 10) : 0;
    }

    static setRecheckOffset(offset: number): void {
        this.setFlag('ignored_recheck_offset', String(offset));
    }

    static getRecheckTotal(): number {
        const val = this.getFlag('ignored_recheck_total');
        return val ? parseInt(val, 10) : 0;
    }

    static setRecheckTotal(total: number): void {
        this.setFlag('ignored_recheck_total', String(total));
    }

    // --- AI Processing State (Concurrency Control) ---

    /** Time of the last change of the face queue's flag; the queue counts as working until `aiIdleGraceMs` after it. */
    private static lastAIActivityAt = Number.NEGATIVE_INFINITY;
    private static aiIdleGraceMs = 15_000;

    /**
     * How long the queue still counts as working after it last worked. The flag drops for a moment between two photos
     * of a scan; without this wait, background tasks start in that gap and make the next photo wait for the engine.
     * Zero follows the flag exactly (background tasks may run alongside the scan).
     */
    static setAIIdleGraceMs(ms: number): void {
        this.aiIdleGraceMs = ms;
    }

    /**
     * Check if AI processing is currently active (queue running, or stopped less than the waiting time ago).
     */
    static isAIProcessingActive(now: number = Date.now()): boolean {
        if (this.getFlag('ai_processing_active') === '1') return true;
        return now - this.lastAIActivityAt < this.aiIdleGraceMs;
    }

    /**
     * Set AI processing state.
     */
    static setAIProcessingActive(active: boolean, now: number = Date.now()): void {
        this.setFlag('ai_processing_active', active ? '1' : '0');
        this.lastAIActivityAt = now;
    }

    // --- Phase 107: Duplicate Check ---

    static isDuplicateCheckDirty(): boolean {
        const value = this.getFlag('duplicate_check_dirty');
        return value === '1' || value === '2';
    }

    static markDuplicateCheckDirty(): void {
        this.setFlag('duplicate_check_dirty', '1');
    }

    /** A check is running ('2'): it still counts as pending, so one cut off by a quit runs again. */
    static beginDuplicateCheck(): void {
        this.setFlag('duplicate_check_dirty', '2');
    }

    /** Clears the pending mark, unless another check was asked for while this one ran. */
    static finishDuplicateCheck(): void {
        if (this.getFlag('duplicate_check_dirty') === '2') this.setFlag('duplicate_check_dirty', '0');
    }

    /**
     * True once a full duplicate check (exact and near pass) has finished on this library.
     * The "_v2" marks the vectorised near pass: a library whose near pass only ever timed out on the old
     * implementation gets exactly one fresh run.
     */
    static hasCompletedDuplicateCheck(): boolean {
        return this.getFlag('duplicate_check_completed_v2') === '1';
    }

    static markDuplicateCheckCompleted(): void {
        this.setFlag('duplicate_check_completed_v2', '1');
    }
}
