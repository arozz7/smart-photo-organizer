/**
 * Works through the photos that were imported but never scanned, a batch at a time, while the user's switch is on.
 * What is waiting is read from the library; this only decides what to hand to the scan queue next.
 */
import type { UnscannedPhoto } from '../../data/repositories/UnscannedPhotoRepository';

/** Photos handed to the queue at once, which keeps the saved queue (config.json) small. */
export const UNSCANNED_BATCH = 500;

const SWITCH_KEY = 'scan_unscanned';

export interface UnscannedScanDeps {
    /** All photos in the library. */
    total(): number;
    neverScanned(): { waiting: number; missing: number };
    countFailed(): number;
    page(afterId: number, limit: number): UnscannedPhoto[];
    among(ids: number[]): number[];
    /** Whether the photo's file can be reached now (its drive may not be connected). */
    fileExists(filePath: string): Promise<boolean>;
    readFlag(key: string): string | null;
    writeFlag(key: string, value: string): void;
}

export interface UnscannedStatus {
    enabled: boolean;
    /** The library in four parts: scanned, waiting, failed and never scanned with the file missing. */
    scanned: number;
    waiting: number;
    failed: number;
    missing: number;
    /** Files that could not be reached when the last batch was put together. */
    unreachable: number;
}

export class UnscannedScanService {
    /**
     * Photos handed out since the switch was turned on or the app started. A photo that leaves the queue without a scan
     * record is not handed out again, so nothing can be retried in a circle.
     */
    private readonly offered = new Set<number>();
    private unreachable = 0;
    private looking = false;

    constructor(private readonly deps: UnscannedScanDeps) {}

    isEnabled(): boolean {
        return this.deps.readFlag(SWITCH_KEY) === 'on';
    }

    setEnabled(enabled: boolean): void {
        this.deps.writeFlag(SWITCH_KEY, enabled ? 'on' : 'off');
        this.offered.clear();
        this.unreachable = 0;
    }

    getStatus(): UnscannedStatus {
        const { waiting, missing } = this.deps.neverScanned();
        const failed = this.deps.countFailed();
        const scanned = this.deps.total() - waiting - missing - failed;
        return { enabled: this.isEnabled(), scanned, waiting, failed, missing, unreachable: this.unreachable };
    }

    neverScannedAmong(ids: number[]): number[] {
        return this.deps.among(ids);
    }

    /** The next photos for the queue: none while the switch is off, or while another request is still looking. */
    async nextBatch(queuedIds: number[]): Promise<UnscannedPhoto[]> {
        if (this.looking || !this.isEnabled()) return [];
        this.looking = true;
        try {
            const { batch, unreachable } = await this.collect(new Set(queuedIds));
            if (!this.isEnabled()) return []; // switched off while looking
            this.unreachable = unreachable;
            for (const photo of batch) this.offered.add(photo.id);
            return batch;
        } finally {
            this.looking = false;
        }
    }

    /** Walks the waiting photos until a batch of reachable ones is full or there are no more. */
    private async collect(queued: Set<number>): Promise<{ batch: UnscannedPhoto[]; unreachable: number }> {
        const batch: UnscannedPhoto[] = [];
        let unreachable = 0;
        let afterId = 0;
        while (batch.length < UNSCANNED_BATCH) {
            const page = this.deps.page(afterId, UNSCANNED_BATCH);
            if (page.length === 0) break;
            afterId = page[page.length - 1].id;
            const candidates = page.filter(photo => !queued.has(photo.id) && !this.offered.has(photo.id));
            const found = await Promise.all(candidates.map(photo => this.deps.fileExists(photo.file_path)));
            candidates.forEach((photo, index) => {
                if (!found[index]) unreachable++;
                else if (batch.length < UNSCANNED_BATCH) batch.push(photo);
            });
        }
        return { batch, unreachable };
    }
}
