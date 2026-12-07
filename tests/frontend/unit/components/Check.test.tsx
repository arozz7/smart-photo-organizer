/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

import Check from '../../../../src/components/Check';

const counts = { unsure: 1204, pictures: 12, doubtful: 3, groups: 988 };

describe('Check', () => {
    it('lets the user choose why a face is checked, with the count of each reason, and says which is open', () => {
        render(<Check view="pictures" onViewChange={vi.fn()} counts={counts}><div>LIST</div></Check>);

        expect(screen.getByRole('button', { name: /Unsure detections/ })).toHaveTextContent('1,204');
        expect(screen.getByRole('button', { name: /Look like pictures/ })).toHaveTextContent('12');
        expect(screen.getByRole('button', { name: /Doubtful, already named/ })).toHaveTextContent('3');
        expect(screen.getByRole('button', { name: /Whole groups/ })).toHaveTextContent('988');
        expect(screen.getByRole('button', { name: /Look like pictures/ })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: /Unsure detections/ })).toHaveAttribute('aria-pressed', 'false');
    });

    it('shows a dash, not a zero, for a count that is not known yet', () => {
        render(<Check view="unsure" onViewChange={vi.fn()} counts={{ ...counts, doubtful: undefined }}><div>LIST</div></Check>);

        expect(screen.getByRole('button', { name: /Doubtful, already named/ })).toHaveTextContent('–');
    });

    it('switches the reason when another is pressed, and does nothing for the open one', () => {
        const onViewChange = vi.fn();
        render(<Check view="unsure" onViewChange={onViewChange} counts={counts}><div>LIST</div></Check>);

        fireEvent.click(screen.getByRole('button', { name: /Unsure detections/ }));
        expect(onViewChange).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: /Doubtful, already named/ }));
        expect(onViewChange).toHaveBeenCalledWith('doubtful');
        fireEvent.click(screen.getByRole('button', { name: /Whole groups/ }));

        expect(onViewChange).toHaveBeenCalledWith('groups');
    });

    it('shows the list it is given', () => {
        render(<Check view="unsure" onViewChange={vi.fn()} counts={counts}><div>THE LIST</div></Check>);

        expect(screen.getByText('THE LIST')).toBeInTheDocument();
    });
});
