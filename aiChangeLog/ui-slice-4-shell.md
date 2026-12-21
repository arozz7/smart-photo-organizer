# UI retrofit, slice 4: shell and shared pieces (Graphite)

First visible change. Moved to colour tokens: sidebar, status line, AI status chip, toasts, confirmation dialog, action menu, empty state, spinner.

- `SidebarLink` extracted to `src/components/SidebarLink.tsx` (from `Layout.tsx`): current page = tint + 3 px accent bar + `aria-current`; hover is lighter than the tint.
- Sidebar header shows the short "SPO" logo (`src/assets/spo-compact-on-dark.svg`, name "Smart Photo Organizer"); version is plain text (the dead "View changelog" button with a TODO is gone).
- `src/components/ui/buttonStyles.ts`: primary (the only accent fill), secondary, ghost, danger (tinted text) and field classes, used by the dialog, menu and empty state.
- `index.css`: derived `bg-accent-hover`, `bg-accent-pressed`, `bg-pressed`, `bg-danger-hover`, `bg-danger-pressed`; keyboard focus ring now the accent.
- Toasts say Success / Error / Information / Warning / In progress in words (screen readers), errors use `role="alert"`, dismiss button has a name; no blur, no `transition-all`.
- Status line: one hue family by state (success, info, warning) instead of eight; text raised to 11 px minimum.
- Palette baseline lowered (`npm run tokens:baseline`).

Tests: SidebarLink (4), ToastNotification (4), buttonStyles (5), derived utilities and focus ring in themeContrast.
Not checked: the running app. The owner's look closes this slice (look gate).
