/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BackgroundWorkCard } from '../../../../src/components/queues/BackgroundWorkCard';

const ai: Record<string, unknown> = {};
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));
vi.mock('../../../../src/components/queues/FaceRepairRow', () => ({ FaceRepairRow: () => null }));
const work: { jobs: unknown[] } = { jobs: [] };
vi.mock('../../../../src/hooks/useBackgroundWork', () => ({ useBackgroundWork: () => work.jobs }));

const running = {
    state: 'running', active: true, offset: 4700, total: 23030, remaining: 18330,
    waitingFor: null, retryAt: null, secondsLeft: 900,
};
const show = (changes: object = {}) => {
    ai.bucketingStatus = { ...running, ...changes };
    render(<BackgroundWorkCard />);
};

describe('Background work card', () => {
    beforeEach(() => { delete ai.bucketingStatus; work.jobs = []; });

    it('shows how far face grouping has got and about how long it still takes', () => {
        show();

        expect(screen.getByText('Face grouping')).toBeInTheDocument();
        expect(screen.getByText('Running')).toBeInTheDocument();
        expect(screen.getByText('4,700 grouped, 18,330 left')).toBeInTheDocument();
        expect(screen.getByText('About 15 min left')).toBeInTheDocument();
        const bar = screen.getByRole('progressbar', { name: 'Face grouping progress' });
        expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]).toEqual(['4700', '23030']);
    });

    it('says the time left will follow while the pace is unknown', () => {
        show({ secondsLeft: null });

        expect(screen.getByText('Time left is shown shortly')).toBeInTheDocument();
    });

    it('words the last minute plainly', () => {
        show({ secondsLeft: 20 });

        expect(screen.getByText('Less than a minute left')).toBeInTheDocument();
    });

    it.each([
        ['scan', 'Waiting for the scan'],
        ['recheck', 'Waiting for the face re-check'],
    ])('says what it waits for (%s), keeping the progress in view', (waitingFor, words) => {
        show({ state: 'waiting', active: false, waitingFor, secondsLeft: null });

        expect(screen.getByText(words)).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toBeInTheDocument();
        expect(screen.queryByText(/left is shown|min left/)).toBeNull();
    });

    it('says when it tries again after a failure', () => {
        const retryAt = new Date(2030, 0, 1, 20, 45).getTime();
        show({ state: 'retrying', active: false, retryAt, secondsLeft: null });

        const time = new Date(retryAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        expect(screen.getByText(`Trying again at ${time}`)).toBeInTheDocument();
    });

    it('shows no progress bar when there is nothing to group', () => {
        show({ state: 'idle', active: false, offset: 0, total: 0, remaining: 0, secondsLeft: null });

        expect(screen.getByText('Nothing to group')).toBeInTheDocument();
        expect(screen.queryByRole('progressbar')).toBeNull();
    });

    describe('the other jobs', () => {
        const jobs = [
            { id: 'face-check', label: 'Face check', state: 'running', detail: null, remaining: 42000, lastProblem: null, setAside: null, controls: ['mode'] },
            { id: 'grouping', label: 'Face grouping', state: 'running', detail: null, remaining: 18330, lastProblem: null, setAside: null, controls: [] },
            { id: 'captions', label: 'Photo descriptions and tags', state: 'waiting-until-away', detail: null, remaining: 13000, lastProblem: null, setAside: null, controls: ['mode'] },
        ];

        it('lists each job with its state and count', () => {
            work.jobs = jobs;
            show();

            expect(screen.getByText('Face check')).toBeInTheDocument();
            expect(screen.getByText('42,000 left')).toBeInTheDocument();
            expect(screen.getByText('Photo descriptions and tags')).toBeInTheDocument();
            expect(screen.getByText('Waiting until you are away')).toBeInTheDocument();
        });

        it('shows face grouping once, in its own row with the progress bar', () => {
            work.jobs = jobs;
            show();

            expect(screen.getAllByText('Face grouping')).toHaveLength(1);
            expect(screen.getByRole('progressbar', { name: 'Face grouping progress' })).toBeInTheDocument();
        });

        it('folds the jobs with nothing to do, or turned off, into one line the user can open', () => {
            work.jobs = [
                ...jobs,
                { id: 'duplicates', label: 'Duplicate check', state: 'nothing-to-do', detail: null, remaining: 0, lastProblem: null, setAside: null, controls: [] },
                { id: 'picture-check', label: 'Picture check', state: 'off', detail: null, remaining: 5, lastProblem: null, setAside: null, controls: ['mode'] },
            ];
            show();

            const summary = screen.getByText('2 more jobs have nothing to do or are off');
            expect(summary.closest('details')).not.toHaveAttribute('open');
            expect(screen.getByText('Duplicate check').closest('details')).toBe(summary.closest('details'));
            expect(screen.getByText('Face check').closest('details')).toBeNull();
        });

        it('keeps a job with a problem in view even when it has nothing left to do', () => {
            work.jobs = [{ id: 'search-index', label: 'Face search index', state: 'nothing-to-do', detail: null, remaining: 0, lastProblem: 'The last rebuild failed; trying again later', setAside: null, controls: [] }];
            show();

            expect(screen.getByText('Face search index').closest('details')).toBeNull();
        });

        it('says so when no job has anything to do, instead of showing an empty card', () => {
            work.jobs = jobs.map(job => ({ ...job, state: 'nothing-to-do', remaining: 0 }));
            show({ state: 'idle', active: false, offset: 0, total: 0, remaining: 0, secondsLeft: null });

            expect(screen.getByText('2 more jobs have nothing to do or are off')).toBeInTheDocument();
        });
    });
});
