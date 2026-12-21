# UI slice 5c: Queues, Settings and tool dialogs on the colour tokens

Third group of slice 5 (rules in `ui-slice-5a-library.md`).

- **Files:** `views/Queues`, `views/Settings`, everything in `components/queues/` and `components/settings/`, `SettingsModal`, `ClusteringSettingsModal`, `FaceDebugModal`, `BlurryFacesModal`, `BlurryPhotosPanel`, `TargetedScanModal`, `ScanWarningsModal`, `ScanErrorsModal`, `ModelDownloader`, `FaceDataHealthCard`, `RematchCard`, `FaceCheckCard`, `SendToSettingsCard`, `UnscannedPhotosCard`, `RunModeControls`, `BackgroundAiCard`, `PoseFilterToggle`, `LoadingScreen`, `modals/RenameModal`.
- **Change:** palette classes replaced by tokens. Switch and slider thumbs use `text-primary` (light on Graphite, dark on Sand). Progress tracks and inset panels use `surface-3` and `surface-0`. The button in `UnscannedPhotosCard` now sets its text colour per state. The image viewer inside `BlurryFacesModal` keeps white on black, as it sits on a photo.
- **Palette guard:** baseline lowered; none of these files has a palette class left.
- **Look:** not yet seen in the running app. Tests: 599 frontend pass.
