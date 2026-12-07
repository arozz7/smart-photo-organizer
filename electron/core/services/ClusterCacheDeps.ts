import path from 'node:path';
import { app } from 'electron';
import { ClusterCache } from './clusterCache';
import { ClusterCacheFileStore } from '../../infrastructure/ClusterCacheFileStore';

let cache: ClusterCache | null = null;

/** The one remembered grouping of the app (a file in the user data folder), shared by Review Needed and the junk-group list. */
export function getClusterCache(): ClusterCache {
    if (!cache) cache = new ClusterCache(new ClusterCacheFileStore(path.join(app.getPath('userData'), 'cluster-cache.json')));
    return cache;
}
