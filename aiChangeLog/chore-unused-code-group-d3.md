# Unused code sweep, group D3: context and component properties nothing reads

Removed:
- AI context: `isModelReady`, `clusterFaces` (the `ai:clusterFaces` channel stays; the ignored-faces hook calls it directly).
- People context: `faces`, `ignoreFaces`, `matchFace`, `getUnassignedCount`.
  With `matchFace` gone, nothing called the `ai:matchFace` channel, `FaceService.matchFace` or `FaceMatcher.matchFace`: all removed,
  together with their tests (`FaceService_FaissUnits.test.ts` and the matchFace block of `FaceService.test.ts`).
  The batch matcher (`matchBatch`) keeps its own centroid and index passes and tests.
- Scan context `loadFolders` (the metadata hook still loads folders), toast context `removeToast` and `ToastProps.id`.
- Props nobody read: `GroupNamingModalProps.people`, `ClusterToolbarProps.totalCount`, `PhotoMetadataProps.isScanning` / `setIsScanning`.

Behaviour: none changed.
Kept on purpose: `EventLoopLagMonitor.stop`, `ProfileMatchService.whenReady`.
