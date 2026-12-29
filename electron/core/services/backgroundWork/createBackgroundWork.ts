import { AppStateRepository } from '../../../data/repositories/AppStateRepository';
import { CaptionRepository } from '../../../data/repositories/CaptionRepository';
import { PhotoEmbeddingRepository } from '../../../data/repositories/PhotoEmbeddingRepository';
import type { BackgroundEmbeddingService } from '../BackgroundEmbeddingService';
import { SEARCH_MODEL } from '../searchModel';
import { FaceRepository } from '../../../data/repositories/FaceRepository';
import { AssignedVisibilityRepository } from '../../../data/repositories/AssignedVisibilityRepository';
import { PictureRepository } from '../../../data/repositories/PictureRepository';
import { VisibilityRepository } from '../../../data/repositories/VisibilityRepository';
import { PhotoIdentityRepository } from '../../../data/repositories/PhotoIdentityRepository';
import { getAISettings } from '../../../store';
import logger from '../../../logger';
import type { BackgroundBucketingService } from '../BackgroundBucketingService';
import type { BackgroundDuplicateCheckerService } from '../BackgroundDuplicateCheckerService';
import type { BackgroundFaissSyncService } from '../BackgroundFaissSyncService';
import type { BackgroundPropagationService } from '../BackgroundPropagationService';
import type { FaceVisibilityService, VisibilityCounts } from '../FaceVisibilityService';
import type { RematchService } from '../RematchService';
import { getBackgroundAiPolicy } from '../BackgroundAiPolicyDeps';
import { captionsRunInBackground } from '../captionTiming';
import { NOTHING_TO_GROUP } from '../groupingStatus';
import { BackgroundWorkService } from './BackgroundWorkService';
import { cachedValue, createHeavyGate } from './cachedValue';
import { backlogSource, type CheckStatus, groupingSource, periodicSource, photoSearchSource, policyJobSource, rematchSource, visibilitySource } from './jobSources';

/**
 * The counts below take 0.1 to 1 second each on a large library (about 4 seconds together), on the thread that serves the window.
 * They are reused for five minutes, and only one is refreshed in a request, so the window never stops for long.
 */
const COUNT_MAX_AGE_MS = 5 * 60_000;
const HEAVY_READ_GAP_MS = 2_000;

const isBusyWithScan = () => AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive();

/** The services whose status the Queues page shows. Grouping is looked up late: it is created after the handlers are registered. */
export interface BackgroundServices {
    grouping: () => BackgroundBucketingService | null;
    propagation: BackgroundPropagationService;
    duplicates: BackgroundDuplicateCheckerService;
    searchIndex: BackgroundFaissSyncService;
    photoSearch: BackgroundEmbeddingService;
    faceVisibility: FaceVisibilityService;
    pictureCheck: FaceVisibilityService;
    assignedVisibility: FaceVisibilityService;
    rematch: RematchService;
}

/** The Queues page's list of background jobs, built from the app's real services (the glue; the parts are tested on their own). */
export function createBackgroundWork(services: BackgroundServices): BackgroundWorkService {
    const captions = getBackgroundAiPolicy('captions');
    const faceCheck = getBackgroundAiPolicy('faceCheck');
    const gate = createHeavyGate(HEAVY_READ_GAP_MS);
    const heavy = <T>(read: () => T) => cachedValue(read, COUNT_MAX_AGE_MS, Date.now, gate);
    const faceCheckLeft = heavy(() => FaceRepository.countSuspectFaces() + FaceRepository.countOrphanFaces());
    /** A check's status from counts that are reused. Until the first count has been made the number left is not known. */
    const checkStatus = (service: FaceVisibilityService, counts: () => VisibilityCounts) => {
        const cachedCounts = heavy(counts);
        return (): CheckStatus => {
            const known = cachedCounts();
            const status = service.statusFor(known ?? { candidates: 1, scored: 0, failed: 0 });
            return known ? status : { ...status, remaining: null };
        };
    };
    const faceVisibilityStatus = checkStatus(services.faceVisibility, () => VisibilityRepository.counts());
    const assignedVisibilityStatus = checkStatus(services.assignedVisibility, () => AssignedVisibilityRepository.counts());
    const pictureCheckStatus = checkStatus(services.pictureCheck, () => PictureRepository.counts());

    return new BackgroundWorkService([
        policyJobSource({
            id: 'face-check', label: 'Face check',
            mode: () => faceCheck.getSettings().mode,
            isHeldForAway: () => faceCheck.isHeld(),
            isBusyWithScan,
            remaining: faceCheckLeft,
            featureOn: () => true,
        }),
        groupingSource(() => services.grouping()?.getStatus() ?? NOTHING_TO_GROUP),
        policyJobSource({
            id: 'captions', label: 'Photo descriptions and tags',
            mode: () => captions.getSettings().mode,
            isHeldForAway: () => captions.isHeld(),
            isBusyWithScan,
            remaining: heavy(() => CaptionRepository.countPhotosNeedingCaption()),
            featureOn: () => captionsRunInBackground(getAISettings()),
        }),
        visibilitySource('face-visibility', 'Face visibility check', faceVisibilityStatus),
        visibilitySource('assigned-visibility', 'Visibility check of named faces', assignedVisibilityStatus),
        visibilitySource('picture-check', 'Picture check', pictureCheckStatus),
        photoSearchSource({
            remaining: heavy(() => PhotoEmbeddingRepository.countPhotosNeedingEmbedding(SEARCH_MODEL)),
            problem: () => services.photoSearch.problem,
            isBusyWithScan,
        }),
        rematchSource(() => services.rematch.getProgress()),
        periodicSource({
            id: 'duplicates', label: 'Duplicate check',
            isWorking: () => services.duplicates.getActivity().working,
            problem: () => services.duplicates.getActivity().problem,
            isBusyWithScan,
        }),
        periodicSource({
            id: 'search-index', label: 'Face search index',
            isWorking: () => services.searchIndex.getActivity().rebuilding,
            problem: () => services.searchIndex.getActivity().problem,
            isBusyWithScan,
        }),
        periodicSource({
            id: 'propagation', label: 'Suggestions from nearby photos',
            isWorking: () => services.propagation.isPassRunning(),
            problem: () => null,
            isBusyWithScan,
        }),
        backlogSource({
            id: 'file-identity', label: 'File details of older photos',
            remaining: heavy(() => PhotoIdentityRepository.countPhotosNeedingIdentity()),
            isBusyWithScan,
        }),
    ], { warn: message => logger.warn(`[BackgroundWork] ${message}`) });
}
