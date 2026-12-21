# Fix: a selected face tile hid its photo

Reported by the owner from a 0.8.53 screenshot (Doubtful faces: a selected face showed only a dark tile with a tick).

- **Cause:** slice 5 turned the old translucent selection layer (`bg-violet-500/20`) into the opaque token `bg-accent-subtle`, which covers the picture. Five places had it: Doubtful faces, the Review Needed group tiles (`ClusterRow`), the Ungroupable and Discoveries tiles in `People`, and the photo picker.
- **Fix:** those layers are `bg-accent/30` again (translucent accent), so the face stays visible under the tick.
- **Guard:** `uiRulesGuard.test.ts` fails if a layer drawn with `absolute inset-0` uses an opaque `accent`, `accent-subtle` or `surface` fill.
- **Look:** needs the owner's look in 0.8.54.
