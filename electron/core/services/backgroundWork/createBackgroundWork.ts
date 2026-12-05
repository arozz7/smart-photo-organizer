import { AppStateRepository } from '../../../data/repositories/AppStateRepository';
import { CaptionRepository } from '../../../data/repositories/CaptionRepository';
import { FaceRepository } from '../../../data/repositories/FaceRepository';
import { getAISettings } from '../../../store';
import logger from '../../../logger';
import type { BackgroundBucketingService } from '../BackgroundBucketingService';
import { getBackgroundAiPolicy } from '../BackgroundAiPolicyDeps';
import { captionsRunInBackground } from '../captionTiming';
import { NOTHING_TO_GROUP } from '../groupingStatus';
import { BackgroundWorkService } from './BackgroundWorkService';
import { cachedCount } from './cachedCount';
import { groupingSource, policyJobSource } from './jobSources';

/** The counts below take a few hundred milliseconds each on a large library, so they are reused for a minute. */
const COUNT_MAX_AGE_MS = 60_000;

const isBusyWithScan = () => AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive();

/** The Queues page's list of background jobs, built from the app's real services (the glue; the parts are tested on their own). */
export function createBackgroundWork(getGrouping: () => BackgroundBucketingService | null): BackgroundWorkService {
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
        groupingSource(() => getGrouping()?.getStatus() ?? NOTHING_TO_GROUP),
        policyJobSource({
            id: 'captions', label: 'Photo descriptions and tags',
            mode: () => captions.getSettings().mode,
            isHeldForAway: () => captions.isHeld(),
            isBusyWithScan,
            remaining: cachedCount(() => CaptionRepository.countPhotosNeedingCaption(), COUNT_MAX_AGE_MS),
            featureOn: () => captionsRunInBackground(getAISettings()),
        }),
    ], { warn: message => logger.debug(`[BackgroundWork] ${message}`) });
}
