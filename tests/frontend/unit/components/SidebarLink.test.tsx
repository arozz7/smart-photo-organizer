/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { SidebarLink } from '../../../../src/components/SidebarLink';

const renderAt = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <SidebarLink to="/library" icon={<span>i</span>}>Library</SidebarLink>
            <SidebarLink to="/people" icon={<span>i</span>} badge={<span>3</span>}>People</SidebarLink>
        </MemoryRouter>,
    );

describe('SidebarLink', () => {
    it('marks the current page for assistive technology, and only that page', () => {
        renderAt('/library');

        expect(screen.getByRole('link', { name: /Library/ })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: /People/ })).not.toHaveAttribute('aria-current');
    });

    it('shows the current page by more than colour: a tint and an accent bar at its left edge', () => {
        renderAt('/library');

        const current = screen.getByRole('link', { name: /Library/ });
        expect(current.className).toContain('bg-accent-subtle');
        expect(current.querySelector('[data-testid="current-bar"]')).not.toBeNull();
        const other = screen.getByRole('link', { name: /People/ });
        expect(other.className).not.toContain('bg-accent-subtle');
        expect(other.querySelector('[data-testid="current-bar"]')).toBeNull();
    });

    it('uses colour tokens only, with no palette class', () => {
        renderAt('/library');

        for (const link of screen.getAllByRole('link')) expect(link.className).not.toMatch(/-(gray|indigo|white|black)\b/);
    });

    it('shows its badge', () => {
        renderAt('/library');

        expect(screen.getByText('3')).toBeInTheDocument();
    });
});
