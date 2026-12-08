/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Review from '../../../../src/components/Review';

describe('Review', () => {
    it('switches between Groups, Single faces and Turned faces, with their counts', () => {
        const onViewChange = vi.fn();
        render(<Review view="groups" onViewChange={onViewChange} counts={{ groups: 120, single: 4500, turned: 1920 }}><div>OPEN LIST</div></Review>);

        expect(screen.getByRole('button', { name: /Groups/ })).toHaveTextContent('(120)');
        expect(screen.getByRole('button', { name: /Single faces/ })).toHaveTextContent('(4,500)');
        expect(screen.getByRole('button', { name: /Turned faces/ })).toHaveTextContent('(1,920)');
        expect(screen.getByText('OPEN LIST')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Single faces/ }));

        expect(onViewChange).toHaveBeenCalledWith('single');
    });

    it('shows a dash for a count that is not known yet, not a zero', () => {
        render(<Review view="turned" onViewChange={vi.fn()} counts={{ groups: 1, single: 2, turned: undefined }}>{null}</Review>);

        expect(screen.getByRole('button', { name: /Turned faces/ })).toHaveTextContent('(–)');
        expect(screen.getByRole('button', { name: /Turned faces/ })).toHaveAttribute('aria-pressed', 'true');
    });

    it('does nothing when the open view is chosen again', () => {
        const onViewChange = vi.fn();
        render(<Review view="groups" onViewChange={onViewChange} counts={{ groups: 1, single: 2, turned: 3 }}>{null}</Review>);

        fireEvent.click(screen.getByRole('button', { name: /Groups/ }));

        expect(onViewChange).not.toHaveBeenCalled();
    });
});
