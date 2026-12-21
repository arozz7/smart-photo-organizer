import path from 'node:path';
import { getDB } from '../../db';
import { getLibraryPath } from '../../store';
import { DatabaseBackup } from '../../data/migrations/DatabaseBackup';
import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { FaceRemovalRepository } from '../../data/repositories/FaceRemovalRepository';
import { IgnoredFaceCleanupService, type CleanupDeps } from './IgnoredFaceCleanupService';

function createCleanupDeps(): CleanupDeps {
    return {
        counts: () => FaceRemovalRepository.countIgnoredBySource(),
        nextIds: (sources, afterId, limit) => FaceRemovalRepository.nextIgnoredIds(sources, afterId, limit),
        remove: ids => FaceRemovalRepository.remove(ids),
        backup: () => new DatabaseBackup(path.join(getLibraryPath(), 'backups')).createBefore(getDB(), 'ignored-faces-cleanup'),
        isRecheckActive: () => AppStateRepository.isRecheckActive(),
        yieldToApp: () => new Promise(resolve => setImmediate(resolve)),
    };
}

let service: IgnoredFaceCleanupService | null = null;

/** The one clean-up of the running app (its status is what the settings page shows). */
export function getIgnoredFaceCleanupService(): IgnoredFaceCleanupService {
    service ??= new IgnoredFaceCleanupService(createCleanupDeps());
    return service;
}
