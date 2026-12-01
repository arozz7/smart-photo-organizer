import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { UnscannedPhotoRepository } from '../../data/repositories/UnscannedPhotoRepository';
import { UnscannedScanService } from './UnscannedScanService';
import { fileExists } from '../../utils/fileExists';

let service: UnscannedScanService | null = null;

/** The app's one service: it remembers which photos it has already handed to the queue. */
export function getUnscannedScanService(): UnscannedScanService {
    if (!service) {
        service = new UnscannedScanService({
            total: () => UnscannedPhotoRepository.total(),
            neverScanned: () => UnscannedPhotoRepository.neverScanned(),
            countFailed: () => UnscannedPhotoRepository.countFailed(),
            page: (afterId, limit) => UnscannedPhotoRepository.page(afterId, limit),
            among: ids => UnscannedPhotoRepository.among(ids),
            fileExists,
            readFlag: key => AppStateRepository.getFlag(key),
            writeFlag: (key, value) => AppStateRepository.setFlag(key, value),
        });
    }
    return service;
}
