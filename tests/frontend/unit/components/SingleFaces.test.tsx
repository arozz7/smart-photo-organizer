/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../src/components/FaceThumbnail', () => ({ default: ({ src }: { src: string }) => <img alt="face" src={src} /> }));

import SingleFaces from '../../../../src/components/SingleFaces';

const box = { x: 0, y: 0, width: 10, height: 10 };
const face = (id: number, likelyBackground: boolean) => ({ id, photo_id: id * 10, person_id: null, box, file_path: `p${id}.jpg`, likelyBackground });

function ctrl(extra: Record<string, unknown> = {}) {
    const faces = [face(1, true), face(2, true), face(3, false)];
    return {
        faces, total: 3, hasMore: false, loadMore: vi.fn(), busy: false, likelyCount: 2, likelySamples: faces.slice(0, 2), checking: false,
        selected: new Set<number>(), selectedFaces: [], toggle: vi.fn(), selectAllLoaded: vi.fn(), clearSelection: vi.fn(), ignoreSelected: vi.fn(), ignoreAllLikely: vi.fn(), dropFaces: vi.fn(),
        ...extra,
    } as never;
}
const show = (c = ctrl(), onName = vi.fn()) => render(<SingleFaces ctrl={c} containerRef={() => undefined} gridStyle={{}} onName={onName} onViewPhoto={vi.fn()} />);

describe('SingleFaces', () => {
    it('labels the likely background faces and no others', () => {
        show();

        expect(screen.getAllByText('likely background')).toHaveLength(2);
        expect(screen.getAllByRole('img')).toHaveLength(3);
    });

    it('shows the count on the button to ignore all likely background faces', () => {
        show();

        expect(screen.getByRole('button', { name: 'Ignore all likely background faces (2)' })).toBeInTheDocument();
    });

    it('has no such button while the check has not run, or when it found nothing', () => {
        const { rerender } = show(ctrl({ likelyCount: undefined, checking: true }));
        expect(screen.queryByRole('button', { name: /Ignore all likely/ })).toBeNull();
        expect(screen.getByText(/Looking for faces that are only in the background/)).toBeInTheDocument();

        rerender(<SingleFaces ctrl={ctrl({ likelyCount: 0 })} containerRef={() => undefined} gridStyle={{}} onName={vi.fn()} onViewPhoto={vi.fn()} />);
        expect(screen.queryByRole('button', { name: /Ignore all likely/ })).toBeNull();
    });

    it('asks first, shows samples, and ignores only after the user confirms', () => {
        const c = ctrl();
        show(c);

        fireEvent.click(screen.getByRole('button', { name: /Ignore all likely background faces/ }));
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText(/Ignore 2 faces that look like people in the background/)).toBeInTheDocument();
        expect(within(dialog).getAllByRole('img')).toHaveLength(2);
        expect((c as unknown as { ignoreAllLikely: () => void }).ignoreAllLikely).not.toHaveBeenCalled();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Ignore 2 faces' }));
        expect((c as unknown as { ignoreAllLikely: () => void }).ignoreAllLikely).toHaveBeenCalledTimes(1);
    });

    it('leaves everything alone when the user cancels', () => {
        const c = ctrl();
        show(c);

        fireEvent.click(screen.getByRole('button', { name: /Ignore all likely background faces/ }));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

        expect((c as unknown as { ignoreAllLikely: () => void }).ignoreAllLikely).not.toHaveBeenCalled();
    });

    it('offers Name and Ignore for the selected faces', () => {
        const selectedFaces = [face(3, false)];
        const c = ctrl({ selected: new Set([3]), selectedFaces });
        const onName = vi.fn();
        show(c, onName);

        fireEvent.click(screen.getByText('Name'));
        fireEvent.click(screen.getByText('Ignore'));

        expect(onName).toHaveBeenCalledWith(selectedFaces);
        expect((c as unknown as { ignoreSelected: () => void }).ignoreSelected).toHaveBeenCalled();
    });

    it('says so when there is nothing to review', () => {
        show(ctrl({ faces: [], total: 0, likelyCount: 0 }));

        expect(screen.getByText('No single faces to review.')).toBeInTheDocument();
    });
});
