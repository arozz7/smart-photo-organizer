/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Toast } from '../../../../src/components/ui/ToastNotification';

const show = (type: 'success' | 'error' | 'info' | 'warning' | 'loading') =>
    render(<Toast type={type} title="Title" description="Something happened" onDismiss={vi.fn()} />);

describe('Toast', () => {
    it.each([
        ['success', 'Success'],
        ['error', 'Error'],
        ['info', 'Information'],
        ['warning', 'Warning'],
        ['loading', 'In progress'],
    ] as const)('says what a %s message is in words as well as colour and symbol', (type, word) => {
        const { container } = show(type);

        expect(screen.getByText(word)).toBeInTheDocument();
        expect(container.querySelector('svg')).not.toBeNull();
    });

    it('announces an error at once and the others politely', () => {
        const { unmount } = show('error');
        expect(screen.getByRole('alert')).toBeInTheDocument();
        unmount();

        show('success');
        expect(screen.getByRole('status')).toBeInTheDocument();
    });

    it('uses colour tokens, no blurred panel and no transition of everything', () => {
        const { container } = show('warning');

        const html = container.innerHTML;
        expect(html).not.toMatch(/-(gray|slate|indigo|red|green|blue|yellow|white|black)\b/);
        expect(html).not.toContain('backdrop-blur');
        expect(html).not.toContain('transition-all');
    });

    it('lets the user dismiss it by name', () => {
        show('info');

        expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
    });
});
