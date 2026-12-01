/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SpeedLine } from '../../../../src/components/queues/SpeedLine';
import { TimeSplitBar } from '../../../../src/components/queues/TimeSplitBar';
import { LibraryRing } from '../../../../src/components/queues/LibraryRing';

const record = (id: number, ms: number, status = 'success') =>
    ({ id, photo_id: id, file_path: `X/p${id}.jpg`, status, scan_ms: ms, tag_ms: 500, timestamp: id });

describe('SpeedLine', () => {
    it('draws the successful photos, oldest to newest, and names each point', () => {
        const { container } = render(<SpeedLine history={[record(3, 2500), record(2, 90, 'error'), record(1, 500)]} />);

        expect(screen.getByRole('img', { name: 'Analysis time per photo, last 2: from 1.0 to 3.0 seconds' })).toBeInTheDocument();
        expect([...container.querySelectorAll('title')].map(t => t.textContent)).toEqual(['p1.jpg: 1.0 s', 'p3.jpg: 3.0 s']);
        expect(container.querySelector('polyline')!.getAttribute('points')!.split(' ')).toHaveLength(2);
    });

    it('says when there is too little to draw', () => {
        render(<SpeedLine history={[record(1, 500)]} />);

        expect(screen.getByText('The speed line appears after two scanned photos.')).toBeInTheDocument();
    });
});

describe('TimeSplitBar', () => {
    it('shares the bar between loading, faces and tags, and writes each time', () => {
        const { container } = render(<TimeSplitBar load={100} faces={300} tags={0} />);

        expect(screen.getByText('Load and decode').parentElement).toHaveTextContent('100 ms');
        expect(screen.getByText('Faces').parentElement).toHaveTextContent('300 ms');
        expect(screen.getByText('Tags').parentElement).toHaveTextContent('0 ms');
        const parts = [...container.querySelectorAll<HTMLElement>('[data-part]')];
        expect(parts.map(part => [part.dataset.part, part.style.flexGrow])).toEqual([['Load and decode', '100'], ['Faces', '300']]);
    });
});

describe('LibraryRing', () => {
    it('lists every part of the library, which add up to the whole', () => {
        render(<LibraryRing scanned={75} waiting={20} failed={5} missing={0} />);

        expect(screen.getByRole('img', { name: '75 of 100 photos scanned' })).toBeInTheDocument();
        expect(screen.getByText('Scanned').parentElement).toHaveTextContent('75');
        expect(screen.getByText('Waiting').parentElement).toHaveTextContent('20');
        expect(screen.getByText('Failed').parentElement).toHaveTextContent('5');
        expect(screen.queryByText('File not found')).not.toBeInTheDocument();
    });

    it('lists never-scanned photos whose file was not found as their own part', () => {
        render(<LibraryRing scanned={1} waiting={0} failed={0} missing={3} />);

        expect(screen.getByText('File not found').parentElement).toHaveTextContent('3');
        expect(screen.getByRole('img', { name: '1 of 4 photos scanned' })).toBeInTheDocument();
    });
});
