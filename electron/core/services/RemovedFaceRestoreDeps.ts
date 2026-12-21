import { FaceRemovalRepository } from '../../data/repositories/FaceRemovalRepository';
import { PhotoService } from './PhotoService';
import { RemovedFaceRestoreService } from './RemovedFaceRestoreService';

let service: RemovedFaceRestoreService | null = null;

/** The restore of the running app: a normal (not clean) scan of each photo, so the other faces of the photo are left as they are. */
export function getRemovedFaceRestoreService(): RemovedFaceRestoreService {
    service ??= new RemovedFaceRestoreService({
        restore: ids => FaceRemovalRepository.restore(ids),
        scanPhoto: async (photoId, filePath) => { await PhotoService.analyzeImage({ photoId, filePath, scanMode: 'MACRO' }); },
    });
    return service;
}
