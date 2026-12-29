import { halfFloatScorer } from './halfFloat';

export interface SemanticSearchDeps {
    embedQuery(text: string): Promise<{ vector?: Float32Array; error?: string }>;
    /** The photos the ordinary filters allow. */
    candidateIds(filter: Record<string, unknown>): number[];
    vectors(): Iterable<{ photoId: number; vector: Buffer }>;
    /** Rows of these photos, in this order. */
    photosByIds(ids: number[]): unknown[];
}

export interface SemanticSearchAnswer {
    photos: unknown[];
    total: number;
    /** Photos the filters allow that could not be ranked because they are not indexed yet. */
    unindexed: number;
    problem?: 'no-model' | 'failed';
}

/** Search by description: the filters choose the photos, the description orders them. */
export class SemanticSearchService {
    private last: { text: string; vector: Float32Array } | null = null;

    /** The last ranking, so that later pages follow on from the first although photos are being indexed meanwhile. */
    private ranking: { key: string; ids: number[]; unindexed: number } | null = null;

    constructor(private readonly deps: SemanticSearchDeps) {}

    async search(filter: { description: string } & Record<string, unknown>, limit: number, offset: number): Promise<SemanticSearchAnswer> {
        const key = JSON.stringify(filter);
        if (offset === 0 || this.ranking?.key !== key) {
            const { description, ...rest } = filter;
            const query = await this.queryVector(description);
            if (typeof query === 'string') return { photos: [], total: 0, unindexed: 0, problem: query };
            this.ranking = { key, ...this.rank(query, rest) };
        }
        const { ids, unindexed } = this.ranking;
        return { photos: this.deps.photosByIds(ids.slice(offset, offset + limit)), total: ids.length, unindexed };
    }

    /** The indexed photos the filters allow, best match first, and how many of the allowed are not indexed. */
    private rank(query: Float32Array, filter: Record<string, unknown>): { ids: number[]; unindexed: number } {
        const candidates = new Set(this.deps.candidateIds(filter));
        const score = halfFloatScorer(query);
        const scored: { id: number; score: number }[] = [];
        for (const { photoId, vector } of this.deps.vectors()) {
            if (candidates.has(photoId)) scored.push({ id: photoId, score: score(vector) });
        }
        scored.sort((a, b) => b.score - a.score || b.id - a.id);
        return { ids: scored.map(match => match.id), unindexed: candidates.size - scored.length };
    }

    /** The query as a vector, or why there is none. The last one is kept, for the next page of the same search. */
    private async queryVector(text: string): Promise<Float32Array | 'no-model' | 'failed'> {
        if (this.last?.text === text) return this.last.vector;
        const { vector, error } = await this.deps.embedQuery(text).catch((reason: unknown) => ({ vector: undefined, error: String(reason) }));
        if (!vector) return error === 'MODEL_MISSING' ? 'no-model' : 'failed';
        this.last = { text, vector };
        return vector;
    }
}
