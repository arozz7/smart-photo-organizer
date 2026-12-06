# UI slice 7a: the rules a class can break, enforced by one test

Plan: `docs/plans/ui-retrofit-plan.md`, slice 7 (component pass), first part.

- **Focus ring:** the keyboard focus ring was in a style layer that `outline-none` (45 uses) overrides, so those controls showed no ring. It is now an unlayered `!important` rule in `src/index.css`; a control that also has its own ring shows both.
- **Reduced motion:** one rule in `index.css` shortens every animation and transition when the system asks for reduced motion (was handled in 2 files). Spinners are left turning, since they say work is going on.
- **Type floor:** 64 uses of `text-[8px]`, `[9px]`, `[10px]` raised to 11 px (41 files); text may wrap a little earlier in tight places.
- **Motion:** 47 `transition-all` replaced by Tailwind's `transition` (colours, opacity, shadow and transforms only).
- **Guard:** `tests/frontend/unit/tokens/uiRulesGuard.test.ts` fails if a source file gets a text size under 11 px or `transition-all`, and checks the focus and reduced-motion rules in `index.css`.
- **Still open in slice 7** (not done here): accessible names for icon-only buttons, live regions for status changes, empty, loading and error states per screen, Tailwind size names mapped to the type scale, dialogs sized to the window. They need a screen-by-screen walk with the running app.
- **Look:** small text is a little larger and the ring now appears on more controls; needs the owner's look.
