---
version: alpha
name: Smart Photo Organizer
description: A private desktop app that organises a large photo library by people, places and quality, with AI that runs on the owner's own machine.
guidelines: v0.3
themes:
  offered: [graphite, sand]
  default: graphite
  follow-system: true
colors:
  accent:
    light: "#555e4e"              # brand sage, darkened to pass on a light theme
    dark: "#89977d"               # brand sage
  accent-contrast:
    light: "#ffffff"
    dark: "#0a0a0a"
brand:                            # logo, icon and splash only; never a state
  charcoal: "#252725"
  sage: "#89977d"
  deep-sage: "#69785e"
  soft-sage: "#b9b99a"
  amber: "#d4a45e"
  sand: "#d9cdbb"
  ivory: "#f5f1e8"
  deep-amber: "#b98440"           # the next three: aperture blades only
  olive: "#4b5345"
  slate: "#3a3e36"
typography:
  font-family: Inter
  wordmark: Montserrat             # the logo only
  mono: "Cascadia Mono, Consolas, monospace"
rounded:
  small: 4px
  medium: 8px
  large: 12px
---

# Smart Photo Organizer design

**Status: APPROVED 2026-11-29.** Nothing in the app has changed yet. The retrofit is planned in `docs/plans/ui-retrofit-plan.md`. The brand comes from `docs/branding/`; where it and the shared rules disagree, this file says which wins. This file replaces the visual guidelines in `docs/specs/design_spec.md` section 5. It describes the target; "(slice N)" marks what arrives with a later step of the plan.

## Overview
The app is a long-session tool for one person sorting tens of thousands of photographs: finding people, places, duplicates and poor pictures, and letting local AI work in the background. It should feel calm, dense and quick, with the photographs as the colour on screen. Operate mode.

## Colors
- **Shared tokens:** the 18 tokens of the shared guidelines, with the shared theme values used as given. They are not repeated here.
- **Accent pair (the app's own):** the brand's sage. `#89977d` on Graphite with `#0a0a0a` text on filled buttons (lowest text pair 5.08:1); `#555e4e` with white on Sand (5.00:1). Both pass the shared rules: text on every surface, button text at rest, hover and pressed, text on the selection tint, selected at least 1.5 times stronger than hover, and at least 40 apart from every status colour. Sage as supplied, and Deep Sage `#69785e`, fail on light surfaces.
- **Sage is near the success green in feel.** It passes the distance rule, and success is never shown by colour alone.
- **Amber is a brand colour, not an interface colour.** It sits 27 apart from the warning colour on Graphite (40 needed), so a suggestion drawn in amber would read as a caution. AI suggestions are marked with a symbol and the word, in the accent.
- **The brand's own dark surfaces are not used** (`#20231f`, `#2b2f29`): sage as supplied fails on them, and their green cast sits around photographs. Graphite is neutral. Sand's page colour is all but the brand ivory.
- **Accent is never a status.** Running, saved and found use `success`; caution uses `warning`; failure and destructive actions use `danger`; neutral notices use `info`.
- **App-level chart colours:** `chart-1`, `chart-2`, `chart-3` for the parts of a graph. The current blue, orange and teal were checked on the old panel colour only; each theme gets its own values, checked on its own surface, with a legend naming every part.
- **Colours drawn on photographs** (face boxes, masks, transform handles, canvas guides) stay raw on purpose: they must show on any picture and must not change with the theme. Only the files named in the token test may contain raw colours.

## Typography
Inter (bundled, variable) with the system fallback; the system mono stack for file paths where they are code-like. Montserrat appears only in the logo's wordmark, drawn as shapes so no extra font ships. Sizes: 11 caption, 13 body, 14 control, 16 heading, 20 title. Tabular figures for counts, times and sizes. Nothing smaller than 11 px.

## Logo and icon
The artwork in `docs/branding/` (redrawn from the brand board and approved 2026-11-29).
- **App icon:** the camera and aperture on the ivory tile, which stays visible on a dark taskbar. Sizes of 32 px and below use the small icon (the aperture alone). All PNG and ICO files are made from the SVG by a script, never by hand.
- **Logo:** the full lockup on splash and first-run screens, the short lockup ("SPO") where space is tight; each has a version for dark backgrounds. Clear space of one aperture radius; no stretching, gradients or shadows.
- Tagline: "Smarter Photos. Private by Design."

## Name
Approved 2026-11-29, with the short lockup.

- **Smart Photo Organizer** in full: window title, installer and shortcuts, splash and first-run screens, the README title, and messages that must say which app is speaking (such as a library upgrade).
- **SPO:** the sidebar header, other tight places, and repeat mentions after the full name ("Smart Photo Organizer (SPO)" on first use). Its accessible name stays the full name.
- **Never renamed to the short form:** the product and program names the installer uses, the data folder, the repository and download addresses. Changing them would lose settings or break downloads.

## Layout
- **Shell:** a sidebar (Home, Library, Search, People, Locations; then Create, Compose, Queues, Tools, Duplicates; then Settings), the screen, and a status line at the bottom. The photo view opens over the screen.
- **Density:** comfortable. No compact switch until a screen needs it.
- **Sizing (guidelines 5b):** the minimum window is 1100 x 700 (a deviation, below), never opened larger than the screen. Content scrolls inside its own region and the chrome stays; dialogs stay inside the window with a 16 px margin and their own scroll; grids add columns on large monitors; window size, position and maximised state are remembered and a saved position must be on a visible monitor (slice 3).

## App-specific controls
Built from tokens and the shared states, and not to be copied by other apps until proposed to the studio (guidelines 9b): face tile with assignment badge; naming field with person suggestions; before and after slider; layer row; queue progress with time left; ring, line and split-bar graphs.

## Elevation and depth
Flat surface steps: `surface-0` page, `surface-1` panels and sidebar, `surface-2` toolbars, raised cards, dialogs and menus, `surface-3` hover on a neutral fill. Shadows only on floating panels, menus and dialogs. No translucent or blurred panels.

## Shapes
The shared radius family: 4 inputs, 8 buttons and menus, 12 dialogs and cards, full for pills.

## Motion and micro-interaction
Only `transform` and `opacity`, 100 to 120 ms for hover and toggles, 160 to 200 ms for panels and dialogs. Nothing moves while idle or while the window is hidden; reduced motion turns off everything non-essential. Progress bars and rolling counts show real change only. No `transition-all`.

## Voice and content
Reassuring, precise and warm; no "100% secure" style promises. Plain words, sentence case, active-voice actions that name what they do ("Delete 3 photos"). A message says what happened and what to do next. Every list and screen has an empty, loading and error state. Original files are never described as deleted unless they are.

## Components
Tailwind 4 with the app's own components; Radix primitives for dialog, slider, switch, tabs and tooltip; Virtuoso for long lists; NumberFlow for changing counts. Icons: lucide-react (since 0.8.54; the Radix icon set is removed), drawn with 1.75 to 2 px strokes and round caps as the brand asks. Radix icons and hand-drawn icons remain until the icon slice adds lucide (slice 8); until then no third kind is added.

## Themes (ours)
Graphite (dark, default) and Sand (light), plus follow the system. Chosen under Settings, remembered in the app's settings, applied as `data-theme` on the page root with `color-scheme` (slice 6). The window's first-paint colour follows the theme (slice 6). The photo view's backdrop is `stage`, a neutral grey in both themes. A white surround around the photo is not offered yet.

## Token map (today's classes to the vocabulary)
A guide, not a search and replace: each use is judged by what it means.

| Today | Token |
|---|---|
| `bg-gray-900`, body | `surface-0` |
| `bg-gray-800` (panels, sidebar, cards) | `surface-1` |
| raised cards, toolbars, dialogs, menus (`bg-gray-800` or `-700`) | `surface-2` |
| `hover:bg-gray-700`, `-600` | derived hover (`surface-3` on neutral fills) |
| `border-gray-700`, `-800` | `border` |
| `border-gray-600` on inputs and buttons | `border-strong` |
| `text-white`, `text-gray-100`, `-200` | `text-primary` |
| `text-gray-300`, `-400` | `text-secondary` |
| `text-gray-500`, `-600` | `text-tertiary` (disabled controls: half opacity instead) |
| `bg-indigo-600`, `-500` (primary action) | `accent` with `accent-contrast` |
| `text-indigo-300`, `-400` (links, emphasis) | `accent` |
| selected `bg-indigo-600` or tints | `accent-subtle` plus a 3 px `accent` bar |
| green, emerald / yellow, amber, orange / red, rose / blue, sky | `success` / `warning` / `danger` / `info`, each with a symbol and a word |
| purple, violet, pink | `accent` or `info` by meaning; no extra hue |

## Deviations (ours)
| Rule (guideline section) | What this app does instead | Reason | Date |
|---|---|---|---|
| Minimum window 640 x 480 (5b) | 1100 x 700, clamped to the screen | The side panels of Create and the creative tools need the width (inferred from their fixed sizes; check in slice 3). On a 1080p screen at 150 percent scaling, 700 px of height does not fully fit. | 2026-11-29 |

## Do's and Don'ts
- Do use token names; no palette class and no hex value outside the photo-overlay files.
- Do show status as symbol, word and colour.
- Do keep every control reachable by keyboard with a visible focus ring; never remove an outline without a replacement.
- Don't tint the area around a photo.
- Don't add a library for something the app already covers.
