# UI slice 5b: People pages on the colour tokens

Second group of slice 5 (see `ui-slice-5a-library.md` for the rules used).

- **Files:** `People`, `PersonDetail`, `EdgeCaseFilters`, `OutlierReviewModal`, `ProfileSuggestions`, `AllFacesModal`, `ClusterRow`, `ClusterList`, `ClusterToolbar`, `NonFaceSuggestions`, `PictureSuggestions`, `DoubtfulFaces`, `PersonNameInput`, `GroupNamingModal`, `PersonFaceItem`, `PersonCard`, `MemoizedFaceItem`, `FaceThumbnail`, `ParkedFacesCard`, `EraCard`, `EditPersonNameModal`.
- **Change:** palette classes and coloured shadows replaced by tokens; dialog backdrops and loading covers use `scrim`; text on a solid accent or status fill uses `accent-contrast` or `surface-0`. Badges and buttons drawn over face crops keep white on black, as they sit on a photo. Checkbox colours use `accent-warning` and `accent-danger`.
- **Palette guard:** baseline lowered again; none of these files has a palette class left.
- **Not in this group:** `FaceDebugModal`, `BlurryFacesModal`, `ClusteringSettingsModal`, `FaceDataHealthCard`, `RematchCard`, `FaceCheckCard` (tools and settings: the Queues and Settings group), `FaceOverlay` (over photos).
- **Look:** not yet seen in the running app; needs the owner's look. Tests: 599 frontend pass; the palette guard passes.
