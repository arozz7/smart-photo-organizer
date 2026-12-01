import { AppStateRepository } from './AppStateRepository';

/** A photo whose file the app changed (rotation) and whose faces have not been detected again yet. */
export interface PendingRescan {
    photoId: number;
    filePath: string;
    /** For camera RAW files the engine is told the orientation. */
    orientation?: number;
}

export interface QueuedScan {
    id: number;
    file_path?: string;
    scanMode?: string;
    cleanRescan?: boolean;
}

const KEY = 'pending_rescans';

/** The rescans still owed, stored in the library so one cut off by a quit is picked up at the next start. */
export class PendingRescanRepository {
    static list(): PendingRescan[] {
        try {
            const stored: unknown = JSON.parse(AppStateRepository.getFlag(KEY) ?? '[]');
            return Array.isArray(stored) ? (stored as PendingRescan[]) : [];
        } catch {
            return [];
        }
    }

    static find(photoId: number): PendingRescan | undefined {
        return this.list().find(entry => entry.photoId === photoId);
    }

    static add(rescan: PendingRescan): void {
        this.write([...this.list().filter(entry => entry.photoId !== rescan.photoId), rescan]);
    }

    static remove(photoId: number): void {
        const entries = this.list();
        const remaining = entries.filter(entry => entry.photoId !== photoId);
        if (remaining.length !== entries.length) this.write(remaining);
    }

    private static write(entries: PendingRescan[]): void {
        AppStateRepository.setFlag(KEY, JSON.stringify(entries));
    }
}

/** The saved scan queue with the owed rescans in it, each photo once. */
export function withPendingRescans(queue: QueuedScan[], pending: PendingRescan[]): QueuedScan[] {
    const owed = new Set(pending.map(entry => entry.photoId));
    const queued = new Set(queue.map(item => item.id));
    return [
        ...queue.map(item => (owed.has(item.id) ? { ...item, cleanRescan: true } : item)),
        ...pending
            .filter(entry => !queued.has(entry.photoId))
            .map(entry => ({ id: entry.photoId, file_path: entry.filePath, scanMode: 'FAST', cleanRescan: true })),
    ];
}
