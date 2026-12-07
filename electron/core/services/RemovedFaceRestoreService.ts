/**
 * Restore for the Removed list: the removed faces are deleted (their descriptions are gone for good), then each photo is scanned again so the
 * faces are found again with new descriptions and return to Review Needed. The scans run in the background, one photo at a time.
 */

export interface RestoreDeps {
    restore: (ids: number[]) => { deleted: number; photos: { photoId: number; filePath: string }[] };
    scanPhoto: (photoId: number, filePath: string) => Promise<void>;
}

export class RemovedFaceRestoreService {
    private scans: Promise<void> = Promise.resolve();

    constructor(private readonly deps: RestoreDeps) {}

    /** Answers once the faces are deleted; the scans go on after it. */
    async restore(ids: number[]): Promise<{ restored: number; photos: number }> {
        const { deleted, photos } = this.deps.restore(ids);
        if (photos.length > 0) this.scans = this.scans.then(() => this.scanAll(photos));
        return { restored: deleted, photos: photos.length };
    }

    /** Resolves when every scan queued so far has ended (for tests and shutdown). */
    finished(): Promise<void> {
        return this.scans;
    }

    private async scanAll(photos: { photoId: number; filePath: string }[]): Promise<void> {
        for (const { photoId, filePath } of photos) {
            try {
                await this.deps.scanPhoto(photoId, filePath);
            } catch {
                // This photo's faces can still be found by the next scan of the library; the others go on.
            }
        }
    }
}
