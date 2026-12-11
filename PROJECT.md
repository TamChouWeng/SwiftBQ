# SwiftBQ Project Architecture & Features

## 📝 Overview
SwiftBQ is a professional Bill of Quantities (BQ) and Quotation management system designed for the construction industry. It solves the critical challenge of maintaining a live "Master Price Book" while ensuring that historical quotations remain immutable through robust data independence.

## 🚀 Core Features

### Data Integrity & Reliability
- **Immutable Quotes (Snapshots):** Guarantees that historical quotations are completely insulated from future price adjustments. Creating a project version captures a static snapshot of the Master List, preserving 100% accuracy for auditing and client trust.
- **Transactional Save System:** Eliminates the risk of fragmented or corrupted records. Edits are batch-committed to cloud storage in a single transaction, ensuring comprehensive data consistency.
- **Cascading Precision:** Maintains a clean and performant database over time. Deleting a project automatically triggers a synchronized cleanup of all its associated versions and sub-items.
- **Resilient Cross-Session Writes:** BQ item and Master List snapshot writes merge onto the current database state (rather than the client's local copy) and are serialized atomically per row and version — including the catalog/master snapshot sync path, which excludes quantity entirely — so a long-open tab or a second device can never silently overwrite another session's changes. Save failures now surface an on-screen alert instead of failing silently.
- **Save-Gated Quantity, Pricing & Sequence:** Quantity, SC DDP/SP/RSP pricing, the "isOptional" toggle, and drag-and-drop row reordering are buffered locally and committed to the database only on Save — the same pattern already used for description edits — instead of writing per keystroke or drop event. The underlying insert/update/delete decision is made race-proof so rapid quantity entry across many items can never create a duplicate row for one line item. A browser warning now guards against losing unsaved edits on accidental tab close.
- **Lazy-Loaded Snapshots & Timeout Prevention:** Initial project queries deliberately omit heavyweight `master_list_snapshot` payloads to eliminate Postgres statement timeouts (57014) on large accounts. Price book snapshots and BQ items are fetched on-demand via `loadProjectData` when a project is opened, with automatic connection retry and user-facing retry alerts.

### User Experience & Performance
- **Optimistic UI:** Provides a zero-latency experience for users. The BQ Builder saves data locally first, providing instantaneous feedback without waiting for network responses.
- **High-Fidelity Quotation Preview:** Empowers teams to review exactly what clients will see. Replaced artificial DOM layouts with an embedded, real-time jsPDF engine preview that guarantees a pixel-perfect, 1:1 visual match with the exported document.
- **Parallel Multi-Column Sorting:** Provides sequential, hierarchical sorting across key attributes (Category, Item name, and REX SC FOB prices) simultaneously, enabling granular and structured data views. Available in both the Master List and the BQ Builder Catalog (one shared control), with up to 1000 rows per page.
- **Smart UI Infrastructure:** Prevents interface friction and data loss. Intelligent dropdowns adjust to viewport boundaries, and strict state management ensures inputs are reliably captured during complex strategy adjustments.
- **Toolbar Parity & Project Refresh:** Search, Category filter, and Save are available from both the Catalog and Review tabs (previously Save/Search/Filter were Catalog-only). A Refresh button pulls all versions and BQ items for the active project from the server on demand, disabled while there are unsaved changes so it can't silently discard them.

### Financial Control & Security
- **Dynamic Pricing Engine:** Accelerates the quoting process and margin analysis. Calculates prices on the fly using customizable formulas, allowing rapid toggling between distinct pricing strategies to assess margin impacts immediately.
- **Advanced Taxation & Discount-Aware Margins:** Seamlessly apply Sales and Service Tax (SST) and Special Discounts directly from the Quotation View. Since Beta 3.9.7 both are stored **per version** (`project_versions.discount` / `.sst`), edited on the Quotation page for the selected version, and copied by Copy Version and Duplicate Project. Values are dynamically distributed across row-level items to calculate net margins proportionally, buffered in real-time via `versionEdits` for instantaneous UI calculations, and cleanly formatted into the exported PDF with high-fidelity address wrapping and alignment.
- **Default T&C Template:** Each account has its own "Default Terms & Conditions" template in Settings → Company Information (`profiles.default_tnc`). It is copied into a quotation only when a new project is created; existing quotations are never changed and stay editable on the Quotation page.
- **Per-Version Quotation Numbers:** Every version carries its own unique quotation number, assigned from a company-wide counter (`next_quote_no()`) on project creation, version copy and project duplication, and resetting to `Q-<year>-00001` each new year. Numbers are free-text editable in the Quotation View, with uniqueness enforced by a database trigger on Save (duplicates are rejected and reverted). The Add/Edit Client window shows the remaining validity days.
- **Version Data Link:** A Quotation View button copies a read-only, no-login link (`?v=<versionId>`) that shows a version's saved line items, prices and totals as plain tables, with a CSV download. The `?v=` parameter is handled in `index.tsx` before login, so the share page never mounts the app or its store.
- **Enterprise-Grade Security:** Enforces strict data privacy. Supabase Row Level Security (RLS) ensures that user records and client datasets are aggressively isolated by account.

## 🏗 Architecture & Tech Stack

### Frontend Ecosystem
- **React 19:** Component-driven user interface.
- **TypeScript:** End-to-end type safety and enhanced developer experience.
- **Vite:** Lightning-fast module bundling and local dev server.
- **Tailwind CSS:** Utility-first framework for responsive and consistent styling.
- **jsPDF:** Robust client-side PDF document generation.

### Backend & Infrastructure
- **Supabase (PostgreSQL):** Powerful relational database management.
- **Focus-Triggered Sync:** Projects and BQ items are re-pulled from the database whenever a tab regains focus (skipped while there are unsaved local edits, active in-flight row writes, or a save is still in flight), keeping long-open sessions and other devices from drifting too far out of sync without clobbering a save in progress.
- **Row Level Security (RLS):** Database-level access policies governing strictly partitioned datasets.

## 📁 Directory Structure
- `/components/`: The UI view layer (e.g., `BQBuilderView`, `QuotationView`, `SettingsView`).
- `/utils/`: Pure helper functions and data sanitizers.
- `/store.tsx`: The heart of the application. Contains the React `AppContext`, Supabase client initialization, all data mappers between DB and UI, and the global optimistic state buffers.
- `/types.ts`: TypeScript interfaces defining the database schema and application entities (`MasterItem`, `Project`, `BQItem`).
- `/pricingStrategies.ts` & `/mathUtils.ts`: The dynamic pricing engine containing formulas for DDP, SP, and RSP strategies.
- `/App.tsx`: The main entry point handling high-level layout and rendering.

## 🧠 State Management & Data Flow
SwiftBQ employs a highly **Optimistic UI** driven by a centralized React Context (`AppContext`) inside `store.tsx`. 

- **Independent Edit Buffers:** Instead of binding inputs directly to the main state, user edits are captured in isolated state dictionaries (e.g., `masterListEdits`, `versionEdits`, `bqItemEdits`, `bqStagedEdits`), plus a `pendingNewItemIds` set tracking BQ items created locally but not yet persisted to the database.
- **Conflict Resolution:** By buffering edits based on context, the system allows users to freely navigate between tabs without triggering race conditions or premature database writes.
- **Transactional Commits:** Changes only hit the Supabase database when explicitly saved via `saveAllChanges()` or specific `commit` functions, allowing users to safely discard complex UI experiments without data corruption.

## 🗄️ Database Integration (Supabase)
SwiftBQ leverages **Supabase** (PostgreSQL) for robust cloud persistence and authentication.

- **Focus-Triggered Sync**: User profiles, company details, and project metadata are re-fetched on login and whenever a tab regains focus, keeping devices reasonably in sync without a persistent realtime connection.
- **On-Demand Lazy Loading**: Heavy version price book snapshots (`master_list_snapshot`) and version-specific `bq_items` are fetched on-demand when entering a project to prevent Postgres statement execution timeouts (`57014`).
- **Row Level Security (RLS)**: Ensures data privacy by strictly isolating records based on `user_id`.
- **Tables Structure**:
  - `master_list_items`: Global price book.
  - `projects` & `project_versions`: Project metadata and version snapshots. Each version has its own quotation number (`project_versions.quote_no`); older versions without one show the legacy `projects.quote_id`.
  - `quote_counter`: Single-row company-wide quotation number counter, only advanced by the `next_quote_no()` function. Not readable by the app's public key. A trigger on `project_versions` rejects duplicate quotation numbers (error 23505).
  - `bq_items`: Individual bill of quantities items linked to versions.
  - `profiles`: User settings and signatures.
