/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { JobRow } from '../../../../src/components/queues/JobRow';
import type { JobStatus } from '../../../../electron/core/services/backgroundWork/jobStatus';

const job = (over: Partial<JobStatus> = {}): JobStatus => ({
    id: 'face-check', label: 'Face check', state: 'running', detail: null, remaining: 41234, lastProblem: null, setAside: null, controls: [], ...over,
});

describe('JobRow', () => {
    it('shows the name, the state in words and how many are left', () => {
        render(<JobRow job={job()} />);

        expect(screen.getByText('Face check')).toBeInTheDocument();
        expect(screen.getByText('Running')).toBeInTheDocument();
        expect(screen.getByText('41,234 left')).toBeInTheDocument();
    });

    it('says nothing about a count it does not have', () => {
        render(<JobRow job={job({ remaining: null })} />);

        expect(screen.queryByText(/left/)).toBeNull();
    });

    it('says nothing is left, in words, when the job is finished', () => {
        render(<JobRow job={job({ state: 'nothing-to-do', remaining: 0 })} />);

        expect(screen.getByText('Nothing to do')).toBeInTheDocument();
        expect(screen.queryByText(/ left/)).toBeNull();
    });

    it('shows the last problem and the number set aside when there are any', () => {
        render(<JobRow job={job({ lastProblem: 'Three checks failed', setAside: 3 })} />);

        expect(screen.getByText('Three checks failed')).toBeInTheDocument();
        expect(screen.getByText('41,234 left · 3 set aside')).toBeInTheDocument();
    });

    it('says why a job cannot run', () => {
        render(<JobRow job={job({ state: 'cannot-run', detail: 'The vision model is not installed' })} />);

        expect(screen.getByText('Cannot run: The vision model is not installed')).toBeInTheDocument();
    });

    it('points to where the job is set up when it has a mode', () => {
        render(<JobRow job={job({ controls: ['mode'] })} />);

        expect(screen.getByText(/Settings/)).toBeInTheDocument();
    });
});
