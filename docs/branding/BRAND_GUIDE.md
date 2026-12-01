# Smart Photo Organizer — Brand Guide

## Brand essence
**Smarter Photos. Private by Design.**

Smart Photo Organizer is a privacy-focused, local-first photo management application. Its identity should feel calm, capable, thoughtful, and photography-centric—not like a generic AI product.

## Original logo concept
The primary mark combines a simple wireframe camera body with a segmented aperture. The camera outline anchors the symbol in photography; the aperture represents focus, discovery, and intelligent image processing. The mark should remain recognizable at small sizes.

### Logo usage
- Use `logos/smart-photo-organizer-primary.svg` for the full horizontal lockup, and `-on-dark` on dark surfaces.
- Use `logos/spo-compact.svg` (or `-on-dark`) where the full name does not fit.
- Use `icons/spo-app-icon-small.svg` for icons of 32 px and below.
- Use `icons/spo-app-icon-light.svg` on light surfaces.
- Use `icons/spo-app-icon-dark.svg` on dark surfaces.
- Use the monochrome lockup when color reproduction is limited.
- Keep clear space around the logo equal to at least the aperture radius.
- Do not stretch, rotate, add gradients, add shadows, or rearrange the aperture blades.
- Do not place the full-color logo on visually busy photography.

## Color palette

| Token | Hex | Role |
|---|---|---|
| Charcoal | `#252725` | Primary text, dark surfaces, outlines |
| Sage | `#89977D` | Primary brand accent, selection states |
| Amber | `#D4A45E` | Highlights, AI suggestions, emphasis |
| Sand | `#D9CDBB` | Secondary surfaces and dividers |
| Ivory | `#F5F1E8` | Main light background |
| Deep Sage | `#69785E` | Secondary green, hover/depth |
| Soft Sage | `#B9B99A` | Subtle fills and supporting graphics |

## Typography
- **Headings / brand display:** Montserrat, 500–700.
- **UI and body:** Inter, 400–600.
- Use sentence case for interface labels.
- Prefer clear hierarchy and generous spacing over decorative typography.
- Suggested fallback stacks: `Montserrat, Arial, sans-serif` and `Inter, system-ui, sans-serif`.

## Voice and messaging
Personality: reassuring, precise, warm, capable, respectful of privacy.

Preferred language:
- “Processed on your device”
- “Your library stays yours”
- “Find, organize, and enhance”
- “Private by design”

Avoid unsupported absolutes such as “100% secure” or claims that imply zero risk.

## UI theme guidance

### Light theme
- App background: Ivory `#F5F1E8`
- Primary surface: `#FFFFFF`
- Secondary surface: Sand `#D9CDBB` at low opacity
- Primary text: Charcoal `#252725`
- Accent: Sage `#89977D`
- Highlight: Amber `#D4A45E`

### Dark theme
- App background: `#20231F`
- Primary surface: `#2B2F29`
- Elevated surface: `#343930`
- Primary text: Ivory `#F5F1E8`
- Accent: Sage `#89977D`
- Highlight: Amber `#D4A45E`

Use amber sparingly for attention and AI-related highlights. Sage should carry most selected, active, and branded states. Maintain accessible contrast for text and controls.

## Feature icon language
Use simple 1.75–2 px line icons with rounded caps and joins:
- Face recognition: face silhouette with focus corners
- Smart tagging: outlined tag
- Image enhancement: wand/sparkles
- Duplicate detection: overlapping photo frames
- Local processing/privacy: shield or device with lock

## Product principles expressed visually
1. Local-first: communicate that processing happens on the user's hardware.
2. Privacy: avoid cloud imagery as the default metaphor.
3. Discovery: make search, people, places, and tags feel effortless.
4. Preservation: use warm, calm surfaces that let photographs remain the visual focus.

## Deliverables
- `logos/`: full lockup (light, dark, monochrome) and short "SPO" lockup (light, dark)
- `icons/`: light, dark and small application icon SVGs
- `tokens/`: CSS design tokens
