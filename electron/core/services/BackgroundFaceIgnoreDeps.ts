import { ConfigService, type SmartIgnoreSettings } from './ConfigService';
import { FaceNoiseService } from './FaceNoiseService';
import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { FaceRepository } from '../../data/repositories/FaceRepository';
import type { BackgroundFaceIgnoreDeps } from './BackgroundFaceIgnoreService';

/** The background check takes minutes on a large library; this is how long the engine may take for it. */
const CHECK_TIMEOUT_MS = 300_000;

interface PythonRequests {
    sendRequest(command: string, payload: unknown, timeoutMs?: number): Promise<unknown>;
}

/** The thresholds of the background check, from Settings > Smart Ignore; the page can override them for one call. */
export function backgroundCheckOptions(settings: SmartIgnoreSettings, overrides: Partial<Pick<SmartIgnoreSettings, 'minPhotoAppearances' | 'maxClusterSize' | 'centroidDistanceThreshold'>> = {}) {
    return {
        minPhotoAppearances: overrides.minPhotoAppearances ?? settings.minPhotoAppearances,
        maxClusterSize: overrides.maxClusterSize ?? settings.maxClusterSize,
        centroidDistanceThreshold: overrides.centroidDistanceThreshold ?? settings.centroidDistanceThreshold,
    };
}

export function createBackgroundFaceIgnoreDeps(python: PythonRequests): BackgroundFaceIgnoreDeps {
    const provider = { sendRequest: (command: string, payload: unknown) => python.sendRequest(command, payload, CHECK_TIMEOUT_MS) };
    return {
        isEnabled: () => ConfigService.getSmartIgnoreSettings().autoIgnoreBackgroundFaces === true,
        isBusy: () => AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive(),
        isShutdownRequested: () => AppStateRepository.isShutdownRequested(),
        findLikelyBackgroundIds: async () => {
            const options = backgroundCheckOptions(ConfigService.getSmartIgnoreSettings());
            const result = await FaceNoiseService.detectBackgroundFaces(options, provider as never);
            return result.candidates.map(candidate => candidate.faceId);
        },
        ignoreUnnamed: ids => FaceRepository.ignoreUnnamedFaces(ids, 'background_verification'),
    };
}
