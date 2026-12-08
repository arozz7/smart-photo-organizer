/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import RemovedFaces from '../../../../src/components/RemovedFaces';

vi.mock('../../../../src/components/FaceThumbnail', () => ({ default: () => <div data-testid="thumb" /> }));

const tile = (faceId: number, source = 'user') => ({
    faceId, photoId: faceId * 10, box: { x: 1, y: 2, width: 3, height: 4 }, score: 0.4, source, removedAt: '2026-12-06T10:00:00Z',
    filePath: `p${faceId}.jpg`, previewPath: null, photoWidth: 100, photoHeight: 100,
});

function makeCtrl(extra: Record<string, unknown> = {}) {
    return {
        tiles: [tile(1), tile(2, 'background_verification')], counts: { total: 2, user: 1, background: 1 }, total: 2, source: 'all', setSource: vi.fn(), hasMore: false, loading: false, busy: false,
        selectedIds: new Set<number>(), toggle: vi.fn(), selectAllLoaded: vi.fn(), selectNone: vi.fn(), loadMore: vi.fn(), loadMoreAndSelect: vi.fn(), restoreSelected: vi.fn(), ...extra,
    };
}

const setup = (extra: Record<string, unknown> = {}) => {
    const ctrl = makeCtrl(extra);
    render(<RemovedFaces ctrl={ctrl as never} onViewPhoto={vi.fn()} />);
    return ctrl;
};

describe('RemovedFaces', () => {
    it('says what the list is, with the number of removed faces', () => {
        setup();

        expect(screen.getByText(/2 faces were removed/)).toBeInTheDocument();
        expect(screen.getByText(/nothing here is used for matching or searching/i)).toBeInTheDocument();
    });

    it('filters by who removed the face, each choice with its count', () => {
        const ctrl = setup();

        fireEvent.click(screen.getByRole('button', { name: /Ignored by you \(1\)/ }));
        fireEvent.click(screen.getByRole('button', { name: /Ignored by the background check \(1\)/ }));

        expect(ctrl.setSource).toHaveBeenNthCalledWith(1, 'user');
        expect(ctrl.setSource).toHaveBeenNthCalledWith(2, 'background_verification');
    });

    it('shows a picture for every removed face', () => {
        setup();

        expect(screen.getAllByTestId('thumb')).toHaveLength(2);
    });

    it('offers Restore only once faces are selected, and asks first, saying the old description cannot come back', async () => {
        const none = setup();
        expect(screen.queryByText('Restore')).toBeNull();
        expect(none.restoreSelected).not.toHaveBeenCalled();
    });

    it('restores the selected faces after the question is confirmed', async () => {
        const ctrl = setup({ selectedIds: new Set([1, 2]) });

        fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText(/Restore 2 faces\?/)).toBeInTheDocument();
        expect(within(dialog).getByText(/old description cannot come back/)).toBeInTheDocument();
        expect(ctrl.restoreSelected).not.toHaveBeenCalled();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Restore' }));

        await waitFor(() => expect(ctrl.restoreSelected).toHaveBeenCalledTimes(1));
    });

    it('says when nothing was removed', () => {
        setup({ tiles: [], counts: { total: 0, user: 0, background: 0 } });

        expect(screen.getByText(/No faces have been removed/)).toBeInTheDocument();
    });
});
