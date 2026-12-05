# UI retrofit, slice 3: the window

New: `electron/windows/windowPlacement.ts` (`planWindow`, a pure function; `windowPlacement.test.ts`, 10 tests written first) decides the main window's
size, position and maximised state from what was saved and the screens that are there now.

Behaviour changes:
- **Minimum window 1100 x 700** (the deviation recorded in `DESIGN.md`). It is never larger than the screen's work area: on a screen smaller than that
  (for example 640 px of usable height) the minimum becomes what the screen can show.
- **Never opens larger than the screen.** A saved size above the work area is cut down to it.
- **Off-screen check.** The old check never rejected anything (`getDisplayMatching` always returns a display). Now the saved position counts only when at
  least 100 x 50 px of the window is on a screen's work area (the taskbar is not part of it); a window saved on a screen that is gone, or hanging mostly
  off one, is centred on the main screen. A window that hangs a little over an edge is moved back in.
- **Maximised state is remembered.** The normal size and position are saved (`getNormalBounds`) with `maximized`, also on maximise and unmaximise.
- New settings have no saved position (the system places the window); the old default of position 0,0 is gone. `WindowBounds` got optional `x`, `y`, `maximized`.

Not checked: real windows, display scaling at 125 and 150 percent, a screen unplugged while running. The owner's look in the running app closes this slice.
