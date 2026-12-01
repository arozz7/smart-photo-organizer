# Queues page: status panels, graphs and light motion (0.8.40)

Plan: `docs/plans/face-check-unscanned-queues-plan.md`, part D.

## Cheaper
- The scan statistics are read only while the Queues page is open, every 5 seconds, and not while the window is hidden. Before, they were read after every scanned photo, and twice with the page open.
- The newest scan records are found by id instead of sorting the whole record by time. The plan's new index was dropped: this needs none, and a migration would have meant another library backup.
- The Queues page no longer delays each photo by a second while it is open (Library and a person's page still do). To check in the app: the page stays responsive during a scan.

## Shows more
- Progress bar with photos processed and left, and a time estimate from the typical time between recent scans (breaks over 2 minutes left out, batch cooldowns added).
- Speed line (last 50), time split of the last photo, ring of scanned, waiting, failed and file-not-found photos.
- System Status: engine mode, face detection device (warns when on the processor with a graphics card available), vision model state, when photos are described, photo enhancement, AI runtime, graphics memory, app version.
- Labels: "Scanned in the last hour", "Best this session", "Scans, all time". Figures are shown before the first scan of a session.

## Engine (needs the engine rebuilt)
`get_system_status` also reports enhancement (the result of its last load attempt), graphics memory (only once the card is in use), whether the AI runtime folder exists, and the vision model's device only when it is loaded. Nothing is loaded to answer.

## Motion
Progress bar scales; digits of the pending and waiting counts roll (`@number-flow/react` 0.6.2, MIT); a pulse while running. Nothing moves while idle, with reduced motion or while the window is hidden. Graphs are hand-drawn SVG. Colours of the time split and ring checked for contrast and colour blindness on the panel colour.

## Files
- Moved the panels out of `views/Queues.tsx` -> `components/queues/`: `QueueStatusBar`, `GpuProtectionSettings`, `NextUpList`, `UsageTips`, `PerformanceCard`, `ActivityCard`, `SystemStatusCard` (move only, then changed)
- Moved `SystemStatus` from `context/AIContext.tsx` -> `types/systemStatus.ts`
- New: `QueueProgress`, `SpeedLine`, `TimeSplitBar`, `LibraryRing`, `AnimatedNumber`, `StatusRow`, `EngineStatus`, `SearchIndexStatus`, `SoftwareStatus`, `context/QueueRunContext.tsx`, `hooks/useScanStatistics.ts`, `hooks/useDescriptionMode.ts`, `hooks/usePageVisible.ts`, `utils/queueEstimate.ts`, `utils/fileNameOf.ts`
- Removed (replaced by `QueueRunProvider`): `components/UnscannedRefill.tsx`
- Removed dead code in `AIContext.tsx`: the statistics it kept for this page, a second load of the saved queue, an empty effect, a repeated progress update. 901 -> 820 lines.

## Tests added
The page before the split, scan timing in the context, the statistics reading and its query, run counting, time estimate, graphs, progress, system status, library counts, and the engine's new status fields.

## Assumptions and risks
- Looked at with made-up data in a headless browser, not in the app.
- The time estimate is rough while the queue is mixed (folder rescans plus unscanned photos).
- The project has no `DESIGN.md`; the page keeps the app's current colour classes.
