import { JunkFactsRepository } from '../../data/repositories/JunkFactsRepository';
import { getClusterCache } from './ClusterCacheDeps';
import { getNonFaceService } from './NonFaceDeps';
import { JunkGroupService, type JunkGroupDeps } from './JunkGroupService';

/** The real collaborators for JunkGroupService. */
export function createJunkGroupDeps(): JunkGroupDeps {
    return {
        groups: () => getClusterCache().groups()?.clusters ?? null,
        facts: ids => JunkFactsRepository.facts(ids, getNonFaceService().minLogit()),
        cutoff: () => getNonFaceService().getCutoff(),
    };
}

let service: JunkGroupService | null = null;

/** The one junk-group service of the app (it keeps no state: it reads the remembered grouping and the database each time). */
export function getJunkGroupService(): JunkGroupService {
    if (!service) service = new JunkGroupService(createJunkGroupDeps());
    return service;
}
