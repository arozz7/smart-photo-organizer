import path from 'node:path';
import { getDB } from '../../db';
import { getLibraryPath } from '../../store';
import { DatabaseBackup } from '../../data/migrations/DatabaseBackup';
import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { EmbeddingRepairRepository } from '../../data/repositories/EmbeddingRepairRepository';
import { pythonProvider } from '../../infrastructure/PythonAIProvider';
import { BACKGROUND } from '../interfaces/IAIProvider';
import { fileExists } from '../../utils/fileExists';
import { createFaissSyncDeps } from './FaissIndexService';
import { FaceRepairService, type FaceRepairDeps, type ReembedReply } from './FaceRepairService';
import { PersonService } from './PersonService';

/** Reading one photo again, with a large margin for a first use that loads the models. */
const REEMBED_TIMEOUT_MS = 300_000;

function createFaceRepairDeps(): FaceRepairDeps {
    const search = createFaissSyncDeps();
    return {
        counts: () => EmbeddingRepairRepository.counts(),
        nextPhoto: () => EmbeddingRepairRepository.nextPhoto(),
        save: (repaired, notRead) => EmbeddingRepairRepository.save(repaired, notRead),
        clearSkips: () => EmbeddingRepairRepository.clearSkips(),
        pendingPeople: () => EmbeddingRepairRepository.pendingPeople(),
        clearPendingPerson: id => EmbeddingRepairRepository.clearPendingPerson(id),
        recalculatePerson: id => PersonService.recalculatePersonMean(id, { raiseDriftAlert: false }),
        isRegrouped: () => EmbeddingRepairRepository.isRegrouped(),
        regroup: () => EmbeddingRepairRepository.regroup(),
        clearRegrouped: () => EmbeddingRepairRepository.clearRegrouped(),
        isIndexStale: () => EmbeddingRepairRepository.isIndexStale(),
        clearIndexStale: () => EmbeddingRepairRepository.clearIndexStale(),
        rebuildIndex: () => search.rebuildIndex(),
        reembed: async ({ filePath, orientation, faces }): Promise<ReembedReply> =>
            pythonProvider.sendRequest('reembed_faces', { filePath, orientation, faces }, REEMBED_TIMEOUT_MS, BACKGROUND),
        fileExists,
        isBusy: () =>
            AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive() || AppStateRepository.isShutdownRequested(),
        backup: () => new DatabaseBackup(path.join(getLibraryPath(), 'backups')).createBefore(getDB(), 'face-repair'),
        readFlag: key => AppStateRepository.getFlag(key),
        writeFlag: (key, value) => AppStateRepository.setFlag(key, value),
        now: () => Date.now(),
    };
}

export function createFaceRepairService(): FaceRepairService {
    return new FaceRepairService(createFaceRepairDeps());
}
