/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import RemoveFacesButton from '../../../../src/components/RemoveFacesButton';

const setup = (props: Partial<React.ComponentProps<typeof RemoveFacesButton>> = {}) => {
    const onRemove = vi.fn();
    render(<RemoveFacesButton count={3} onRemove={onRemove} {...props} />);
    return { onRemove };
};

describe('RemoveFacesButton', () => {
    it('removes nothing on the first click: it asks, naming the number of faces and that it cannot be undone', () => {
        const { onRemove } = setup();

        fireEvent.click(screen.getByText('Remove: not a face'));

        expect(screen.getByText(/Remove 3 faces\?/)).toBeTruthy();
        expect(screen.getByText(/cannot be undone/)).toBeTruthy();
        expect(onRemove).not.toHaveBeenCalled();
    });

    it('says "1 face" for a single face', () => {
        setup({ count: 1 });

        fireEvent.click(screen.getByText('Remove: not a face'));

        expect(screen.getByText(/Remove 1 face\?/)).toBeTruthy();
    });

    it('removes once the question is confirmed', async () => {
        const { onRemove } = setup();
        fireEvent.click(screen.getByText('Remove: not a face'));

        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

        await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));
    });

    it('removes nothing when the question is cancelled', () => {
        const { onRemove } = setup();
        fireEvent.click(screen.getByText('Remove: not a face'));

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(onRemove).not.toHaveBeenCalled();
    });

    it('adds the note a tab gives (the faces of a person are taken out of that person first)', () => {
        setup({ note: 'They are taken out of their person first.' });

        fireEvent.click(screen.getByText('Remove: not a face'));

        expect(screen.getByText(/taken out of their person first/)).toBeTruthy();
    });

    it('cannot be used while the tab is busy', () => {
        setup({ disabled: true });

        expect((screen.getByText('Remove: not a face').closest('button') as HTMLButtonElement).disabled).toBe(true);
    });
});
