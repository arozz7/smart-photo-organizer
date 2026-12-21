# Fix: red (and other status) text on strong fills of the same colour

Reported by the owner from a 0.8.53 screenshot (Settings): "Clear All", "Factory Reset" and "Clear Tags" were hard to read.

- **Cause:** the colour conversion of slice 5 turned pairs such as a dark red fill with light red text into `bg-danger/40..80` with `text-danger`: the same colour on itself. 21 places had it (danger, warning, success and info), for example Clear All, Factory Reset, the duplicate badges, notices in Create and Compose.
- **Fix:** a status-coloured text now sits on a 10 percent tint of its colour (15 percent on hover), the pairs the contrast test covers. The four solid red buttons for destructive actions (Clear Tags, the Factory Reset confirmation, the scan errors button, an Enhance Lab button) follow the shared button rule instead: tinted text with a border, never a red block.
- **Tests:** `themeContrast.test.ts` now checks all four status colours on their 10 and 15 percent tints over surface-0 and surface-1 in both themes (not surface-2: on Sand its beige leaves no room for a visible tint that stays readable, so raised cards use a border and text only). `uiRulesGuard.test.ts` fails if a status text sits on a strong fill of the same colour again.
- **Look:** needs the owner's look in 0.8.54, in both themes.
