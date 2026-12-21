import { describe, it, expect } from 'vitest';
import { backgroundCheckOptions } from '../../../../electron/core/services/BackgroundFaceIgnoreDeps';

const settings = { minPhotoAppearances: 4, maxClusterSize: 3, centroidDistanceThreshold: 0.65 } as never;

describe('backgroundCheckOptions', () => {
    it('takes the thresholds from the settings, the same for the button and the automatic pass', () => {
        expect(backgroundCheckOptions(settings)).toEqual({ minPhotoAppearances: 4, maxClusterSize: 3, centroidDistanceThreshold: 0.65 });
    });

    it('lets the page override one threshold for a single call', () => {
        expect(backgroundCheckOptions(settings, { maxClusterSize: 1 })).toEqual({ minPhotoAppearances: 4, maxClusterSize: 1, centroidDistanceThreshold: 0.65 });
    });
});
