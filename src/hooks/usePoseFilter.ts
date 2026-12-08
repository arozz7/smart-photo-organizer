import { useState, useCallback } from 'react';
import { Face } from '../types';
import { matchesPose, type PoseFilterMode } from '../utils/poseFilter';

export type { PoseFilterMode };

export function usePoseFilter() {
    const [mode, setMode] = useState<PoseFilterMode>('all');

    const filterByPose = useCallback((faces: Face[]): Face[] => faces.filter(face => matchesPose(face.pose_yaw, mode)), [mode]);

    return { mode, setMode, filterByPose };
}
