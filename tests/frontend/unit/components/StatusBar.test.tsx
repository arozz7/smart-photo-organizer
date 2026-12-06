/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import StatusBar from '../../../../src/components/StatusBar';

const ai: Record<string, unknown> = {};
const work: { jobs: unknown[] } = { jobs: [] };
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));
vi.mock('../../../../src/context/ScanContext', () => ({ useScan: () => ({ scanning: false }) }));
vi.mock('../../../../src/hooks/useScanProgress', () => ({ useScanProgress: () => ({ progress: null, elapsedMs: 0 }) }));
vi.mock('../../../../src/hooks/useBackgroundWork', () => ({ useBackgroundWork: () => work.jobs }));

const idleAI = () => ({
    calculatingBlur: false, blurProgress: { current: 0, total: 0 }, isModelLoading: false, isCoolingDown: false, cooldownTimeLeft: 0,
    processingQueue: [], isThrottled: false, isProcessing: false, isPaused: false, setIsPaused: vi.fn(),
    recheckStatus: { active: false, offset: 0, total: 0 }, bucketingStatus: { active: false, offset: 0, total: 0 },
});
const job = (id: string, label: string, state = 'running', remaining: number | null = 10) => ({ id, label, state, detail: null, remaining, lastProblem: null, setAside: null, controls: [] });
const show = () => render(<MemoryRouter><StatusBar /></MemoryRouter>);

describe('StatusBar', () => {
    beforeEach(() => { Object.assign(ai, idleAI()); work.jobs = []; });

    it('shows nothing when nothing is happening', () => {
        const { container } = show();

        expect(container).toBeEmptyDOMElement();
    });

    it('names the background jobs that are working, with a link to the Queues page', () => {
        work.jobs = [job('face-check', 'Face check'), job('grouping', 'Face grouping')];
        show();

        expect(screen.getByRole('status')).toHaveTextContent('Background: Face check, Face grouping');
        expect(screen.getByRole('link', { name: /Background/ })).toHaveAttribute('href', '/queues');
    });

    it('does not count jobs that wait, are off, or have nothing left', () => {
        work.jobs = [job('a', 'A', 'waiting-until-away'), job('b', 'B', 'off'), job('c', 'C', 'nothing-to-do', 0), job('d', 'D', 'cannot-run')];
        const { container } = show();

        expect(container).toBeEmptyDOMElement();
    });

    it('keeps the grouping progress out of the bar; the Queues page shows it', () => {
        ai.bucketingStatus = { active: true, offset: 5, total: 10 };
        work.jobs = [job('grouping', 'Face grouping')];
        show();

        expect(screen.queryByText(/Grouping Faces/)).toBeNull();
    });
});
