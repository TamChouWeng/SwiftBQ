# Changelog

All notable changes to SwiftBQ will be documented in this file.

## [Beta 3.9.9]

### Critical Fix: Descriptions Reverting After Save
- **Qty then Description**: In BQ Builder Catalog, changing an item's quantity and then its description made Save write the old description back, in both BQ Builder and the Quotation View. A quantity change now records only quantity and price fields, so the new description is saved.
- **Many New Items at Once**: When several new items with edited descriptions were saved together, some kept their old description in the database (it showed correctly only until a refresh). Save now writes new items first, then the catalog edits, and waits for every write to finish.
- **Background Refresh Overwriting a Save**: The automatic refresh when returning to the tab could land after a Save and put old data back on screen. Re-entering an item then created a duplicate row, and a just-deleted project could reappear. A refresh answer is now ignored if anything was edited, saved or deleted while it was loading.
- **Failed Saves Are Shown**: If saving an item fails (for example on a dropped connection), an error message appears and the change stays unsaved so Save can be clicked again, instead of silently reverting on the next refresh.
- Catalog saves now write only the changed columns of each item instead of the whole row.

## [Beta 3.9.8]

### Version Data Link
- **Shareable Version Link**: A new link button in the Quotation View (next to Export) copies and opens `…/SwiftBQ/?v=<version id>` for the selected version. Each version has its own link.
- **Read-only, no login**: The link opens in any browser without logging in and shows that version's saved line items (with FOB, DDP, SP and RSP prices), subtotal, discount, SST and grand total as plain tables. It never writes anything. Cost columns are included, so share it inside the company only.
- **Saved data only**: The button is disabled while there are unsaved changes, the same as Export PDF. The link always shows the version's current saved data.
- **CSV download**: A Download CSV button on the link page exports the same data (UTF-8, opens correctly in Excel) for side-by-side version comparison.

## [Beta 3.9.7]

### Discount and SST per Version
- **Per-Version Discount and SST**: Each version now has its own Special Discount (RM amount) and SST % (0 / 6 / 8 / 10), stored on `project_versions`. Both are still edited on the Quotation page for the selected version; the calculation is unchanged (Subtotal − Discount, then SST on top).
- **Existing Quotations Unchanged**: Each project's previous discount and SST were copied into all of its versions, so every existing quotation shows the same totals as before. `projects.discount` / `projects.sst` are no longer written (kept for rollback).
- **Copy Version / Duplicate Project**: Copy Version copies the source version's saved discount and SST (and T&C, prices and quantities) from the server; Duplicate Project copies each version's own discount and SST. After copying, each version is edited on its own.
- **Save Before Copy**: Copy Version with unsaved changes now asks "Save changes first?" (OK saves, then copies; Cancel does nothing).
- **BQ Builder**: The read-only "Disc:" and GP / GP% follow the selected version. No other BQ Builder changes.

## [Beta 3.9.6]

### Default T&C Template in Settings
- **Template Editor**: Settings → Company Information now has a "Default Terms & Conditions (template)" box. Each account keeps its own template (`profiles.default_tnc`). This release adds the editor; the Beta 3.8.4 note claiming it already existed was incorrect.
- **New Projects Only**: The template is copied into a quotation when a new project is created. Existing quotations are never changed and stay editable on the Quotation page. Copy Version and Duplicate Project keep the source quotation's T&C.
- **"Payment Terms" Line in the PDF**: Some templates (and quotations copied from them) use a long run of spaces to push "Payment Terms" onto a new line. The PDF now prints any run of 10 or more spaces in the T&C as a line break, so "Payment Terms" starts on its own line. Stored templates and quotations are not changed.

## [Beta 3.9.5]

### List Usability
- **Larger Pages**: "Rows per page" in the Master List and the BQ Builder Catalog now also offers 500 and 1000.
- **Catalog Sorting**: The BQ Builder Catalog has the same Sort button as the Master List (up to 3 levels: Category, Item, REX SC (FOB); default Category A→Z). Both pages now share one `SortLevelsButton` component. The Review tab keeps its drag-and-drop order.
- **Separate Search Boxes**: In the BQ Builder, the project list search and the item search inside a project are now independent, so text typed in one no longer appears in the other. The item search also starts empty each time a different project is opened.

## [Beta 3.9.4]

### Per-Version Quotation Number
- **Distinct Number Per Version**: Each version now has its own quotation number (`project_versions.quote_no`). Create Project, Copy Version and Duplicate Project (one per copied version) each take the next number from a company-wide counter (DB function `next_quote_no()`), replacing the old `Q-<year>-<project count + 1001>` formula that produced repeated numbers.
- **New-Year Reset**: The first number of a new year (Malaysia time) is `Q-<year>-00001`; the digits grow by themselves past 99999. Numbers already in use are skipped.
- **Free-Text Edit in Quotation View**: A "Quotation No." box next to "Select SST to Apply" edits the selected version's number. Manual edits never move the counter. On Save the number is checked against every other version (case- and space-insensitive); a duplicate or blank number shows a popup and reverts to the previous value.
- **Legacy Data Untouched**: Existing versions keep showing their project's original number until edited. No existing rows were changed.
- **Validity Status**: The Add/Edit Client window shows "Validity days remaining: N" with a tick, or "Not valid" with a cross, from Date + Validity Period compared with today.
- **Safe PDF File Names**: Characters not allowed in file names are replaced with "-" in the exported PDF name.

## [Beta 3.9.3]

### Lazy Loading & DB Statement Timeout Prevention
- **Eliminated Statement Timeouts (57014)**: The initial project list query (`fetchProjects`) now deliberately omits `master_list_snapshot` payloads. Previously, fetching every price book snapshot across every project version in a single query exceeded Postgres execution limits for accounts with large project catalogs.
- **On-Demand Project Data Loading**: Added `loadProjectData(projectId)` to lazily fetch snapshots and BQ items only when a project is actively opened.
- **Snapshot Load State Tracking**: Added `snapshotLoaded` indicator to `ProjectVersion` to distinguish between an unpopulated snapshot and an empty snapshot.
- **Connection Resilience & UI Error Banner**: Added automatic retry for timeout errors (`57014`) and an on-screen retry banner in Quotation View (`projectsLoadError` / `retryFetchProjects`).
- **Safe Version/Project Duplication**: `duplicateProject` and `createVersion` now read snapshots and BQ items directly from the server if they are not yet cached in memory.

### Project-Wide Manual Refresh
- **Full Project Refresh**: The toolbar manual refresh button (`RefreshCw`) now pulls all versions and BQ items for the entire active project (`refreshCurrentProject`), ensuring version switches immediately display refreshed server data.

### Collision-Proof Version Duplication
- **Unique Version Naming**: `handleCopyVersion` dynamically checks all existing project version names and increments past any collisions, eliminating duplicate version names (e.g. creating two "Version 2" entries).

### Save-Gated Row Sequence Reordering
- **Buffered Drag-and-Drop**: Line item drag-and-drop reordering is now staged locally in `bqItemEdits` (Save-gated) instead of firing unqueued, direct database updates per row on drop.

## [Beta 3.9.2]

### Critical Fix: Quantity Loss From a Client-Side Duplicate-Row Race
- **Root cause found**: `syncMasterToBQ` (BQ Builder Catalog tab quantity entry) decided insert-vs-update for a row from a stale render closure. Typing a quantity fast enough into a not-yet-added item could fire two calls that both saw "not found" and both inserted a row for the same item — a client-side race entirely independent of Download, Review-tab layout, or multiple devices, matching what customers were experiencing at scale when quantifying many items in one session.
- **Made the decision race-proof**: the insert/update/delete decision now runs inside a `setBqItems` functional updater, so it always reads the freshest state no matter how fast input arrives — no more duplicate rows, no more quantities reverting after a refresh.
- **Snapshot sync no longer touches quantity**: `updateProjectSnapshot`'s per-item catalog sync write is now serialized per-row (`runExclusive`) and excludes `qty` from its payload, closing a second, independent path where a catalog/price update could silently revert an item's saved quantity.

### Save-Gated Quantity, Pricing & Optional Toggle
- Quantity, SC DDP/SP/RSP pricing, and the "isOptional" toggle no longer write to the database on every keystroke — they're staged locally (the same buffered pattern description edits already used) and flushed together when Save is clicked, replacing a large burst of per-keystroke network writes with one commit.
- Reducing an item's quantity to zero no longer deletes it instantly — it's marked for removal and only actually deleted on Save, consistent with everything else now being Save-gated.
- "Discard Changes" now re-pulls the last-saved state from the server, since quantity/pricing edits are applied optimistically to local state ahead of Save.
- Added a browser "unsaved changes" warning on tab close/refresh, since quantity edits no longer autosave instantly.

### BQ Builder Toolbar
- **Manual Refresh**: new button between Save and Columns that pulls just the currently open project version's latest data from the server on demand, disabled while there are unsaved changes so it can't silently discard them.
- **Review/Catalog Parity**: Search and Category filter now also work in the Review tab, and Save is available from both tabs (previously Catalog-only).

## [Beta 3.9.1]

### Critical Fix: Save Clobbered by Cross-Device Refetch & Race Hardening
- **Closed the Idle-Refetch Race**: The focus-triggered resync added in 3.9.0 only checked for unsaved edits, but every Save clears its edit buffer optimistically *before* the network write resolves — so a focus/visibility event during that window (e.g. switching back from a second logged-in device) could refetch stale data from the database and stomp an in-flight save. The refetch now also waits for any active save to finish (`isSaving`) as well as in-flight row writes (`writeQueueRef.current.size > 0`), ensuring background cell updates (quantity, price, optional toggles) are never clobbered.
- **Unified the Catalog Save Path**: The BQ Builder's catalog "Save" button wrote directly to the database without awaiting the result, bypassing the app's save-tracking entirely. It now routes through the same `saveAllChanges` path used everywhere else, so it's covered by the fix above.
- **Atomic Snapshot Read-Modify-Write**: Consolidated snapshot read and merge-write cycles into a single atomic `runExclusive` block per version ID in `updateProjectSnapshot` and `addCustomBQItem`, preventing concurrent snapshot writes from interleaving and overwriting each other.
- **Queue Fault-Tolerance & Network Error Handling**: Refactored the `runExclusive` serialization queue to recover cleanly from rejections (`prev.catch(() => {}).then(fn)`) and attached `.catch()` handlers across single-row DB mutation calls to eliminate unhandled promise rejections on network dropouts.
- **Functional State Updates**: Swapped `removeBQItem` to functional state updates (`prev => prev.filter(...)`) to eliminate stale React closures.

## [Beta 3.9.0]

### Critical Fix: BQ Builder Data Loss
- **Eliminated Snapshot Overwrite Race**: `project_versions.master_list_snapshot` writes (catalog Save, custom item add) now merge onto the current database state instead of the client's in-memory copy, so a tab left open for a while — or a second device — can no longer silently erase items another session had already saved.
- **Eliminated Temp-ID Insert Race**: New BQ item rows now use their final ID from the moment of creation instead of a temporary ID swapped in after the insert completes, closing the window where a fast follow-up quantity edit could be silently written to a row the database never matched.
- **Serialized Row Writes**: Writes to the same BQ item are now queued and executed strictly in the order they were made, preventing network latency from delivering them out of order.
- **Focus-Triggered Resync**: Projects and BQ items now automatically refresh when a tab regains focus (skipped while there are unsaved local edits), reducing drift between long-open sessions and other devices.
- **Visible Save Failures**: A failed save now shows an on-screen alert instead of failing silently, so issues surface immediately instead of appearing as unexplained missing data later.

## [Beta 3.8.5]

### Parallel Multi-Column Sorting
- **Hierarchical Sorting**: Implemented multi-column sorting that evaluates sorting criteria sequentially (Category, Item name, and REX SC (FOB) price).
- **Sort Levels Configurator**: Redesigned the Sort Dropdown into a "Sort Levels" panel allowing addition of up to 3 hierarchical sorting criteria with independent direction controls.
- **Smart Select Validation**: Automatically restricts selection options in sort level dropdowns to columns not already configured, preventing duplicate sort criteria.

## [Beta 3.8.4]

### Default Terms & Conditions Feature
- Added `default_tnc` column to `profiles` table with standardized T&C text.
- Integrated default T&C into new project creation flow.
- ~~Updated UI to allow editing default T&C in Settings.~~ (Correction: the Settings editor was not actually added until Beta 3.9.6.)
- Ensured synchronization between DB and local state.

## [Beta 3.8.3]
### PDF Export Layout Optimization
- **Address Wrapping**: Implemented automatic text wrapping for both Company and Client addresses in the exported PDF, preventing horizontal overflow and ensuring clean alignment.
- **Horizontal Reservation**: Ensured that wrapped address lines maintain consistent horizontal indentation (20mm), preserving a dedicated visual "reserved space" for labels like "Address:".
- **Dynamic Positioning**: Updated the PDF generation engine to dynamically calculate the vertical space occupied by addresses, preventing overlap with subsequent document sections regardless of content length.

## [Beta 3.8.2]

### Discount-Aware Quotation Margins
- **Dynamic Margins**: Updated row-level Gross Profit (`GP`) and `GP%` calculation logic in the BQ Builder to distribute project-level Special Discounts proportionally based on an item's slice of total revenue.
- **Accurate Project Summary**: The bottom bar internal metrics panel now calculates overall project `GP` and `GP%` against the discounted Net Revenue, ensuring true profitability tracking.
- **Visual Discount Indicator**: Added a dedicated **`Disc:`** indicator inside the bottom bar metrics ribbon when a special discount is active, providing clear visual feedback on revenue adjustments.
- **Centralized Reactivity**: Refactored `getProjectTotal` in `store.tsx` to read buffered `pendingProjectEdits` discount overrides instantly, guaranteeing seamless, zero-latency feedback across all panels as you type.

## [Beta 3.8.1]

### High-Fidelity PDF Preview
- **PDF-First Architecture**: Replaced manual DOM-based pagination and HTML table rendering with a centralized jsPDF generation approach.
- **1:1 WYSIWYG Accuracy**: The Web UI now seamlessly embeds the live-generated PDF via an iframe using an in-memory `bloburl`. This guarantees a flawless, pixel-perfect match between the responsive on-screen preview and the final exported document.
- **Real-Time Generation**: Modifying project settings (like discounts or SST) instantaneously triggers a background regeneration of the preview document.

## [Beta 3.8]

### Financial Control Enhancements
- **Advanced Taxation & Discounts**: Introduced dynamic Sales and Service Tax (SST) selection and Special Discount inputs directly within the Quotation View.
- **State Buffer Integration**: Custom financial modifiers are buffered into the global `pendingProjectEdits` state, allowing real-time preview updates without taxing the database until explicitly saved.

## [Beta 3.7]

### Authoritative Pricing Sync
- **Dynamic Price Resolution**: Fixed critical discrepancy where the Builder Catalog view calculated row totals based on dynamic Master List snapshots, but the bottom bar Grand Totals aggregated stale database cache. 
- **Consolidated Mathematics**: All project bottom bar and global Grand Total metrics now mathematically guarantee perfect parity with the on-screen generated item prices, resolving database sync ghosts entirely by enforcing the Snapshot as the absolute source of truth.

## [Beta 3.6]

### Robust State Management & Data Integrity
- **Granular Database Updates**: Eliminated dangerous "whole-object" database writes. Saves now only update specific modified columns, preventing cross-tab data overwrites.
- **Eliminated Save Race Conditions**: Fixed critical synchronization bugs where rapidly switching between the BQ Builder and Quotation View would cause description edits or quantity changes to mutually overwrite.
- **Independent Tab Buffers**: Quotation-specific edits (like descriptions and discounts) are now securely buffered in the global state independently from Catalog edits, guaranteeing that changes naturally merge without conflict.

### Intelligent Save Guard
- **Foolproof Tab Switching**: The "Unsaved Changes" guard dialog now correctly detects and protects all pending edits (including catalog changes and special discounts) before allowing tab navigation.
- **Predictable Discard Logic**: Removed premature background database writes. Clicking "Discard Changes" now flawlessly reverts all visual inputs and uncommitted states back to the last known database snapshot, ensuring complete user control.

## [Beta 3.5]
- **Add Custom Items to BQ**: Users can now add custom items directly to a specific quotation (project & version) without adding them to the global master list. Custom items persist in the project snapshot and automatically appear in both Catalog and Review views.

### UI Refinements & Bug Fixes
- **Smart Dropdowns**: Smart Price Strategy dropdowns now intelligently align themselves (upwards or to the right) to prevent clipping by screen or modal edges.
- **Reliable State Management**: Eliminated data loss bugs in the BQ Builder Catalog where newly typed quantities or prices would randomly disappear when choosing a pricing strategy because of stale React closures.
- **Header Cleanup**: Removed the redundant "Add Custom Item" Plus button from the main BQ Builder header to provide a cleaner layout.

## [Beta 3.3]

### High-Fidelity Quotation Preview
- **Continuous Layout**: Replaced paginated view with a seamless, single-scroll experience.
- **WYSIWYG Accuracy**: On-screen preview now exactly mirrors the PDF output, including headers, footers, and item flow.
- **Smart Layout**: Headers appear logically at the start, and totals/signatures naturally at the end, without artificial page breaks interrupting the view.

### Data Independence (Snapshots)
- **Immutable Quotes**: When a new project version is created, the system takes a "snapshot" of the Master List.
- **Safety**: Subsequent price increases in the Master List do **not** affect existing quotes. Your historical data remains 100% accurate to the time it was created.

### Transactional Save System
- **Optimistic UI**: Experience instant feedback in the BQ Builder. Data is saved locally first for zero latency.
- **Batch Commits**: Changes are synced to the cloud (Supabase) in a single transaction only when you click "Save", ensuring data integrity and preventing partial updates.

### Dynamic Pricing Engine
- **Smart Formulas**: Prices are calculated automatically using configurable "Recipes" (e.g., `(FOB * Forex * SST) / OPTA`).
- **Real-time Updates**: Toggle between pricing strategies to instantly see the impact on your margins.

### Enterprise-Grade Security
- **Data Isolation**: Strict Row Level Security ensures users can only access their own projects.
- **Cascading Precision**: Deleting a project automatically cleans up all related versions and items, keeping your database pristine.
