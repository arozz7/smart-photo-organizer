import { AppStateRepository } from '../../../data/repositories/AppStateRepository';
import { CaptionRepository } from '../../../data/repositories/CaptionRepository';
import { FaceRepository } from '../../../data/repositories/FaceRepository';
import { PhotoIdentityRepository } from '../../../data/repositories/PhotoIdentityRepository';
import { getAISettings } from '../../../store';
import logger from '../../../logger';
import type { BackgroundBucketingService } from '../BackgroundBucketingService';
import type { BackgroundDuplicateCheckerService } from '../BackgroundDuplicateCheckerService';
import type { BackgroundFaissSyncService } from '../BackgroundFaissSyncService';
import type { BackgroundPropagationService } from '../BackgroundPropagationService';
import type { FaceVisibilityService } from '../FaceVisibilityService';
import type { RematchService } from '../RematchService';
import { getBackgroundAiPolicy } from '../BackgroundAiPolicyDeps';
import { captionsRunInBackground } from '../captionTiming';
import { NOTHING_TO_GROUP } from '../groupingStatus';
import { BackgroundWorkService } from './BackgroundWorkService';
import { cachedCount } from './cachedCount';
import { backlogSource, groupingSource, periodicSource, policyJobSource, rematchSource, visibilitySource } from './jobSources';

/** The counts below take a few hundred milliseconds each on a large library, so they are reused for a minute. */
const COUNT_MAX_AGE_MS = 60_000;

const isBusyWithScan = () => AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive();

/** The services whose status the Queues page shows. Grouping is looked up late: it is created after the handlers are registered. */
export interface BackgroundServices {
    grouping: () => BackgroundBucketingService | null;
    propagation: BackgroundPropagationService;
    duplicates: BackgroundDuplicateCheckerService;
    searchIndex: BackgroundFaissSyncService;
    faceVisibility: FaceVisibilityService;
    pictureCheck: FaceVisibilityService;
    assignedVisibility: FaceVisibilityService;
    rematch: RematchService;
}

/** The Queues page's list of background jobs, built from the app's real services (the glue; the parts are tested on their own). */
export function createBackgroundWork(services: BackgroundServices): BackgroundWorkService {
    const captions = getBackgroundAiPolicy('captions');
    const faceCheck = getBackgroundAiPolicy('faceCheck');
    const faceCheckLeft = cachedCount(() => FaceRepository.countSuspectFaces() + FaceRepository.countOrphanFaces(), COUNT_MAX_AGE_MS);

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
            remaining: cachedCount(() => CaptionRepository.countPhotosNeedingCaption(), COUNT_MAX_AGE_MS),
            featureOn: () => captionsRunInBackground(getAISettings()),
        }),
        visibilitySource('face-visibility', 'Face visibility check', () => services.faceVisibility.getStatus()),
        visibilitySource('assigned-visibility', 'Visibility check of named faces', () => services.assignedVisibility.getStatus()),
        visibilitySource('picture-check', 'Picture check', () => services.pictureCheck.getStatus()),
        rematchSource(() => services.rematch.getStatus()),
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
            remaining: cachedCount(() => PhotoIdentityRepository.countPhotosNeedingIdentity(), COUNT_MAX_AGE_MS),
            isBusyWithScan,
        }),
    ], { warn: message => logger.debug(`[BackgroundWork] ${message}`) });
}
