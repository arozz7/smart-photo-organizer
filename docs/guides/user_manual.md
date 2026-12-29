# Smart Photo Organizer - User Manual

Welcome to the **Smart Photo Organizer**! This guide will help you navigate the various features and tools available to help you organize, enhance, and rediscover your photo library—all locally and privately on your machine.

---

## 🚀 1. Getting Started: First Launch

When you first open the application, you'll need to tell it where to store its data and where your photos are.

0.  **Choose a look (optional):** In **Settings > Appearance** pick **Graphite** (dark), **Sand** (light) or **Follow the system**. It applies at once and is remembered.
1.  **Select Library Path:** Go to the **Settings** tab. Here you can choose a directory where the application will store its database, preview images, and AI indices. 
    > [!TIP]
    > Choose a drive with plenty of space if you have a large photo library, as preview images can take up significant storage over time.
2.  **Add Photo Folders:** Click **"Select Photo Folder"** to choose the root directory where your photos are stored.
3.  **Initial Scan:** Click **"Scan Library"** in the sidebar. 
    - **Scan (Default):** Runs an incremental scan, skipping files already in the database.
    - **Force Rescan (Dropdown):** Click the arrow next to the button to **Force Rescan**. This checks every file, regenerates previews if missing, and queues everything for AI analysis.
        - **Scanning Indicator:** The button will show a spinner ("Scanning...") while the analysis is active. This process runs in the background.
    - **RAW Support:** The app natively supports Professional RAW formats (NEF, CR2, ARW). If a RAW decoder fails (e.g., "Unsupported file format"), the system automatically falls back to using the embedded preview image, ensuring your photo is always visible and analyzable.


---

## 🏠 2. Home Dashboard

Your personal command center for your photo library.

- **On This Day:** Relive memories from this exact date in previous years. Uses the actual photo capture date (from EXIF metadata), not the import date.
- **Library Stats:** Visualize your collection growth and composition.
- **People Spotlight:** Quick access to your top-identified people.
- **Recent Activity:** See the latest photos scanned or imported.
- **Fun Facts:** Discover interesting insights about your library (peak year, busiest day, most-used camera, and more).
- **Photo Timeline:** Interactive bar chart showing photo counts by year. Click a year to drill down into monthly counts, then click a month to jump directly to the **Search** view filtered to that time period.
- **Library Health:** A visual health gauge showing your library's processing completeness, with an error breakdown by scan stage and a CSV export option for diagnostics.
- **Photo Collage:** Auto-generated collage from your "On This Day" memories (or best library photos as fallback). Choose from three layout modes — **Grid** (2x2 or 3x3), **Feature** (one hero + supporting photos), or **Mosaic** (variable-height masonry). Click **Regenerate** to shuffle photos, or **Export PNG** to save the collage to disk.
- **Location Heatmap:** A world map showing where your photos were taken. GPS coordinates from your photos' EXIF metadata are clustered and displayed as color-coded dots (blue = few photos, orange = many). Hover over a dot to see the count and approximate coordinates. Photos without GPS data are simply ignored. Enable via the **Power** preset or the Customize modal.
- **Scan Entertainment:** Watch live updates and memory flashbacks while you scan.

### Widget Layout
- **Drag-and-Drop Reorder:** Hover over any widget to reveal a **grip icon** (top-right). Drag and drop widgets to rearrange your dashboard layout. Your custom order is automatically saved.
- **Snap-to-Grid Resize:** Stat-type widgets (Library Stats, Fun Facts, Library Health, etc.) show a **resize handle** (bottom-right corner) on hover. Drag to resize — widgets snap to column widths of 4, 8, or 12 columns. Some widgets like Scan Entertainment and On This Day always span full width.

**Customization:** Click the **Gear Icon** in the dashboard header to toggle individual widgets on/off, or choose from layout presets (**Minimal**, **Balanced**, **Power User**).

> [!NOTE]
> **Date Accuracy:** All date-based dashboard features (On This Day, Fun Facts, Timeline) use the `date_taken` field, which is sourced from EXIF metadata (`DateTimeOriginal`, `CreateDate`, or `MediaCreateDate`). If no EXIF date is available, the file's filesystem creation date is used as a fallback. This ensures your memories and statistics reflect when photos were actually taken, not when they were imported into the library.

---

## 🖼️ 3. Library View: Interacting with Your Photos

The **Library** allows you to browse and manage your entire photo collection. 

-   **Grid Navigation:** Scroll through your entire library smoothly. Use the **Date Filter** in the sidebar to jump to specific years or months.
-   **Active Filter Chips:** When filters are applied (folder, person, date, tag), they appear as removable pills in the Library header. Click the **×** on any chip to remove that individual filter without clearing the rest.
-   **Folder Disambiguation:** Folder filter pills show the last two path segments (e.g., `2024 / Birthday`) rather than just the leaf name, so duplicate folder names are distinguishable.
-   **Photo Details:** Click any photo to open the full-screen detail view, showing a large preview, EXIF metadata (camera, lens, ISO), people detected, and AI-generated tags.
    -   **Navigation:** Use the **← / →** arrow buttons on the sides of the photo, or press `←` / `→` arrow keys to move between photos.
    -   **Closing:** Click the **✕ Close** button in the top-left corner, or press `ESC`.
-   **Scan Errors:** If photos fail to scan (corrupt files, unsupported formats, etc.), a red error badge appears in the Library header. Click it to open the **Scan Errors Modal**:
    -   **Export CSV:** Download all errors as a CSV file (`scan-errors-YYYY-MM-DD.csv`) with columns for File Path, Error Type, Error Message, Scan Type, and Timestamp. Useful for diagnosing issues or sharing with support.
    -   **Retry All:** Re-queue all failed photos for AI processing. The app will attempt to scan them again with the current settings.
    -   **Clear List:** Remove all errors from the database. Use this after you've fixed the underlying issues (e.g., moved corrupt files, updated codecs).
-   **Context Menu:** Right-click a photo to:
    -   **Enhance:** Open the photo in the AI Enhance Lab.
    -   **Delete:** Remove the photo from the database (does not delete the original file).
    -   **Re-scan:** Force the AI to re-analyze the photo.
    -   **Force Face Scan:** In the Photo Detail view, if no faces are found, click the "Force Face Scan" button (or the magnifying glass icon) to run a high-sensitivity MACRO scan. This is useful for finding small faces or faces in difficult lighting. The button will disable and spin until the scan is complete.

---

## 👤 4. People Management: Organizing Faces

The AI automatically detects faces during the scan. Your job is to give them names!

1.  **Unnamed Faces:** Go to the **People** tab. You'll see groups of similar looking faces that haven't been named yet.
2.  **Naming:** Click a group, type a name (e.g., "Mom"), and hit Enter. The AI will now know what "Mom" looks like and will attempt to auto-assign her to other photos.
3.  **Merging:** If you accidentally created two entries for the same person (e.g., "John" and "John Doe"), simply rename one to match the other. The app will ask if you want to **merge** them.
    - **Performance:** Optimized to handle selecting thousands of faces without slowing down.
    - **RAW Support:** View original "Context" photos even for RAW files (ARW, CR2, etc.).
    - **Confidence Tiers & Visual Indicators:**
        - **Green Ring:** High confidence match (75%+ similarity). The AI has automatically assigned this face.
        - **Amber Ring:** Suggestions requiring review (60-75% similarity). Click "Accept" to confirm.
        - **'?' Badge:** Weak matches or side-profile detections that require manual verification.
        - **No Ring:** Unknown faces with no close matches in your library.
5.  **Refining Groups:**
    - **Ungroup:** If a suggested group contains mixed faces, click the **"Ungroup"** button on the row to break it apart and return the faces to the "Unmatched" pool for individual sorting.
    - **Group by AI Suggestion:** Switch to this mode to have the AI automatically group faces by who it thinks they are.
        - **Smart Grouping:** The AI preserves coherent clusters (e.g., 50 faces from the same event) and tags the entire group with a suggestion (e.g., "Suggested: Mom").
        - **Bulk Action:** Clicking "Accept" on a group assigns **all** faces in that cluster at once. A group holds at most 30 faces, so every face can be looked at first.
        - **When a group gets a name:** only when at least half of the faces checked (and at least three) point to the same person. The row shows how many ("12 of 20 faces checked match"). One lucky face no longer names a group; a group without agreement has no Accept button, so name its faces yourself or use Ungroup.
## ⚡ 4.1 High-Density Review UX (Power Users)
When managing libraries with 10,000+ unnamed faces, use these tools to speed up your workflow:

#### ⌨️ Keyboard Navigation
*   `Arrow Keys` / `J` / `K`: Move focus between groups.
*   `A`: **Accept Suggestion** (names the group and moves to next).
*   `N`: **Open Naming Modal** (manual naming).
*   `X`: **Ignore Group** (hides from view).
*   `/`: Quick-start keyboard focus.

#### 🔍 Filtering & Searching
*   **Progressive Loading:** Scroll down to the bottom of the list and click **"Show More"** to load the next 100 groups. This keeps the interface fast while managing massive datasets.
*   **Cluster Size Filters:** Toggle buttons in the toolbar to focus on **Large (10+)**, **Medium (5-9)**, or **Small (2-4)** groups.
*   **Single faces:** Faces without a group are in **People > Edge Cases > Review > Single faces** (see below).
*   **View Original Photo:** Hover over any face thumbnail — including ungrouped single faces — to reveal an eye icon button. Click it to open the full photo in the Photo Detail view.

> [!IMPORTANT]
> **Single faces (People > Edge Cases > Review > Single faces)**
> One list of the faces that have no group: faces far from everyone you named, and faces the **background check** marks as *likely background* (they appear in few photos and look unlike every person you named). The likely-background faces come first, with a label. Click faces to select them, then **Name** or **Ignore**. The button **Ignore all likely background faces (N)** shows how many there are, a few of them, and asks before it ignores them all. Nothing is deleted: **Set aside > Ignored** lists them and **Restore** brings them back. The check takes a while, so it starts when you open this view and the button appears when it is done.
>
> **Automatic ignoring (Settings > Person Identification).** *Ignore likely background faces automatically* is **off** unless you turn it on. When on, it does what the button does once after each scan (and once when you turn it on), only while the app is otherwise idle, in small batches, and it stops when a scan starts. It never touches a face that has a person. These faces show in Set aside > Ignored as ignored by the background check, so you can look at them or restore them any time.

### 🧠 4.2 Automated Suggestions & Discoveries
The app works in the background to organize your photos even when you aren't naming them.
- **Suggestion Buckets:** Groups of faces that match people you've already named. Click "Confirm" to accept them all at once.
- **Discovery Buckets:** New groups of unknown people found by the AI. You can name these groups to create a new Person.
- **Cleaning Groups:** If a group has mixed faces, you can select individual faces to name them correctly, or click "Ungroup" to dissolve the bucket.

6.  **Ignored Faces:** Managing ignored faces is easy. Open the Ignored Faces modal to review hidden faces. 
    - **Group Similar**: Automatically cluster the "ignored" pile to quickly find accidental ignores.
    - **Sensitivity Slider**: Use the slider to increase matching sensitivity if you don't see suggestions for blurry or lower-quality photos.
    - **AI Readiness**: Look for small **green dots** on the thumbnails; these indicate that the face has high-quality AI fingerprint data ready for matching.
    - **Restore as [Name]**: One-click action to restore and correctly name faces simultaneously.
7.  **Quality Control:**
    - **Review All Faces:** Click **"Review All"** on a Person's detail page to see every assigned face in a scrollable grid. You can bulk-select faces to Confirm, Move, or Ignore them.
    - **Misassigned Faces:** Click **"More Actions > Find Misassigned"** to scan for outliers (faces that look different from the person's typical model).
    - **Audit Confirmed Faces:** Select **"Find Misassigned (Audit Confirmed)"** from the dropdown to re-evaluate previously confirmed faces. This helps catch incorrect assignments that might have slipped through as the person's model evolved.

8.  **Face Index Maintenance:**
    - **Stale Index Alert:** If you see an amber "Face Index Needs Update" banner on the "Identified People" tab, it means faces have been removed or reassigned, and the search index is out of date.
    - **Rebuild Index:** Click the **"Rebuild Index"** button on the banner to refresh the AI search index. This is quick (usually < 10 seconds) and ensures accurate duplicate detection.

### 🔧 4.2.1 Clustering Settings (Regroup)

The **Regroup** button in the Discoveries toolbar opens the Clustering Settings modal, which lets you control how the AI groups unnamed faces together.

#### Similarity Threshold
Controls how similar two faces must be to be placed in the same group.

| Value | Effect |
|-------|--------|
| **Low (0.40–0.55)** | More groups, looser matching — catches similar faces even across lighting/pose variation |
| **Medium (0.60–0.70)** | Balanced default — good for most libraries |
| **High (0.75–0.95)** | Fewer, stricter groups — only the most visually identical faces cluster together |

> Internally, this maps to DBSCAN's epsilon (neighborhood radius). A threshold of `0.68` means faces must have ≥ 68% similarity to be considered neighbors.

#### Cluster Purity
Controls how internally consistent a group must be to survive. This catches "chain-linked" clusters where face A looks like face B, face B looks like face C, but A and C are actually different people.

| Value | Effect |
|-------|--------|
| **Low (0.40–0.55)** | Strict purity — breaks up groups with any outlier members. More singles. |
| **Medium (0.60–0.80)** | Balanced default (0.75) — eliminates obvious mixed groups |
| **High (0.85–1.00)** | Loose — allows more spread within a group. Use if same-person groups are being over-split. |

> If you see groups that contain faces of clearly different people, lower the Cluster Purity value and run Regroup again.

#### Pose buttons (Review)
The **All Poses / Frontal (up to 30°) / Profile (over 45°)** buttons above the groups narrow every group, and the Single Faces list, to faces of that head turn. A group then reads "N of M faces", and a group with no face of that turn is hidden. Select, Accept, Name and Ignore (and the A, N and X keys) act only on the faces you see. Under **Profile** the suggested name still comes from the whole group (its forward-facing faces), so Accept gives that name to the turned faces shown; Undo works as always. Faces between 30° and 45° show only under All Poses.

#### Remove: not a face (Review and Check)
**Ignore** hides a face but keeps its data. **Remove: not a face** (the bin icon on a group, **Remove Selected** above the groups, **Remove** in the selection bar) deletes the data of the faces for good; only the place of the box in the photo is kept, so a later scan does not find the same hand, flower or pattern again. The same button is in **People > Edge Cases > Check > Unsure detections**, **Pictures?** (faces in Review) and **Doubtful faces**. It asks first and says how many faces it will remove. **It cannot be undone**, so use Ignore for faces you might want back. A face that belongs to a person is never removed from Review or Check > Unsure detections; in Doubtful faces it is first taken out of its person and then removed.

**Clean up ignored faces (Settings > Database Management).** Removes the data of faces you or the background check already ignored, so they stop taking space and showing up in searches. Tick *Ignored by you* and/or *Ignored by the background check* (the counts are shown), press **Remove ignored faces** and confirm. The app first makes a copy of your library in the `backups` folder (it needs free disk space about the size of the library; without it nothing is removed), then removes in batches and shows how many are done. **Stop** ends it after the batch in progress, and what was removed stays removed. Do not start it while the re-check of ignored faces is running; it will tell you. The faces of a person are never removed. You can run it again later.

**Edge Cases has three tabs.** **Review** (faces that still need a name, with a switch between **Groups**, **Single faces** and **Turned faces**), **Check** (faces that may not be faces) and **Set aside** (faces you ignored or removed). **Turned faces** are faces seen from the side, with the person whose turned faces they resemble; the *Find profile views* button on a person's page opens it for that person.

**Check (People > Edge Cases).** One tab for faces that may not be faces, with a switch between the reasons: **Unsure detections** (boxes the detector was unsure about), **Look like pictures** (a billboard, poster, framed photo or screen), **Doubtful, already named** (faces assigned to a person where the vision model finds no clear face) and **Whole groups** (see below). Each reason has its own list and buttons: **Keep** (it is a face), **Ignore** and **Remove: not a face** (it always asks first). The counts are shown on each choice and added up on the tab. Check also tells you how many faces Review leaves out while they are listed there.

**Whole groups (Check > Whole groups).** Review groups where most faces look like non-faces, so you can deal with a whole group at once instead of one by one. A face looks like a non-face when the detector was unsure of it (below the cut-off of Unsure detections) or the vision check found no clear face; faces turned 45° or more never count, because real side views often look like that. A choice above the list sets how much of a group must look like that (50%, 65%, 80% or 100%; 80% is the start). Every face of a group is shown, so check them first. Select groups or faces, then press **Ignore** (hides them; undo it in Set aside > Ignored) or **Remove: not a face** (deletes their data for good; it asks first and says how many faces). The icons on a group do the same for that group. If the list says to open Review first, open Review > Groups so the groups are made, then come back. The count for this reason appears after you open it.

**Set aside (People > Edge Cases).** One tab for the faces you threw out, with a switch between **Ignored** (faces you or the background check ignored; a choice above the list shows all of them, only the ones you ignored, or only the ones the background check rejected, each with its count; select and press **Restore Selected** to put them back in Review, or **Group Similar** to see them in groups) and **Removed** (below). The tab shows a dash for its count until you have opened it once.

**Removed (Set aside > Removed).** Shows the faces removed as "not a face", cut from their photos again, with a count and a choice by who ignored them before (you or the background check). It is read only and the faces take part in no matching or searching. To bring faces back, select them and press **Restore**: the app deletes the removed record and scans its photo again; the face is found again with a new description and returns to Review (this takes a moment per photo, and runs in the background). The old description cannot come back.

#### Advanced Options

| Option | Description |
|--------|-------------|
| **Exclude Background Noise** | Before clustering, filters out faces that appear very infrequently and don't match any named person. Reduces crowd-extra/stranger faces from polluting groups. |
| **Group by AI Suggestion** | After clustering, merges groups that the AI believes belong to the same already-named person. Useful for quickly assigning many faces at once. |

#### Troubleshooting: Rebuild Face Search Index
If the "Group by AI Suggestion" mode returns no suggestions, use **Rebuild Face Search Index** in the Troubleshooting section of this modal. This refreshes the FAISS vector index used for person matching.

---

## ⏳ 4.3 Era Generation (Advanced)
Some people change significantly over time (e.g., from child to adult). A single facial model might struggle to match both "Baby Nick" and "Adult Nick" accurately.

1.  **Generate Eras:** On a Person's detail page, click the **"Generate Eras"** button (Clock icon).
2.  **Visual Clustering:** The AI will analyze all confirmed faces and group them into "Eras" based on visual similarity.
3.  **Result:** You will see a list of eras (e.g., "Era 1: 2010-2015", "Era 2: 2020-2024").
4.  **Benefits:** Future scans will match against **all** era centroids, significantly improving recognition for people with large age gaps in your library.
5.  **Configuration:** You can fine-tune how eras are created in **Settings > Era Generation** (Min Faces, Merge Threshold).

> [!NOTE]
> **Prerequisite:** Era Generation requires advanced face data (Pose & V2 Embeddings). If this feature is disabled or inaccurate, please go to **Settings > Database Management** and run the **Face Data Upgrade**.

### 🤖 4.4 How Face Recognition Works

Understanding how the AI identifies faces can help you interpret confidence indicators and improve your workflow.

#### The Technology
The app uses **InsightFace**, a state-of-the-art face analysis library:
- **RetinaFace** (Detection): Finds faces in photos, even at angles or partially hidden
- **ArcFace** (Recognition): Creates a unique 512-dimensional "fingerprint" for each face
- **FAISS** (Matching): Rapidly searches through thousands of face fingerprints to find matches

#### Why Some Faces Are Harder to Match
Not all faces are equally easy to recognize:

| Face Type | Recognition Difficulty | What You'll See |
|-----------|----------------------|-----------------|
| **Frontal, well-lit** | Easy ✅ | High confidence (green ring) |
| **Side profile (45°+)** | Moderate ⚠️ | May appear as suggestion (amber) or unknown |
| **Top-down / back of head** | Very Hard ❌ | Likely unmatched; may need manual assignment |
| **Blurry / low resolution** | Hard | Lower confidence or flagged as "blurry" |
| **Occluded (sunglasses, mask)** | Hard | May not detect or low confidence match |

> [!TIP]
> For people with many side-profile photos, use **Generate Eras** to create multiple reference models. This helps the AI recognize them from different angles.

#### Contextual Clues
When the AI can't visually match a face (e.g., top-down view), you can use context:
- Photos taken within minutes of each other likely contain the same people
- Use **Session Grouping** to see faces from the same photo session together
- Manually assign hard cases based on your knowledge of the event

---

## 🔎 5. Search & Filtering

The **Search** view provides advanced tools for finding specific photos across your entire library.

### Getting Started
Click the **Search** tab in the navigation bar. You'll see a filter sidebar on the left and an empty grid area. Apply any filter to start seeing results.

### Filter Sidebar
The sidebar is organized into collapsible sections:

- **Search:** Free-text search across file names, tags, and descriptions.
- **Quality (Blur):** Filter by photo sharpness. Use the presets (**Sharp**, **Medium**, **Blurry**) or enter custom min/max blur scores.
- **Date:** Filter by **Year** and/or **Month** dropdowns, or specify a custom date range with **From** and **To** fields.
- **Camera:** Filter by camera model (populated from your library's EXIF data).
- **File Type:** Filter by image format (JPEG, PNG, RAW, etc.).
- **Faces:** Toggle filters for photos with/without faces, unnamed faces only, frontal faces only, minimum face quality, and confidence tier (High, Review, Unknown).
- **Folder / Tag / Person:** Filter by folder path, AI-generated tag, or identified person.
- **Advanced (Compound Filters):** Open the compound filter builder to create AND/OR/NOT logic across multiple conditions.

### Active Filter Chips
Applied filters appear as chips in the top bar. Click the **x** on any chip to remove that filter, or click **Clear all** to reset everything.

### Sorting
Use the dropdown in the top-right to sort results by **Newest**, **Oldest**, **Name A-Z**, or **Name Z-A**.

### Compound Filter Builder
Click **Open Compound Builder** in the Advanced section to build complex queries:
1. Add **groups** of conditions (e.g., "Person is Alice AND Year is 2024").
2. Toggle each group between **AND** / **OR** logic.
3. Use the **Exclude** toggle on individual conditions for NOT logic.
4. Combine multiple groups with a top-level AND/OR operator.

### Smart Albums
Save your current filter configuration as a **Smart Album** for quick reuse:
1. Apply your desired filters.
2. In the **Smart Albums** section of the sidebar, type a name and click **Save**.
3. To reload, select a saved album from the list.
4. Click the **delete** button next to an album to remove it.

> [!NOTE]
> **Blur scores** are computed during photo scanning. If you imported photos before v0.6.5, go to **Settings > Database Management** and rescan your library to populate blur data for the Quality filter.

---

## 🪄 6. AI Enhance Lab: Upgrading Your Memories


Found an old, blurry, or low-resolution photo? Use the **Enhance Lab**.

1.  **Open Lab:** Click the magic wand icon on any photo.
2.  **Choose a Task:**
    -   **Upscale (x4):** Increases resolution for crisp details.
    -   **Restore Faces:** Fixes grainy or "melted" faces in old photos.
3.  **Model Selection:** Use "General" for standard photos and "Anime" for illustrations or cartoons.
### 💻 Hardware Requirements & Performance
AI enhancement is a computationally intensive task. For the best experience:
- **NVIDIA GPU (Recommended):** A modern NVIDIA GPU with **at least 2GB of VRAM** will provide the fastest results (seconds vs minutes). **Note:** Requires downloading the **AI GPU Runtime** (see Section 7).
- **CPU Fallback:** The app will work on systems without a GPU or if the runtime is not downloaded. Processing will be slower but functional.
- **Memory (RAM):** We recommend at least **16GB of system RAM** for processing large RAW files.
- **Tagging (VLM):** Requires the **AI GPU Runtime** to be installed. Not available on CPU-only mode.

### 🧬 Model Selection & Downloading
To keep the initial app size small (~400MB), the large AI models and runtimes are managed via the **Manage Models** UI:
- **AI GPU Runtime:** To enable your NVIDIA card, you must download the GPU Runtime engine (approx 5GB) from the **Settings > Manage Models** menu.
- **On-Demand Models:** Weights for Real-ESRGAN or GFPGAN (and other enhancement models) are downloaded the first time you use them. You can also manually trigger downloads in the Enhance Lab if you encounter a "Model Not Found" error.
- **General (Real-ESRGAN x4 Plus):** The best all-rounder for photographs. It excels at removing noise and reconstructing natural textures.
- **Anime (Real-ESRGAN x4 Plus Anime):** Specifically tuned for illustrations, cartoons, and drawings. It preserves sharp edges and flat colors without adding realistic photographic noise.

4.  **Preview & Save:** Use the slider to compare the result with the original. If you like it, the enhanced version is automatically saved in the same folder as the original.

---

## 🎨 7. Create & Export: Building Sets

The **Create** view is for when you want to gather specific photos for a project or album.

1.  **Filter:** Use the sidebar to find photos. You can combine filters:
    -   *Example:* "Person: Alice" AND "Tag: Beach".
    -   **Tags (Type-ahead):** Start typing in the "Tags" input to see a sorted list of matches.
2.  **Add to Set:** Click photos in the results to add them to your **"Current Set"** in the right panel.
3.  **Export:** Once happy with your set, click **"Export Album"**. Choose a destination folder, and the app will copy all selected photos into that folder, organized and ready to share!

---

## 🔁 8. Duplicate Photos

The **Duplicates** view helps you find and safely remove redundant copies of your photos — whether they are byte-for-byte identical files or visually similar versions of the same shot.

### How Detection Works
The system uses two complementary methods:

| Method | What it finds | How |
|--------|--------------|-----|
| **Exact match** | 100% identical files | SHA-256 hash comparison |
| **Near match** | Resized, re-saved, or format-converted copies | Perceptual hash (pHash) — Hamming distance ≤ 10 bits out of 64 |

Hashes are computed **automatically in the background** during idle time:
- SHA-256 is computed when a photo is first scanned (fast, Node.js).
- pHash is computed during AI analysis (also fast, Python).
- For pre-existing photos scanned before this feature was available, the app will **backfill** hashes automatically in the background — no action required. A progress banner appears while hashing is still in progress.

### The Duplicates View

Open the **Duplicates** tab in the sidebar (Tools section). You'll see:

- **Stats pills:** Exact matches / Similar / Resolved counts at a glance.
- **Hashing banner:** Spinning indicator while your library is still being hashed. Duplicates appear after hashing completes.
- **3 tabs:** Pending · Resolved · Dismissed — each with a count badge.

### Reviewing a Duplicate Group

Each group shows a **horizontal filmstrip** of all N photos that were detected as duplicates.

- The **auto-selected best photo** starts with a ✓ badge (highest resolution, then earliest date). All others are initially marked for deletion.
- **Click any photo** to toggle it between "keep" (✓ badge, full opacity) and "trash" (trash icon, dimmed). You can keep **as many photos as you like** — only the unselected ones will be trashed.
- At least one photo must always remain selected; clicking the last kept photo is a no-op.
- Use the **"Move duplicates to trash" checkbox** (on by default) to send unselected photos to your system Trash when resolving. Uncheck it to keep all files and just mark the group resolved.

### Actions

| Button | What it does |
|--------|-------------|
| **Keep selected & trash others** | Marks the group as Resolved. Moves all unselected photos to system Trash (recoverable) if the checkbox is on. Keeping multiple photos is allowed — the button label updates to reflect the count (e.g., "Keep 2 selected & trash others"). |
| **Not duplicates** | Marks the group as Dismissed. No files are touched. |

> [!IMPORTANT]
> **Nothing is deleted automatically.** The system only takes action when you explicitly click the resolve button. Dismissed groups are preserved and can be reviewed in the Dismissed tab.

### Manual Check

Click **"Check now"** (top-right) to immediately queue a duplicate detection run, without waiting for the background service. Useful after a fresh scan.

### Tips

- **Exact duplicates** are safe to resolve — they are byte-for-byte the same file. You rarely need more than one copy.
- **Near duplicates** may be intentionally different (e.g., full-res original + web export, RAW + JPEG, two edits). Keep whichever versions you need.
- Files sent to Trash are **recoverable** from your system's Recycle Bin / Trash folder.
- Large libraries are processed in pages of 20 groups. Use "Load more" to see additional groups.

---

## 🛠️ 9. Advanced Settings & Maintenance

The **Settings** tab contains advanced controls to fine-tune the application's performance and manage your data.

### 📍 Library Storage
- **Current Location:** Displays where your `photos.db`, previews, and AI indices are stored.
- **Move Library:** Allows you to migrate your entire library data to a different drive or folder.

### ⚡ AI Performance Profile
Choose the balance between speed and accuracy for AI processing:
- **Balanced (Default):** Uses standard models suitable for most hardware. Offers fast scanning and tagging.
- **High Accuracy:** Uses larger, more advanced models (like `clip-vit-large`). This provides superior tagging and description quality but will be significantly slower and requires more VRAM (~2GB+).

### 🧹 Preview Cache
The app generates small preview images to keep the library fast.
- **Cache Statistics:** See how many preview files exist and how much space they occupy.
- **Cleanup Options:** You can clear previews older than 7 or 30 days, or "Clear All" to free up space. Previews will be automatically regenerated as you browse if missing.

### 💾 Database Management
Tools for maintaining the health and accuracy of your library:
- **Clear AI Tags:** Removes all AI-generated tags while preserving your manual ones. Useful if you want to re-scan with a different performance profile.
- **Cleanup Tags:** Normalizes all tags in the database (lowercase, single-word) and merges duplicates.
- **Deduplicate Faces:** Scans for and merges potential duplicate face entries in your database.
- **Face Data Upgrade:** Detects and processes missing pose estimation and high-res embedding data. This upgrade is **required** to enable "Age Eras" and significantly improves recognition of side profiles. Check the "Face Data Health" card to track progress.
- **Calculate Blur Scores:** Missing scores for old scans? Use this to calculate quality scores for existing faces, enabling the "Cleanup Blurry" feature.
- **Factory Reset:** ⚠️ **Extreme Caution.** Wipes the database and all settings to start fresh.

### ⚙️ AI Configuration & Model Management
Click **"Manage Models"** in Settings for a transparent overview of your AI engine:
- **AI GPU Runtime (REQUIRED FOR GPU):** The core Torch/CUDA engine. Download this to move from CPU to GPU processing.
- **Buffalo_L (InsightFace):** The model responsible for finding and identifying faces.
- **SmolVLM-Instruct:** The model that "reads" your photos and generates tags and descriptions.
- **SigLIP2 Search Model:** About 190 MB. Once downloaded, the app indexes your photos in the background for search by description ("Photo search index" on the Queues page). The search itself is not available yet.
- **Enhancement Models:** Models like `RealESRGAN` and `GFPGAN` for upscaling and restoration.

Other Fine-Tuning controls:
- **Face Detection Confidence:** Adjust how sure the AI must be to mark a face.
- **Face Blur Threshold:** Minimum quality score for faces.
- **Face Matching Thresholds:** (Settings → General → Face Matching Thresholds)
    - **Auto-Assign Threshold:** Controls which faces get automatically assigned during scanning. *Lower = stricter (fewer auto-assigns but more accurate). Higher = more auto-assigns but may include false matches.* Default: 0.70.
    - **Review Tier Cutoff:** Controls which faces are marked for review (amber ring). *Lower = fewer suggestions. Higher = more suggestions but includes weaker matches.* Default: 0.90.
- **Era Generation Settings:**
    - **Min Faces for Era:** Minimum number of confirmed faces required to form a distinct era. Default: 50.
    - **Merge Threshold:** Controls interpretation of "difference". Increase to force merging of similar-looking eras. Default: 0.75.
- **Tagging Creativity (Temperature):** 
    - **LOWER (0.1 - 0.3):** Factual, consistent descriptions. 
    - **HIGHER (0.7+):** Multi-sentence, descriptive, and "creative" tagging.

-   **Queue Management:** In the **Queues** tab, you can watch the AI working in real-time.
    -   **Manual Start:** The AI Queue starts in a **Paused** state to prevent slowing down your system on startup. Click **"Resume"** to begin processing pending tasks.
    -   **Pause button (status bar):** pauses only the scan queue (photos waiting for AI analysis). Background jobs are not paused by it; set them under Settings > Database Management.
    -   **Background work:** a card on the Queues tab lists each background job and its state (running, waiting for a scan, waiting until you are away, cannot run and why, off, or nothing to do).
    -   **Turned faces (People > Edge Cases > Review):** its search for a likely person starts when you open it, so it shows a dash instead of a number until then; a dash is not a zero.
    -   **Doubtful, already named (People > Edge Cases > Check):** the Head turn choice "Turned, assigned by grouping (review)" lists turned faces the grouping pass assigned earlier, for you to Keep, send back to suggestions, or mark Not a face.

---

## 🎨 10. Creative Tools: AI Segmentation Canvas

The **Creative Tools** panel lets you apply AI-powered creative edits to any photo using an interactive canvas backed by **SAM 3 (Segment Anything Model 3)**.

<!-- SCREENSHOT: Creative Tools full view — canvas with mask overlay, result panel, operations bar — save as docs/assets/CreativeTools_Overview.png -->
> 📷 _[Screenshot placeholder: Creative Tools overview]_

### Opening Creative Tools

Open the **Tools** section in the sidebar and select **Creative Tools**. Click **From Library** to pick a photo, or **Load File** to open any image from disk. On first use per session, the SAM 3 model loads (~5–10 seconds) during the "Loading image…" phase.

### 10.1 Prompt Modes

Switch between modes using the toolbar at the top. The active mode is highlighted in indigo.

#### □ Box Mode

- **Draw:** Click and drag on the canvas to draw a bounding box around your subject.
- **Move:** Click inside the box and drag to reposition.
- **Resize:** Drag any of the 8 corner/edge handles.
- **Delete:** Press the `Delete` key or click **Clear**.

#### · Points Mode

- **Foreground (+) Point:** Click anywhere inside the subject to tell the AI "include this area" (green dot).
- **Background (−) Point:** Shift+click to mark areas the AI should exclude (red dot).
- **Move a Point:** Click and drag any existing point.
- **Delete a Point:** Click directly on a point without dragging.

#### Combined Box + Points

Switch to **Points** mode while a box is active — both prompts are combined for higher-precision masks. The toolbar shows **"Box preserved — combined mode active"**.

#### Text Mode

Type a natural-language description (e.g., `"person"`, `"red umbrella"`) and press Enter or click **Segment**.

- **Confidence** slider — how strictly the AI interprets your text (higher = fewer, more precise results).
- **Mask Quality** slider — minimum mask edge quality threshold.
- Both sliders auto-re-segment after a short debounce.

#### ⊡ Exemplar Mode

Draw a reference box around one representative instance of an object. SAM 3 finds all similar instances in the photo.

- Add **Exclusion Boxes** (toggle **− Exclude** draw mode) to remove false matches.
- Click **Union All** when multiple instances are found to merge them into one mask.

<!-- SCREENSHOT: Exemplar mode with multiple instances highlighted — save as docs/assets/CreativeTools_Exemplar.png -->
> 📷 _[Screenshot placeholder: Exemplar mode — multiple objects detected]_

### 10.2 Operations

Click any operation to apply it to the current mask. The active operation button is **highlighted in indigo** — click it again to clear the result (toggle off).

#### Global modifiers

| Control | Effect |
|---------|--------|
| **Feather** (0–30 px) | Softens the mask edge — feathered edges blend more naturally with the background. |
| **Invert Selection** | Flips which side the operation applies to — e.g., "Blur BG" with Invert becomes "Blur Subject". |

#### Operation reference

| Operation | Effect |
|-----------|--------|
| **Remove BG** | Removes the background, leaving the subject on a transparent layer. |
| **Isolate** | Extracts the selected subject onto a transparent background. |
| **B&W BG** | Keeps the subject in full color; desaturates the background to grayscale. |
| **Blur BG** | Gaussian blur on the background — drag the radius slider (3–50 px). |
| **Pixelate BG** | Mosaic-style pixelation of the background — drag the pixel size slider (4–40 px). |
| **Spotlight** | Darkens the background; subject stays bright — drag the brightness slider (0–1). |
| **Fill BG** | Replaces the background with a solid color — click the color swatch to choose. |
| **Color Tint** | Overlays a semi-transparent color wash on the background — pick a color and set opacity. |
| **Sharpen** | Applies unsharp-mask sharpening to the selected region. |

<!-- SCREENSHOT: Operations bar with "B&W BG" active and result visible — save as docs/assets/CreativeTools_OperationsBar.png -->
> 📷 _[Screenshot placeholder: Operations bar with an active operation and result shown]_

### 10.3 Photo Adjustments

Click **Adjust** in the toolbar to open the compact adjustments sidebar. Sliders **auto-apply** after a short debounce — there is no separate Apply button.

| Slider | Range | What it does |
|--------|-------|-------------|
| **Temp** | −1 → +1 | Color temperature (cool/warm) — displayed in Kelvin |
| **Black** | 0 → 200 | Black point — crushes dark tones |
| **White** | 55 → 255 | White point — clips bright highlights |
| **Bright** | 0.0 → 2.0 | Overall brightness multiplier |
| **Contr** | 0.0 → 2.0 | Contrast multiplier |
| **Shdws** | −1 → +1 | Shadow lift or crush |
| **Hi-lts** | −1 → +1 | Highlight compression or lift |

**Scope** (shown when a mask is active):
- **Global** — applies the adjustment to the entire image.
- **Seg** — applies only to the masked region (e.g., adjust only the subject's skin tones).

**Resetting:** Click any slider label (e.g., "Temp") to reset that slider to its default. Click the **↺** icon in the panel header to reset all sliders.

<!-- SCREENSHOT: Adjustments sidebar open with warm temperature applied — save as docs/assets/CreativeTools_Adjustments.png -->
> 📷 _[Screenshot placeholder: Adjustments sidebar with modified sliders and result showing warm tones]_

### 10.4 Mask Editor

Once a mask is predicted, click **✏ Edit Mask** to enter the brush editor. Draw or erase pixels directly on the mask to fix edges the AI got wrong.

- **Paint** — adds white (foreground/include) pixels to the mask.
- **Erase** — removes pixels from the mask.
- **Brush Size** — drag the slider (2–80 px).
- **Undo** — `Ctrl+Z` (up to 20 steps).
- **Redo** — `Ctrl+Y` or `Ctrl+Shift+Z`.
- Click **Done Editing** to commit the mask. Any active operation is automatically re-applied.

<!-- SCREENSHOT: Mask editor with brush cursor visible on a hair-edge detail — save as docs/assets/CreativeTools_MaskEditor.png -->
> 📷 _[Screenshot placeholder: Mask editor — brush painting on a hair edge]_

### 10.5 Saving Results

| Button | Description |
|--------|-------------|
| **↓ Save to Library** | Saves the result alongside the original file and adds it to your library. |
| **▾ (dropdown)** | Opens secondary actions — see below. |
| **Copy to Clipboard** | Copies the result PNG to the system clipboard for pasting in other apps. |
| **Send to Compose ↗** | Pushes the result as a new layer into the Compositing Workspace. |

### 10.6 Tips

- For subjects with fine edges (hair, fur), combine a tight **Box** with a few foreground **Points** for the most accurate mask.
- Use the **Feather** slider (2–5 px) for natural-looking edge blends, especially on soft subjects.
- **Zoom** in using `+` / `−` / `Fit` buttons or pinch-zoom to inspect mask details. Pan with the **Space+drag** gesture.
- If the model warning banner appears, download the SAM 3 checkpoint via **Settings → Manage Models**.

---

## 🖼️ 11. Compositing Workspace

The **Compositing Workspace** lets you layer multiple photos and segments into a single composite image.

<!-- SCREENSHOT: Compositing workspace with two layers — save as docs/assets/Compositing_Overview.png -->
> 📷 _[Screenshot placeholder: Compositing workspace overview — layers panel, canvas, transform controls]_

Open **Tools → Compositing** from the sidebar, or use **Send to Compose ↗** from Creative Tools to import a segment directly.

### 11.1 Adding Layers

- Click the **+** button in the Layers tab to add a photo from your library as a new layer.
- **Send to Compose ↗** in Creative Tools adds a segment (with its transparency mask) directly as a layer.
- Each layer shows its name, visibility toggle, and delete button in the Layers panel.

### 11.2 Layer Management

- **Reorder:** Drag a layer row up or down to change its stacking order (top of list = topmost on canvas).
- **Bring to Front / Send to Back:** Use the arrow buttons on any layer row.
- **Remove:** Click the trash icon. This cannot be undone.
- **Rename:** Click a layer's name to edit it inline.

### 11.3 Per-Layer Transform

Select a layer, then switch to the **Transform** tab. A transform box appears on the canvas with handles you can drag.

| Handle / Control | Action |
|-----------------|--------|
| Drag inside the box | Move the layer |
| Corner / edge handles | Resize (proportional by default) |
| Rotation handle (above top edge) | Rotate freely |
| **↔ H** button | Flip horizontally |
| **↕ V** button | Flip vertically |
| X, Y, W, H, Angle fields | Type exact numeric values |

<!-- SCREENSHOT: Transform box visible on a layer — save as docs/assets/Compositing_Transform.png -->
> 📷 _[Screenshot placeholder: Per-layer transform box with handles on a composited image]_

### 11.4 Adjustments per Layer

Select a layer and open the **Adjustments** tab. The same 7 sliders as Creative Tools apply — changes are per-layer and non-destructive until you click **Apply**.

### 11.5 Canvas Size

Set the output canvas dimensions at the top of the workspace. Click **Set** to apply — the canvas resizes and all layers maintain their relative positions.

### 11.6 Saving the Composite

Click **Export** to flatten all visible layers and save the composite image to a location on your computer.

<!-- SCREENSHOT: Exported composite result — save as docs/assets/Compositing_Export.png -->
> 📷 _[Screenshot placeholder: Finished composite being exported]_
