
import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Plus, Trash2, ArrowLeft, FolderPlus, Search, Calendar, User, Clock, FileText, Edit2, X, ArrowUpDown, LayoutTemplate, Eye, EyeOff, Layers, CheckSquare, GripVertical, AlertTriangle, Copy, ChevronDown, Save, ChevronLeft, ChevronRight, Filter, ListFilter, RefreshCw, CheckCircle, XCircle } from 'lucide-react';
import { useAppStore, calculateDerivedFields } from '../store';
import { AppLanguage, Project, BQItem, MasterItem, PriceField } from '../types';
import { TRANSLATIONS } from '../constants';
import SmartPriceCell from './SmartPriceCell';
import FormattedNumberInput from './FormattedNumberInput';
import SortLevelsButton, { SortLevel, sortByLevels } from './SortLevelsButton';
import { DDP_STRATEGIES, SP_STRATEGIES, RSP_STRATEGIES } from '../pricingStrategies';
import { formatNumber, formatPercent } from '../utils/formatters';
import { getPriceValue, getPriceField } from '../utils/priceHelpers';

interface Props {
    currentLanguage: AppLanguage;
    isSidebarOpen: boolean;
}

type SortKey = 'date' | 'validityPeriod';
type SortDirection = 'asc' | 'desc';

const BQBuilderView: React.FC<Props> = ({ currentLanguage, isSidebarOpen }) => {
    const {
        masterData,
        bqItems,
        projects,
        currentProjectId,
        setCurrentProjectId,
        currentVersionId,
        setCurrentVersionId,
        addProject,
        updateProject,
        deleteProject,
        duplicateProject,
        createVersion,
        updateVersionName,
        deleteVersion,
        addBQItem,
        addCustomBQItem,
        syncMasterToBQ,
        removeBQItem,
        updateBQItem,
        reorderBQItems,
        getProjectTotal,
        appSettings,
        bqViewMode,
        setBqViewMode,
        saveAllChanges,
        hasUnsavedChanges,
        refreshCurrentProject,
        projectsLoadError,
        retryFetchProjects,
        bqStagedEdits,
        setBqStagedEdits,
        bqItemEdits,
    } = useAppStore();

    const t = TRANSLATIONS[currentLanguage];
    const [searchQuery, setSearchQuery] = useState(''); // items in the open project (Catalog / Review)
    const [projectSearchQuery, setProjectSearchQuery] = useState(''); // project list
    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'date', direction: 'desc' });
    // Catalog sort levels, same control and default as Master List
    const [catalogSort, setCatalogSort] = useState<SortLevel[]>([{ column: 'category', direction: 'asc' }]);

    // Pagination State (Catalog)
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(() => {
        const saved = localStorage.getItem('swiftbq_builder_itemsPerPage');
        return saved ? parseInt(saved, 10) : 10;
    });

    useEffect(() => {
        localStorage.setItem('swiftbq_builder_itemsPerPage', itemsPerPage.toString());
    }, [itemsPerPage]);


    // Project Form State
    const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
    const [projectForm, setProjectForm] = useState<Partial<Project>>({
        projectName: '',
        clientName: '',
        clientContact: '',
        clientAddress: '',
        date: new Date().toISOString().split('T')[0],
        validityPeriod: '30',
    });

    // Version Rename/Delete State
    const [isRenameVersionModalOpen, setIsRenameVersionModalOpen] = useState(false);
    const [isDeleteVersionModalOpen, setIsDeleteVersionModalOpen] = useState(false);
    const [newVersionName, setNewVersionName] = useState('');

    // Delete Confirmation State (Project)
    const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);

    // Filter State (Catalog)
    const [selectedCategory, setSelectedCategory] = useState<string>('All');
    const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

    // Staged Edits for Catalog Mode — stored globally so hasUnsavedChanges tracks them
    const stagedEdits = bqStagedEdits;
    const setStagedEdits = setBqStagedEdits;

    // Filter Quantity State: 'all' | 'nonzero' | 'zero'
    const [quantityFilterMode, setQuantityFilterMode] = useState<'all' | 'nonzero' | 'zero'>('all');

    // Column Visibility State with localStorage persistence
    const [showColumnDropdown, setShowColumnDropdown] = useState(false);
    const [visibleColumns, setVisibleColumns] = useState(() => {
        try {
            const saved = localStorage.getItem('swiftbq_bqBuilder_visibleColumns_v2');
            if (saved) {
                const parsed = JSON.parse(saved);
                // Default visibility: first 4 columns (colA-D) hidden
                const defaultVisibility = {
                    brand: false,
                    axsku: false,
                    mpn: false,
                    group: false,
                    category: true,
                    item: true,
                    description: true,
                    uom: true,
                    forex: true,
                    sst: true,
                    opta: true,
                    rexScFob: true,
                    rexScDdp: true,
                    rexSp: true,
                    rexRsp: true,
                    price: true,
                    qty: true,
                    rexTsc: true,
                    rexTsp: true,
                    rexTrsp: true,
                    rexGp: true,
                    rexGpPercent: true,
                    isOptional: true,
                    action: true
                };
                // Merge saved with default to handle new columns
                return { ...defaultVisibility, ...parsed };
            }
        } catch (e) {
            console.error('Failed to load column visibility preferences:', e);
        }
        // Fallback default if no saved state
        return {
            brand: false,
            axsku: false,
            mpn: false,
            group: false,
            category: true,
            item: true,
            description: true,
            uom: true,
            forex: true,
            sst: true,
            opta: true,
            rexScFob: true,
            rexScDdp: true,
            rexSp: true,
            rexRsp: true,
            price: true,
            qty: true,
            rexTsc: true,
            rexTsp: true,
            rexTrsp: true,
            rexGp: true,
            rexGpPercent: true,
            isOptional: true,
            action: true
        };
    });

    // Persist column visibility changes to localStorage
    useEffect(() => {
        localStorage.setItem('swiftbq_bqBuilder_visibleColumns_v2', JSON.stringify(visibleColumns));
    }, [visibleColumns]);

    // --- Column Resizing State ---
    const [colWidths, setColWidths] = useState<{ [key: string]: number }>({
        dragHandle: 30,
        brand: 60,
        axsku: 70,
        mpn: 70,
        group: 60,
        category: 110,
        item: 140,
        description: 180,
        uom: 50,
        forex: 50,
        sst: 70,
        opta: 65,
        rexScDdp: 150,
        rexSp: 150,
        rexRsp: 150,
        price: 120,
        qty: 80,
        rexTsc: 90,
        rexTsp: 90,
        rexTrsp: 90,
        rexGp: 90,
        rexGpPercent: 60,
        isOptional: 50,
        action: 40
    });

    // Drag State for Review Table Rows
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

    const resizingRef = useRef<{ colKey: string; startX: number; startWidth: number } | null>(null);

    // --- Scroll Sync Refs ---
    const headerRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);

    // Reset scroll on page change
    useEffect(() => {
        if (bodyRef.current) {
            bodyRef.current.scrollTop = 0;
            bodyRef.current.scrollLeft = 0;
        }
    }, [currentPage]);


    // Custom Item Modal State (Add item directly to this BQ version)
    const [isCustomItemModalOpen, setIsCustomItemModalOpen] = useState(false);
    const [newCustomItem, setNewCustomItem] = useState<Partial<MasterItem>>({
        brand: '', axsku: '', mpn: '', group: '',
        category: '', description: '', itemName: '',
        price: 0, uom: 'Unit', rexScFob: 0, forex: 1, sst: 1, opta: 0.97,
        rexScDdp: { value: 0, strategy: 'MANUAL', manualOverride: 0 },
        rexSp: { value: 0, strategy: 'MANUAL', manualOverride: 0 },
        rexRsp: { value: 0, strategy: 'MANUAL', manualOverride: 0 }
    });

    // Auto-derive calculated fields when inputs change in custom item modal
    useEffect(() => {
        if (isCustomItemModalOpen) {
            setNewCustomItem(prev => {
                const derived = calculateDerivedFields(prev);
                if (
                    derived.rexScDdp?.value !== (prev.rexScDdp as PriceField)?.value ||
                    derived.rexSp?.value !== (prev.rexSp as PriceField)?.value ||
                    derived.rexRsp?.value !== (prev.rexRsp as PriceField)?.value ||
                    derived.price !== prev.price
                ) {
                    return { ...prev, ...derived };
                }
                return prev;
            });
        }
    }, [
        newCustomItem.rexScFob,
        newCustomItem.forex,
        newCustomItem.sst,
        newCustomItem.opta,
        (newCustomItem.rexScDdp as PriceField)?.strategy,
        (newCustomItem.rexSp as PriceField)?.strategy,
        (newCustomItem.rexRsp as PriceField)?.strategy,
        isCustomItemModalOpen
    ]);

    const openCustomItemModal = () => {
        setNewCustomItem({
            brand: '', axsku: '', mpn: '', group: '',
            category: '', description: '', itemName: '',
            price: 0, uom: 'Unit', rexScFob: 0, forex: 1, sst: 1, opta: 0.97,
            rexScDdp: { value: 0, strategy: 'MANUAL', manualOverride: 0 },
            rexSp: { value: 0, strategy: 'MANUAL', manualOverride: 0 },
            rexRsp: { value: 0, strategy: 'MANUAL', manualOverride: 0 }
        });
        setIsCustomItemModalOpen(true);
    };

    const saveCustomItem = () => {
        if (!activeProject || !currentVersionId) return;
        if (!newCustomItem.category || !newCustomItem.itemName || !newCustomItem.description) {
            alert('Category, Item Name, and Description are required.');
            return;
        }
        const itemToAdd: MasterItem = {
            id: self.crypto.randomUUID(),
            brand: newCustomItem.brand || '',
            axsku: newCustomItem.axsku || '',
            mpn: newCustomItem.mpn || '',
            group: newCustomItem.group || '',
            category: newCustomItem.category!,
            description: newCustomItem.description || '',
            itemName: newCustomItem.itemName!,
            price: (newCustomItem.rexRsp as PriceField)?.value || 0,
            uom: newCustomItem.uom || 'Unit',
            rexScFob: Number(newCustomItem.rexScFob) || 0,
            forex: Number(newCustomItem.forex) || 1,
            sst: Number(newCustomItem.sst) || 1,
            opta: Number(newCustomItem.opta) || 0.97,
            rexScDdp: (newCustomItem.rexScDdp as PriceField) || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
            rexSp: (newCustomItem.rexSp as PriceField) || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
            rexRsp: (newCustomItem.rexRsp as PriceField) || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
        };
        addCustomBQItem(activeProject.id, currentVersionId, itemToAdd);
        setIsCustomItemModalOpen(false);
    };

    // Description Modal State
    const [descriptionModal, setDescriptionModal] = useState<{ isOpen: boolean; itemId: string; content: string; field: keyof MasterItem }>({
        isOpen: false,
        itemId: '',
        content: '',
        field: 'description'
    });

    const openDescriptionModal = (itemId: string, content: string, field: keyof MasterItem = 'description') => {
        setDescriptionModal({
            isOpen: true,
            itemId,
            content: content || '',
            field
        });
    };

    const handleSaveDescriptionModal = () => {
        handleCatalogEdit(descriptionModal.itemId, descriptionModal.field, descriptionModal.content);
        setDescriptionModal(prev => ({ ...prev, isOpen: false }));
    };

    // Derived State
    const activeProject = useMemo(() =>
        projects.find(p => p.id === currentProjectId),
        [projects, currentProjectId]);

    const activeItems = useMemo(() =>
        bqItems.filter(item => item.projectId === currentProjectId && item.versionId === currentVersionId),
        [bqItems, currentProjectId, currentVersionId]);

    // OPTIMIZATION: Create a Map for O(1) lookup of BQ Items by Master ID
    const activeItemsMap = useMemo(() => {
        const map = new Map<string, BQItem>();
        activeItems.forEach(item => {
            if (item.masterId) {
                map.set(item.masterId, item);
            }
        });
        return map;
    }, [activeItems]);

    // Effect to set default version if none selected
    useEffect(() => {
        if (activeProject && !currentVersionId && activeProject.versions.length > 0) {
            setCurrentVersionId(activeProject.versions[0].id);
        }
    }, [activeProject, currentVersionId, setCurrentVersionId]);

    const startResize = (e: React.MouseEvent, colKey: string) => {
        e.preventDefault();
        e.stopPropagation();
        resizingRef.current = {
            colKey,
            startX: e.pageX,
            startWidth: colWidths[colKey],
        };
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
        document.body.style.cursor = 'col-resize';
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (!resizingRef.current) return;
        const { colKey, startX, startWidth } = resizingRef.current;
        const diff = e.pageX - startX;
        const newWidth = Math.max(50, startWidth + diff);
        setColWidths((prev) => ({ ...prev, [colKey]: newWidth }));
    };

    const handleMouseUp = () => {
        resizingRef.current = null;
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.body.style.cursor = '';
    };

    const { grandTotal, discount } = currentProjectId && currentVersionId ? getProjectTotal(currentProjectId, currentVersionId) : { grandTotal: 0, discount: 0 };
    const totalItemsSelected = activeItems.reduce((acc, item) => acc + (Number(item.qty) || 0), 0);


    // --- Catalog Data Processing ---
    const categories = useMemo(() => {
        const cats = Array.from(new Set(masterData.map((item) => item.category))).filter(Boolean).sort();
        return ['All', ...cats];
    }, [masterData]);
    // --- Derived State (Catalog) ---
    // Use Version-specific Master Snapshot if available, else fallback to global Master Data
    const catalogSource = useMemo(() => {
        if (!activeProject || !currentVersionId) return [];
        const version = activeProject.versions.find(v => v.id === currentVersionId);
        return version?.masterSnapshot || [];
    }, [activeProject, currentVersionId, masterData]);
    // Snapshot is fetched when the project is opened — distinguish "loading" from "empty".
    const isCatalogLoading = activeProject?.versions.find(v => v.id === currentVersionId)?.snapshotLoaded === false;

    // Resolve activeItems pricing with the authoritative master snapshot to override stale DB records
    const resolvedActiveItems = useMemo(() => {
        return activeItems.map(item => {
            if (item.masterId) {
                const master = catalogSource.find(m => m.id === item.masterId);
                if (master) {
                    const staged = stagedEdits[item.masterId] || {};
                    const merged = { ...master, ...staged };
                    return {
                        ...item,
                        rexScFob: merged.rexScFob,
                        rexScDdp: merged.rexScDdp,
                        rexSp: merged.rexSp,
                        rexRsp: merged.rexRsp,
                        price: getPriceValue(merged.rexRsp) || 0,
                    };
                }
            }
            return item;
        });
    }, [activeItems, catalogSource, stagedEdits]);

    // --- Bottom Bar Calculations ---
    const totalTSC = useMemo(() => resolvedActiveItems.reduce((sum, item) => sum + (item.qty * (getPriceValue(item.rexScDdp) || 0)), 0), [resolvedActiveItems]);
    const totalTSP = useMemo(() => resolvedActiveItems.reduce((sum, item) => sum + (item.qty * (getPriceValue(item.rexSp) || 0)), 0), [resolvedActiveItems]);
    // Total TRSP is essentially the sum of Item Totals (Selling Price * Qty)
    const totalTRSP = useMemo(() => resolvedActiveItems.reduce((sum, item) => sum + (item.qty * (getPriceValue(item.rexRsp) || 0)), 0), [resolvedActiveItems]);
    const discountedTotalTRSP = Math.max(0, totalTRSP - (isNaN(discount) ? 0 : discount));
    const totalGP = discountedTotalTRSP - totalTSC;
    const totalGPPerc = discountedTotalTRSP !== 0 ? totalGP / discountedTotalTRSP : 0;

    const filteredItems = useMemo(() => {
        let items = catalogSource;

        // 1. Filter by Category
        if (selectedCategory !== 'All') {
            items = items.filter(item => item.category === selectedCategory);
        }

        // 2. Filter by Search Query
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            items = items.filter(item =>
                item.itemName.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q) ||
                (item.brand || '').toLowerCase().includes(q) ||
                (item.axsku || '').toLowerCase().includes(q) ||
                (item.mpn || '').toLowerCase().includes(q)
            );
        }

        // 3. Filter by Quantity Mode
        if (quantityFilterMode !== 'all' && activeProject && currentVersionId) {
            items = items.filter(item => {
                const bqItem = activeItemsMap.get(item.id);
                const qty = bqItem ? Number(bqItem.qty) : 0;

                if (quantityFilterMode === 'nonzero') return qty > 0;
                if (quantityFilterMode === 'zero') return qty === 0;
                return true;
            });
        }

        return sortByLevels(items, catalogSort);
    }, [catalogSource, selectedCategory, searchQuery, quantityFilterMode, activeItemsMap, catalogSort]);

    // Review tab's counterpart to filteredItems — same Search/Category controls, applied to
    // the already-added line items (resolvedActiveItems) instead of the full catalog.
    const filteredReviewItems = useMemo(() => {
        let items = resolvedActiveItems;

        if (selectedCategory !== 'All') {
            items = items.filter(item => item.category === selectedCategory);
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            items = items.filter(item =>
                item.itemName.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q) ||
                (item.brand || '').toLowerCase().includes(q) ||
                (item.axsku || '').toLowerCase().includes(q) ||
                (item.mpn || '').toLowerCase().includes(q)
            );
        }

        return items;
    }, [resolvedActiveItems, selectedCategory, searchQuery]);

    // Each project starts with an empty item search (it used to carry over from the last project)
    useEffect(() => {
        setSearchQuery('');
    }, [currentProjectId]);

    // Reset page when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [selectedCategory, searchQuery, itemsPerPage, quantityFilterMode, catalogSort]);

    // Pagination Calculation
    const totalPages = Math.ceil(filteredItems.length / itemsPerPage);
    const paginatedItems = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredItems.slice(start, start + itemsPerPage);
    }, [filteredItems, currentPage, itemsPerPage]);

    const handlePageChange = (newPage: number) => {
        if (newPage >= 1 && newPage <= totalPages) {
            setCurrentPage(newPage);
        }
    };


    // --- Project List Processing ---
    const filteredProjects = useMemo(() => {
        const filtered = projects.filter(p =>
            p.projectName.toLowerCase().includes(projectSearchQuery.toLowerCase()) ||
            p.clientName.toLowerCase().includes(projectSearchQuery.toLowerCase())
        );

        return filtered.sort((a, b) => {
            const { key, direction } = sortConfig;
            let valA: any = a[key];
            let valB: any = b[key];

            if (key === 'validityPeriod') {
                valA = Number(valA);
                valB = Number(valB);
            }

            if (valA < valB) return direction === 'asc' ? -1 : 1;
            if (valA > valB) return direction === 'asc' ? 1 : -1;
            return 0;
        });

    }, [projects, projectSearchQuery, sortConfig]);

    // --- Handlers ---

    // Routes through saveAllChanges (same path as the Sidebar's "Save & Continue") instead of
    // firing updateProjectSnapshot directly and unawaited: that bypassed `isSaving`, so the
    // idle cross-device refetch (store.tsx) could see hasUnsavedChanges flip false the instant
    // stagedEdits was cleared and refetch stale data over this save while it was still in flight.
    // Shared by both the Catalog and Review Save buttons — gated on the global hasUnsavedChanges
    // (not just catalog `stagedEdits`) so a qty-only edit in either tab still gets saved.
    const commitCatalogChanges = () => {
        if (!activeProject || !currentVersionId || !hasUnsavedChanges) return;
        saveAllChanges();
    };



    const handleCategorySelect = (cat: string) => {
        setSelectedCategory(cat);
        setShowCategoryDropdown(false);
    };

    const handleCatalogEdit = (id: string, field: keyof MasterItem, value: any) => {
        setStagedEdits(prev => {
            const currentStaged = prev[id] || {};

            // Calculate derived fields (DDP, SP, RSP) based on updates
            const baseItem = catalogSource.find(m => m.id === id);
            const itemContext = { ...(baseItem || {}), ...currentStaged, [field]: value } as Partial<MasterItem>;
            const derived = calculateDerivedFields(itemContext);

            const newStagedItem = { ...currentStaged, [field]: value, ...derived };
            const newStaged = { ...prev, [id]: newStagedItem };

            // NOTE: We intentionally do NOT call syncMasterToBQ here anymore.
            // syncMasterToBQ writes directly to the DB, bypassing the bqStagedEdits buffer
            // and making Discard impossible to undo. Catalog edits are now purely buffered in
            // bqStagedEdits until the user explicitly saves (commitBqStagedEdits →
            // updateProjectSnapshot). This correctly supports Save & Continue / Discard.

            return newStaged;
        });
    };

    const handleCatalogQtyChange = (masterItemId: string, qty: string) => {
        if (!activeProject || !currentVersionId) return;
        const val = parseFloat(qty);
        // Step 2 Fix: Use catalogSource (Snapshot) AND Merge with Staged Edits
        const masterItem = catalogSource.find(m => m.id === masterItemId);
        if (masterItem) {
            const staged = stagedEdits[masterItemId] || {};
            const itemFromSnapshot = { ...masterItem, ...staged } as MasterItem;

            // CONFLICT FIX: If item exists in BQ, prefer its current fields (like Description)
            // UNLESS there is an explicit staged edit for that field in the Catalog.
            // This prevents overwriting Quotation View edits when just changing Qty in Catalog.
            const existingBQ = activeItemsMap.get(masterItemId);
            let finalItem = itemFromSnapshot;

            if (existingBQ) {
                // Also check bqItemEdits for description the user typed in QV but hasn't saved yet.
                // priority: staged catalog edit > pending QV edit > committed bqItems value
                const pendingQVDesc = bqItemEdits[existingBQ.id]?.description;
                const pendingQVUom = bqItemEdits[existingBQ.id]?.uom;

                finalItem = {
                    ...itemFromSnapshot,
                    description: staged.description !== undefined
                        ? staged.description
                        : (pendingQVDesc !== undefined ? pendingQVDesc : existingBQ.description),
                    uom: staged.uom !== undefined
                        ? staged.uom
                        : (pendingQVUom !== undefined ? pendingQVUom : existingBQ.uom),
                    brand: (staged.brand !== undefined) ? staged.brand : existingBQ.brand,
                };
            }

            syncMasterToBQ(activeProject.id, currentVersionId, finalItem, isNaN(val) ? 0 : val);
            // Note: syncMasterToBQ already writes directly to bq_items in DB.
            // Do NOT call saveAllChanges() here — it would flush bqItemEdits (QuotationView's
            // edit buffer) prematurely and race with the snapshot re-upload in commitBqStagedEdits.
        }
    };

    const getQtyForMasterItem = (masterId: string) => {
        const item = activeItemsMap.get(masterId);
        return item ? item.qty : '';
    };

    const openCreateModal = () => {
        setProjectForm({
            projectName: '',
            clientName: '',
            clientContact: '',
            clientAddress: '',
            date: new Date().toISOString().split('T')[0],
            validityPeriod: '30',
        });
        setIsProjectModalOpen(true);
    };

    const openEditModal = () => {
        if (!activeProject) return;
        setProjectForm({
            id: activeProject.id,
            projectName: activeProject.projectName,
            clientName: activeProject.clientName,
            clientContact: activeProject.clientContact || '',
            clientAddress: activeProject.clientAddress || '',
            date: activeProject.date,
            validityPeriod: activeProject.validityPeriod,
        });
        setIsProjectModalOpen(true);
    }

    const handleSaveProject = () => {
        if (!projectForm.projectName) return;

        if (projectForm.id) {
            updateProject(projectForm.id, {
                projectName: projectForm.projectName,
                clientName: projectForm.clientName,
                clientContact: projectForm.clientContact,
                clientAddress: projectForm.clientAddress,
                date: projectForm.date,
                validityPeriod: projectForm.validityPeriod,
            });
        } else {
            const project: Project = {
                id: self.crypto.randomUUID(),
                userId: '', // Will be set by store
                projectName: projectForm.projectName!,
                clientName: projectForm.clientName || '',
                clientContact: projectForm.clientContact || '',
                clientAddress: projectForm.clientAddress || '',
                date: projectForm.date || new Date().toISOString().split('T')[0],
                validityPeriod: projectForm.validityPeriod || '30',
                quoteId: null, // the store gets the number from the DB counter, per version
                versions: [] // Will be handled by store
            };
            addProject(project);
        }
        setIsProjectModalOpen(false);
    };

    const handleCopyVersion = async () => {
        if (!activeProject || !currentVersionId) return;

        // The copy is taken from the SAVED version on the server (createVersion), so unsaved
        // edits (e.g. a new discount or SST) must be saved first or they wouldn't carry over.
        if (hasUnsavedChanges) {
            if (!window.confirm('You have unsaved changes. Save changes first?')) return;
            await saveAllChanges();
        }

        // Always derive the new name from how many versions currently exist, then bump
        // past any collision — regardless of what the source version is named — so
        // duplicating never produces a colliding "Version N" (e.g. two "Version 2"s).
        let counter = activeProject.versions.length + 1;
        while (activeProject.versions.some(v => v.name === `Version ${counter}`)) {
            counter++;
        }
        const newName = `Version ${counter}`;

        const newVersionId = self.crypto.randomUUID();
        createVersion(activeProject.id, currentVersionId, newName, newVersionId);
        // Immediate switch
        setCurrentVersionId(newVersionId);
    };

    const handleRenameVersion = () => {
        if (!activeProject || !currentVersionId) return;
        const currentVer = activeProject.versions.find(v => v.id === currentVersionId);
        if (currentVer) {
            setNewVersionName(currentVer.name);
            setIsRenameVersionModalOpen(true);
        }
    };

    const saveVersionName = () => {
        if (!activeProject || !currentVersionId || !newVersionName.trim()) return;
        updateVersionName(activeProject.id, currentVersionId, newVersionName.trim());
        setIsRenameVersionModalOpen(false);
    };

    const handleDeleteVersion = () => {
        if (!activeProject || !currentVersionId) return;
        deleteVersion(activeProject.id, currentVersionId);
        setIsDeleteVersionModalOpen(false);
    };

    const toggleColumn = (key: keyof typeof visibleColumns) => {
        setVisibleColumns(prev => ({ ...prev, [key]: !prev[key] }));
    };

    // Drag Handlers
    const handleDragStart = (e: React.DragEvent, index: number) => {
        setDraggedIndex(index);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
    };

    const handleDrop = (e: React.DragEvent, dropIndex: number) => {
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === dropIndex) return;
        if (activeProject && currentVersionId) {
            reorderBQItems(activeProject.id, currentVersionId, draggedIndex, dropIndex);
        }
        setDraggedIndex(null);
    };

    const fmtSensitive = (n: number) => {
        if (n === undefined || n === null) return '0';
        return n.toString();
    };

    const contentPadding = !isSidebarOpen ? 'pl-4 md:pl-24 pr-4' : 'px-4';

    // Calculate dynamic table width based on visible columns
    const totalTableWidth = Object.keys(colWidths).reduce((acc, key) => {
        if (bqViewMode === 'catalog' && (key === 'dragHandle' || key === 'isOptional')) return acc;

        if (key === 'dragHandle') return acc + colWidths[key];
        if (visibleColumns[key as keyof typeof visibleColumns]) {
            return acc + colWidths[key];
        }
        return acc;
    }, 0);

    // Column Ordering Config
    const columnOrder: { key: keyof typeof visibleColumns; label: string }[] = [
        { key: 'brand', label: t.brand },
        { key: 'axsku', label: t.axsku },
        { key: 'mpn', label: t.mpn },
        { key: 'group', label: t.group },
        { key: 'category', label: t.category },
        { key: 'item', label: t.item },
        { key: 'description', label: t.description },
        { key: 'uom', label: t.uom },
        { key: 'price', label: 'REX SC (FOB)' },
        { key: 'qty', label: 'Quantity' },
        { key: 'forex', label: t.forex },
        { key: 'sst', label: t.sst },
        { key: 'opta', label: t.opta },
        { key: 'rexScDdp', label: t.rexScDdp },
        { key: 'rexSp', label: t.rexSp },
        { key: 'rexTsc', label: t.rexTsc },
        { key: 'rexTsp', label: t.rexTsp },
        { key: 'rexTrsp', label: t.rexTrsp },
        { key: 'rexGp', label: t.rexGp },
        { key: 'rexGpPercent', label: t.rexGpPercent },
        { key: 'action', label: t.actions },
    ];



    // --- UNIFIED ROW RENDERING LOGIC ---
    const renderTableRows = (items: (MasterItem | BQItem)[], mode: 'catalog' | 'review') => {
        if (items.length === 0) {
            return (
                <tr>
                    <td colSpan={20} className="p-12 text-center text-slate-400 italic">
                        {isCatalogLoading ? 'Loading project data…' : mode === 'catalog' ? 'No items found in catalog.' : 'No items selected. Go to Catalog to add items.'}
                    </td>
                </tr>
            );
        }

        return items.map((item, index) => {
            const isReview = mode === 'review';
            const bqItem = isReview ? (item as BQItem) : null;
            const masterItem = !isReview ? (item as MasterItem) : null;
            const itemId = item.id;

            // Phase 1: Data Independence - Remove Linked Master Item Logic
            // In Review Mode, we strictly use the BQItem snapshot fields.
            // In Catalog Mode, we use the MasterItem fields.

            // Phase 2: Editable Catalog
            // Resolve Display Item:
            // Review: BQItem
            // Catalog: Catalog Source Item (Snapshot) + Staged Edits

            let displayItem: any = item;
            if (!isReview) {
                const master = item as MasterItem;
                const staged = stagedEdits[master.id] || {};

                // SYNC FIX: If item exists in this project (BQItem), use its current fields 
                // as the base instead of the original Master Snapshot.
                const existingBQ = activeItemsMap.get(master.id);
                let baseItem = master;

                if (existingBQ) {
                    baseItem = {
                        ...master,
                        // Sync visual fields from the active BQ item
                        description: existingBQ.description,
                        uom: existingBQ.uom,
                        brand: existingBQ.brand,
                        itemName: existingBQ.itemName,
                        axsku: existingBQ.axsku,
                        mpn: existingBQ.mpn,
                        group: existingBQ.group,
                        category: existingBQ.category,
                        // Pricing? If BQ item has price override, it should show?
                        // Catalog usually shows "Master" price, but if we are "building" for a project,
                        // we probably want to see "Project" price.
                        // However, let's stick to content fields first as requested.
                    };
                }

                displayItem = { ...baseItem, ...staged };
            } else {
                displayItem = item as BQItem;
            }

            // Calculations
            let rowRexScDdp = 0, rowRexSp = 0;
            // Calculations should respect staged edits in Catalog
            rowRexScDdp = getPriceValue(displayItem.rexScDdp);
            rowRexSp = getPriceValue(displayItem.rexSp);



            // Quantity & Pricing
            let currentQty: number | string = '';
            let priceVal = 0;

            if (isReview && bqItem) {
                currentQty = bqItem.qty;
                priceVal = bqItem.rexScFob || 0;
            } else {
                // Catalog uses merged displayItem for pricing, but Qty is lookup
                currentQty = getQtyForMasterItem(item.id) || '';
                priceVal = displayItem.rexScFob || 0;
            }
            const numQty = Number(currentQty) || 0;

            const rowRexTsc = numQty * rowRexScDdp;
            const rowRexTsp = numQty * rowRexSp;

            // TRSP: In Review, use stored Total. In Catalog, calculate.
            // Note: BQItem.total is TRSP. Store calculates it as rexRsp * qty.
            // Catalog: Calculate derived TRSP.
            let rowRexTrsp = 0;
            if (isReview && bqItem) {
                rowRexTrsp = bqItem.total;
            } else {
                rowRexTrsp = numQty * getPriceValue(displayItem.rexRsp);
            }

            const safeDiscount = isNaN(discount) ? 0 : discount;
            const rowDiscount = (totalTRSP > 0 && safeDiscount > 0)
                ? (rowRexTrsp / totalTRSP) * safeDiscount
                : 0;
            const effectiveRowTrsp = Math.max(0, rowRexTrsp - rowDiscount);

            const rowRexGp = effectiveRowTrsp - rowRexTsc;
            const rowRexGpPercent = effectiveRowTrsp ? rowRexGp / effectiveRowTrsp : 0;
            const isOptional = isReview && bqItem ? !!bqItem.isOptional : false;

            // Drag & Select States
            const isDragging = isReview && draggedIndex === index;
            const isSelectedInCatalog = !isReview && numQty > 0;

            return (
                <tr
                    key={itemId}
                    className={`transition-colors group hover:bg-gray-50 dark:hover:bg-slate-700/30 ${(!isReview && stagedEdits[itemId]) ? 'bg-yellow-50/50 dark:bg-yellow-900/10' : ''}`}
                    draggable={isReview}
                    onDragStart={isReview ? (e) => handleDragStart(e, index) : undefined}
                    onDragOver={isReview ? handleDragOver : undefined}
                    onDrop={isReview ? (e) => handleDrop(e, index) : undefined}
                >
                    {/* Drag Handle / Spacer */}
                    {isReview && (
                        <td className="p-2 align-middle text-center sticky left-0 bg-white dark:bg-slate-800 z-10 border-r border-gray-100 dark:border-slate-700/50" style={{ width: colWidths.dragHandle }}>
                            <div className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                                <GripVertical size={16} className="mx-auto" />
                            </div>
                        </td>
                    )}

                    {/* Column A (Brand) */}
                    {visibleColumns.brand && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 truncate p-2">{(bqItem as BQItem)?.brand}</div>
                        ) : (
                            <input tabIndex={1} type="text" value={displayItem.brand || ''} onChange={(e) => handleCatalogEdit(itemId, 'brand', e.target.value)} className="w-full bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs font-normal text-slate-600 dark:text-slate-300 truncate" />
                        )}
                    </td>}

                    {/* Column B (AX SKU) */}
                    {visibleColumns.axsku && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 truncate p-2">{(bqItem as BQItem)?.axsku}</div>
                        ) : (
                            <input tabIndex={1} type="text" value={displayItem.axsku || ''} onChange={(e) => handleCatalogEdit(itemId, 'axsku', e.target.value)} className="w-full bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs font-normal text-slate-600 dark:text-slate-300 truncate" />
                        )}
                    </td>}

                    {/* Column C (MPN) */}
                    {visibleColumns.mpn && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 truncate p-2">{(bqItem as BQItem)?.mpn}</div>
                        ) : (
                            <input tabIndex={1} type="text" value={displayItem.mpn || ''} onChange={(e) => handleCatalogEdit(itemId, 'mpn', e.target.value)} className="w-full bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs font-normal text-slate-600 dark:text-slate-300 truncate" />
                        )}
                    </td>}

                    {/* Column D (Group) */}
                    {visibleColumns.group && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 truncate p-2">{(bqItem as BQItem)?.group}</div>
                        ) : (
                            <input tabIndex={1} type="text" value={displayItem.group || ''} onChange={(e) => handleCatalogEdit(itemId, 'group', e.target.value)} className="w-full bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs font-normal text-slate-600 dark:text-slate-300 truncate" />
                        )}
                    </td>}

                    {/* Category */}
                    {visibleColumns.category && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="truncate text-xs font-normal text-slate-600 dark:text-slate-300 p-2">{bqItem?.category}</div>
                        ) : (
                            <input tabIndex={1} type="text" value={displayItem.category || ''} onChange={(e) => handleCatalogEdit(itemId, 'category', e.target.value)} className="w-full bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs font-normal text-slate-600 dark:text-slate-300 truncate" />
                        )}
                    </td>}

                    {/* Item Name */}
                    {visibleColumns.item && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="font-medium text-sm text-slate-900 dark:text-white truncate p-2">{bqItem?.itemName}</div>
                        ) : (
                            <input tabIndex={1} type="text" value={displayItem.itemName || ''} onChange={(e) => handleCatalogEdit(itemId, 'itemName', e.target.value)} className="w-full bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all font-medium text-sm text-slate-900 dark:text-white truncate" />
                        )}
                    </td>}


                    {/* Description */}
                    {visibleColumns.description && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 truncate p-2">{bqItem?.description}</div>
                        ) : (
                            <div className="flex items-center gap-1 p-1">
                                <div className="flex-1 text-xs font-normal text-slate-600 dark:text-slate-300 truncate px-2 py-1.5 bg-transparent border border-transparent rounded">
                                    {displayItem.description || ''}
                                </div>
                                <button
                                    onClick={() => openDescriptionModal(itemId, displayItem.description || '', 'description')}
                                    className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded transition-colors"
                                    title="Edit Description"
                                >
                                    <Edit2 size={14} />
                                </button>
                            </div>
                        )}
                    </td>}


                    {/* UOM */}
                    {visibleColumns.uom && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 text-center p-2">{bqItem?.uom}</div>
                        ) : (
                            <input tabIndex={1} type="text" value={displayItem.uom || ''} onChange={(e) => handleCatalogEdit(itemId, 'uom', e.target.value)} className="w-full text-center bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all font-normal text-xs text-slate-600 dark:text-slate-300" />
                        )}
                    </td>}

                    {/* Price (REX SC FOB) */}
                    {visibleColumns.price && <td className="p-1 align-top">
                        {isReview ? (
                            <div className="text-sm font-normal text-slate-900 dark:text-white text-right p-2">{formatNumber(priceVal)}</div>
                        ) : (
                            <FormattedNumberInput
                                tabIndex={1}
                                value={priceVal}
                                onChange={(val) => handleCatalogEdit(itemId, 'rexScFob', val)} // Editing FOB triggers calc
                                className="w-full text-right bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all font-normal text-sm text-slate-900 dark:text-white"
                            />
                        )}
                    </td>}

                    {/* Qty (Quantity) - Review: Editable (user request ambiguous, but usually Qty is the ONLY thing editable in a locked BOQ). Catalog: Editable. */}
                    {visibleColumns.qty && <td className="p-1 align-top">
                        <FormattedNumberInput
                            min={0}
                            placeholder="0"
                            value={Number(currentQty) || 0}
                            onChange={(val) => {
                                const safeVal = Math.max(0, val);
                                if (isReview) {
                                    updateBQItem(itemId, 'qty', safeVal);
                                } else {
                                    handleCatalogQtyChange(itemId, safeVal.toString());
                                }
                            }}
                            className={`w-full text-center rounded-lg border focus:ring-2 focus:outline-none p-1 transition-all text-sm font-bold ${isReview
                                ? 'bg-gray-50 dark:bg-slate-700/50 border-gray-200 dark:border-slate-600 text-slate-900 dark:text-white focus:border-primary-500'
                                : isSelectedInCatalog
                                    ? 'border-primary-500 ring-2 ring-primary-100 dark:ring-primary-900/30 bg-white dark:bg-slate-800 text-primary-600'
                                    : 'border-gray-200 dark:border-slate-600 bg-gray-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:border-primary-500'
                                }`}
                        />
                    </td>}

                    {/* Forex */}
                    {visibleColumns.forex && <td className="p-1 align-middle">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 text-right p-2">{fmtSensitive((bqItem as BQItem)?.forex || 0)}</div>
                        ) : (
                            <FormattedNumberInput tabIndex={1} value={displayItem.forex} onChange={(val) => handleCatalogEdit(itemId, 'forex', val)} className="w-full text-right bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs text-slate-600 dark:text-slate-300" />
                        )}
                    </td>}

                    {/* SST */}
                    {visibleColumns.sst && <td className="p-1 align-middle">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 text-right p-2">{fmtSensitive((bqItem as BQItem)?.sst || 0)}</div>
                        ) : (
                            <FormattedNumberInput tabIndex={1} value={displayItem.sst} onChange={(val) => handleCatalogEdit(itemId, 'sst', val)} className="w-full text-right bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs text-slate-600 dark:text-slate-300" />
                        )}
                    </td>}

                    {/* OPTA */}
                    {visibleColumns.opta && <td className="p-1 align-middle">
                        {isReview ? (
                            <div className="text-xs font-normal text-slate-600 dark:text-slate-300 text-right p-2">{fmtSensitive((bqItem as BQItem)?.opta || 0)}</div>
                        ) : (
                            <FormattedNumberInput tabIndex={1} value={displayItem.opta} onChange={(val) => handleCatalogEdit(itemId, 'opta', val)} className="w-full text-right bg-transparent p-2 rounded border border-transparent hover:border-gray-200 dark:hover:border-slate-600 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all text-xs text-slate-600 dark:text-slate-300" />
                        )}
                    </td>}

                    {/* REX SC DDP */}
                    {visibleColumns.rexScDdp && <td className="p-1 align-top">
                        {isReview ? (
                            <SmartPriceCell
                                field={getPriceField(displayItem.rexScDdp)}
                                strategies={DDP_STRATEGIES}
                                onChange={(updates) => updateBQItem(itemId, 'rexScDdp', { ...getPriceField(displayItem.rexScDdp), ...updates })}
                                disabled={true}
                            // Review mode likely shouldn't edit DDP directly unless intended. 
                            // Assuming yes for dynamic pricing within quote.
                            />
                        ) : (
                            <SmartPriceCell
                                field={getPriceField(displayItem.rexScDdp)}
                                strategies={DDP_STRATEGIES}
                                onChange={(updates) => handleCatalogEdit(itemId, 'rexScDdp', { ...getPriceField(displayItem.rexScDdp), ...updates })}
                            />
                        )}

                    </td>}

                    {/* REX SP */}
                    {visibleColumns.rexSp && <td className="p-1 align-top">
                        <SmartPriceCell
                            field={getPriceField(displayItem.rexSp)}
                            strategies={SP_STRATEGIES}
                            onChange={(updates) => isReview
                                ? updateBQItem(itemId, 'rexSp', { ...getPriceField(displayItem.rexSp), ...updates })
                                : handleCatalogEdit(itemId, 'rexSp', { ...getPriceField(displayItem.rexSp), ...updates })
                            }
                            disabled={isReview}
                        />
                    </td>}

                    {/* REX RSP - Placeholder */}
                    {visibleColumns.rexRsp && <td className="p-1 align-top">
                        <SmartPriceCell
                            field={getPriceField(displayItem.rexRsp)}
                            strategies={RSP_STRATEGIES}
                            onChange={(updates) => isReview
                                ? updateBQItem(itemId, 'rexRsp', { ...getPriceField(displayItem.rexRsp), ...updates })
                                : handleCatalogEdit(itemId, 'rexRsp', { ...getPriceField(displayItem.rexRsp), ...updates })
                            }
                            disabled={isReview}
                        />
                    </td>}

                    {/* Calculated Columns */}
                    {visibleColumns.rexTsc && <td className="p-1 align-middle text-right text-slate-500 font-normal text-sm">{formatNumber(rowRexTsc)}</td>}
                    {visibleColumns.rexTsp && <td className="p-1 align-middle text-right text-slate-500 font-normal text-sm">{formatNumber(rowRexTsp)}</td>}
                    {visibleColumns.rexTrsp && <td className="p-1 align-middle text-right text-slate-500 font-bold text-sm">{formatNumber(rowRexTrsp)}</td>}
                    {visibleColumns.rexGp && <td className="p-1 align-middle text-right text-slate-500 font-normal text-sm">{formatNumber(rowRexGp)}</td>}
                    {visibleColumns.rexGpPercent && <td className="p-1 align-middle text-right text-slate-500 font-normal text-sm">{formatPercent(rowRexGpPercent)}</td>}

                    {/* Optional */}
                    {visibleColumns.isOptional && isReview && <td className="p-1 align-middle text-center">
                        <input
                            type="checkbox"
                            checked={isOptional}
                            onChange={(e) => updateBQItem(itemId, 'isOptional', e.target.checked)}
                            className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500 cursor-pointer"
                        />
                    </td>}

                    {/* Action */}
                    {visibleColumns.action && <td className="p-1 align-top text-center">
                        {isReview && (
                            <button
                                onClick={() => removeBQItem(itemId)}
                                className="text-slate-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                            >
                                <Trash2 size={16} />
                            </button>
                        )}
                    </td>}
                </tr>
            );
        });
    };

    // Reusable Project Modal Component
    const renderProjectModal = () => {
        if (!isProjectModalOpen) return null;
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-fade-in flex flex-col max-h-[90vh]">
                    <div className="p-6 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center">
                        <h3 className="text-xl font-bold text-slate-900 dark:text-white">{projectForm.id ? t.updateProject : t.createProject}</h3>
                        <button onClick={() => setIsProjectModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                            <X size={24} />
                        </button>
                    </div>
                    <div className="p-6 space-y-4 overflow-y-auto">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.projectName}</label>
                            <input type="text" value={projectForm.projectName} onChange={(e) => setProjectForm({ ...projectForm, projectName: e.target.value })} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" autoFocus />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.clientName}</label>
                                <input type="text" value={projectForm.clientName} onChange={(e) => setProjectForm({ ...projectForm, clientName: e.target.value })} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.clientContact}</label>
                                <input type="text" value={projectForm.clientContact} onChange={(e) => setProjectForm({ ...projectForm, clientContact: e.target.value })} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.clientAddress}</label>
                            <textarea
                                rows={3}
                                value={projectForm.clientAddress}
                                onChange={(e) => setProjectForm({ ...projectForm, clientAddress: e.target.value })}
                                className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white resize-none"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.date}</label>
                                <input type="date" value={projectForm.date} onChange={(e) => setProjectForm({ ...projectForm, date: e.target.value })} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.validityPeriod}</label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        value={projectForm.validityPeriod}
                                        onChange={(e) => setProjectForm({ ...projectForm, validityPeriod: e.target.value })}
                                        className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg pl-4 pr-12 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white"
                                        placeholder="30"
                                    />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-400">Days</span>
                                </div>
                            </div>
                        </div>
                        {(() => {
                            // Days left = (date + validity) − today, in local calendar days.
                            const [y, m, d] = (projectForm.date || '').slice(0, 10).split('-').map(Number);
                            const validity = Number(projectForm.validityPeriod);
                            if (!y || !m || !d || !(validity > 0)) return null;
                            const today = new Date(); today.setHours(0, 0, 0, 0);
                            const left = Math.round((new Date(y, m - 1, d + validity).getTime() - today.getTime()) / 86400000);
                            return left >= 1 ? (
                                <div className="flex items-center gap-2 text-sm font-medium text-green-600 dark:text-green-400">
                                    <CheckCircle size={18} /> Validity days remaining: {left}
                                </div>
                            ) : (
                                <div className="flex items-center gap-2 text-sm font-medium text-red-600 dark:text-red-400">
                                    <XCircle size={18} /> Not valid
                                </div>
                            );
                        })()}
                    </div>
                    <div className="p-6 bg-gray-50 dark:bg-slate-700/30 flex justify-end gap-3 shrink-0">
                        <button onClick={() => setIsProjectModalOpen(false)} className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-600 rounded-lg transition-colors">Cancel</button>
                        <button onClick={handleSaveProject} className="px-6 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-medium shadow-lg shadow-primary-500/30 transition-colors">
                            {projectForm.id ? t.updateProject : 'Create'}
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // Reusable Table Header for both Catalog and Review
    const renderTableHeader = () => (
        <thead className="sticky top-0 bg-gray-50 dark:bg-slate-700/90 backdrop-blur-sm z-10">
            <tr className="text-slate-600 dark:text-slate-300 text-sm border-b border-gray-100 dark:border-slate-700">
                {/* Drag Handle Column / Spacer */}
                {bqViewMode === 'review' && (
                    <th className="p-4 w-10 sticky left-0 z-20 bg-gray-50 dark:bg-slate-700/90 border-r border-gray-100 dark:border-slate-700/50" style={{ width: colWidths.dragHandle }}></th>
                )}

                {visibleColumns.brand && <th className="relative p-4 font-semibold select-none" style={{ width: colWidths.brand }}>
                    {t.brand}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'brand')} />
                </th>}
                {visibleColumns.axsku && <th className="relative p-4 font-semibold select-none" style={{ width: colWidths.axsku }}>
                    {t.axsku}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'axsku')} />
                </th>}
                {visibleColumns.mpn && <th className="relative p-4 font-semibold select-none" style={{ width: colWidths.mpn }}>
                    {t.mpn}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'mpn')} />
                </th>}
                {visibleColumns.group && <th className="relative p-4 font-semibold select-none" style={{ width: colWidths.group }}>
                    {t.group}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'group')} />
                </th>}

                {visibleColumns.category && <th className="relative p-4 font-semibold select-none" style={{ width: colWidths.category }}>

                    {t.category}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'category')} />
                </th>}
                {visibleColumns.item && <th className="relative p-4 font-semibold select-none" style={{ width: colWidths.item }}>
                    {t.item}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'item')} />
                </th>}
                {visibleColumns.description && <th className="relative p-4 font-semibold select-none" style={{ width: colWidths.description }}>
                    {t.description}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'description')} />
                </th>}
                {visibleColumns.uom && <th className="relative p-4 text-center font-semibold select-none" style={{ width: colWidths.uom }}>
                    {t.uom}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'uom')} />
                </th>}
                {visibleColumns.price && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.price }}>
                    REX SC (FOB)
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'price')} />
                </th>}
                {visibleColumns.qty && <th className="relative p-4 text-center font-semibold select-none" style={{ width: colWidths.qty }}>
                    <div className="flex items-center justify-center gap-1">
                        Quantity
                        {bqViewMode === 'catalog' && (
                            <button
                                onClick={() => {
                                    if (quantityFilterMode === 'all') setQuantityFilterMode('nonzero');
                                    else if (quantityFilterMode === 'nonzero') setQuantityFilterMode('zero');
                                    else setQuantityFilterMode('all');
                                }}
                                className={`p-1 rounded transition-colors ${quantityFilterMode === 'nonzero' ? 'bg-primary-50 text-primary-600' :
                                    quantityFilterMode === 'zero' ? 'bg-slate-100 text-slate-600' :
                                        'text-slate-400 hover:text-slate-600'
                                    }`}
                                title={
                                    quantityFilterMode === 'all' ? "Filter: All Items" :
                                        quantityFilterMode === 'nonzero' ? "Filter: Added Items (>0)" :
                                            "Filter: Unadded Items (0)"
                                }
                            >
                                {quantityFilterMode === 'all' && <ListFilter size={14} />}
                                {quantityFilterMode === 'nonzero' && <Filter size={14} fill="currentColor" />}
                                {quantityFilterMode === 'zero' && <Filter size={14} />}
                            </button>
                        )}
                    </div>
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'qty')} />
                </th>}
                {visibleColumns.forex && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.forex }}>
                    {t.forex}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'forex')} />
                </th>}
                {visibleColumns.sst && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.sst }}>
                    {t.sst}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'sst')} />
                </th>}
                {visibleColumns.opta && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.opta }}>
                    {t.opta}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'opta')} />
                </th>}

                {visibleColumns.rexScDdp && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexScDdp }}>
                    {t.rexScDdp}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexScDdp')} />
                </th>}
                {visibleColumns.rexSp && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexSp }}>
                    {t.rexSp}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexSp')} />
                </th>}
                {visibleColumns.rexRsp && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexRsp }}>
                    {t.rexRsp}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexRsp')} />
                </th>}

                {/* Calculated Columns */}
                {visibleColumns.rexTsc && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexTsc }}>
                    {t.rexTsc}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexTsc')} />
                </th>}
                {visibleColumns.rexTsp && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexTsp }}>
                    {t.rexTsp}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexTsp')} />
                </th>}
                {visibleColumns.rexTrsp && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexTrsp }}>
                    {t.rexTrsp}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexTrsp')} />
                </th>}
                {visibleColumns.rexGp && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexGp }}>
                    {t.rexGp}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexGp')} />
                </th>}
                {visibleColumns.rexGpPercent && <th className="relative p-4 text-right font-semibold select-none" style={{ width: colWidths.rexGpPercent }}>
                    {t.rexGpPercent}
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'rexGpPercent')} />
                </th>}

                {visibleColumns.isOptional && bqViewMode === 'review' && <th className="relative p-4 text-center font-semibold select-none" style={{ width: colWidths.isOptional }}>
                    Opt.
                    <div className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-400 z-10" onMouseDown={(e) => startResize(e, 'isOptional')} />
                </th>}

                {visibleColumns.action && <th className="relative p-4 select-none" style={{ width: colWidths.action }}>

                </th>}
            </tr>
        </thead>
    );

    // --- Views ---

    if (!currentProjectId) {
        // === PROJECT LIST VIEW (Unchanged) ===
        return (
            <div className={`space-y-6 animate-fade-in pb-20 transition-all duration-300 ${contentPadding}`}>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-1">{t.projects}</h1>
                        <p className="text-slate-500 dark:text-slate-400 text-sm">Manage your quotations and projects</p>
                    </div>
                    <button
                        onClick={openCreateModal}
                        className="w-10 h-10 flex items-center justify-center bg-primary-500 hover:bg-primary-600 text-white rounded-lg shadow-lg shadow-primary-500/30 transition-colors"
                        title={t.addProject}
                    >
                        <Plus size={20} />
                    </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            value={projectSearchQuery}
                            onChange={(e) => setProjectSearchQuery(e.target.value)}
                            placeholder={t.searchProjects}
                            className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white"
                        />
                    </div>
                    <div className="relative min-w-[180px]">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                            <ArrowUpDown size={16} />
                        </div>
                        <select
                            value={`${sortConfig.key}-${sortConfig.direction}`}
                            onChange={(e) => {
                                const [key, direction] = e.target.value.split('-');
                                setSortConfig({ key: key as SortKey, direction: direction as SortDirection });
                            }}
                            className="w-full pl-10 pr-8 py-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white appearance-none cursor-pointer"
                        >
                            <option value="date-desc">Newest Date First</option>
                            <option value="date-asc">Oldest Date First</option>
                            <option value="validityPeriod-desc">Longest Validity</option>
                            <option value="validityPeriod-asc">Shortest Validity</option>
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                    </div>
                </div>

                {projectsLoadError && (
                    <div className="flex items-center justify-between gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">
                        <span>{projectsLoadError}</span>
                        <button onClick={retryFetchProjects} className="px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 font-medium">Retry</button>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {filteredProjects.map(project => (
                        <div
                            key={project.id}
                            onClick={() => {
                                setCurrentProjectId(project.id);
                                // Default to Catalog View when opening a project
                                setBqViewMode('catalog');
                                if (project.versions.length > 0) {
                                    // Auto-select latest version
                                    setCurrentVersionId(project.versions[project.versions.length - 1].id);
                                }
                            }}
                            className="group bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-slate-700 hover:shadow-md hover:border-primary-200 dark:hover:border-primary-800 transition-all cursor-pointer relative overflow-hidden"
                        >
                            <div className="flex justify-between items-start mb-4">
                                <div className="p-3 bg-primary-50 dark:bg-primary-900/20 text-primary-600 rounded-xl">
                                    <FileText size={24} />
                                </div>
                                <div className="flex gap-1 z-10">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); duplicateProject(project.id); }}
                                        className="p-2 text-slate-400 hover:text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg transition-colors"
                                        title="Duplicate Project"
                                    >
                                        <Copy size={18} />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); setDeleteConfirmationId(project.id); }}
                                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-1 group-hover:text-primary-600 transition-colors">{project.projectName}</h3>
                            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 mb-4">
                                <User size={14} /> {project.clientName}
                            </div>

                            <div className="grid grid-cols-2 gap-4 border-t border-gray-100 dark:border-slate-700 pt-4 mt-2">
                                <div>
                                    <p className="text-xs text-slate-400 mb-1">{t.date}</p>
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                        <Calendar size={12} /> {project.date}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400 mb-1">{t.validityPeriod}</p>
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                        <Clock size={12} /> {project.validityPeriod} Days
                                    </p>
                                </div>
                            </div>
                        </div>
                    ))}
                    {filteredProjects.length === 0 && (
                        <div className="col-span-full flex flex-col items-center justify-center py-20 text-center text-slate-400 dark:text-slate-500">
                            <FolderPlus size={48} className="mb-4 opacity-50" />
                            <p>No projects found. Create one to get started.</p>
                        </div>
                    )}
                </div>

                {renderProjectModal()}

                {/* Delete Confirmation Modal (Project) */}
                {deleteConfirmationId && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
                        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-sm p-6 transform transition-all scale-100">
                            <div className="flex flex-col items-center text-center mb-6">
                                <div className="w-12 h-12 bg-red-100 dark:bg-red-900/20 text-red-500 rounded-full flex items-center justify-center mb-4">
                                    <AlertTriangle size={24} />
                                </div>
                                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Delete Project?</h3>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Are you sure you want to delete this project? This action cannot be undone.
                                </p>
                            </div>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setDeleteConfirmationId(null)}
                                    className="flex-1 px-4 py-2.5 bg-gray-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium rounded-xl hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={() => { deleteProject(deleteConfirmationId); setDeleteConfirmationId(null); }}
                                    className="flex-1 px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white font-medium rounded-xl shadow-lg shadow-red-500/30 transition-colors"
                                >
                                    Delete
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // === PROJECT BUILDER VIEW ===
    return (
        <div className="space-y-6 animate-fade-in pb-12 relative flex flex-col h-[calc(100vh-3.5rem)]">

            {/* Header Bar */}
            <div className={`transition-all duration-300 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shrink-0 ${contentPadding}`}>
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => {
                                setCurrentProjectId(null);
                                setCurrentVersionId(null);
                            }}
                            className="p-2 rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-white dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors"
                            title={t.backToProjects}
                        >
                            <ArrowLeft size={20} />
                        </button>
                        <div className="flex items-baseline gap-4">
                            <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{activeProject?.projectName || 'Untitled Project'}</h1>
                            <button
                                onClick={openEditModal}
                                className="text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300 font-medium flex items-center gap-1 transition-colors text-sm"
                            >
                                <User size={14} /> {activeProject?.clientName || 'Add Client'} <Edit2 size={12} className="ml-0.5" />
                            </button>
                        </div>
                    </div>

                    {/* Version Control Bar - Moved below title */}
                    <div className="flex items-center gap-2 pl-14">
                        <div className="relative">
                            <select
                                value={currentVersionId || ''}
                                onChange={(e) => setCurrentVersionId(e.target.value)}
                                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs rounded-lg pl-2 pr-7 py-1.5 focus:ring-2 focus:ring-primary-500 focus:outline-none appearance-none font-medium min-w-[120px]"
                            >
                                {activeProject?.versions.map(v => (
                                    <option key={v.id} value={v.id}>{v.name}</option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                        </div>

                        <button
                            onClick={handleRenameVersion}
                            className="w-8 h-8 flex items-center justify-center bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
                            title="Rename Version"
                        >
                            <Edit2 size={14} />
                        </button>

                        <button
                            onClick={handleCopyVersion}
                            className="w-8 h-8 flex items-center justify-center bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
                            title="Duplicate Version"
                        >
                            <Copy size={14} />
                        </button>

                        <button
                            onClick={() => setIsDeleteVersionModalOpen(true)}
                            disabled={activeProject && activeProject.versions.length <= 1}
                            className={`w-8 h-8 flex items-center justify-center bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-600 transition-colors ${activeProject && activeProject.versions.length <= 1
                                ? 'opacity-50 cursor-not-allowed pointer-events-none text-slate-400'
                                : 'text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20'
                                }`}
                            title={activeProject && activeProject.versions.length <= 1 ? "Projects must have at least one version" : "Delete Version"}
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                </div>

                {/* Toggle View & Custom Item Actions */}
                <div className="flex gap-2 items-center w-full xl:w-auto self-end xl:self-center">

                    {/* Search & Category Filter: shared by Catalog (filters the catalog list)
                        and Review (filters the added line items) */}
                    <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder="Search..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-40 xl:w-64 pl-9 pr-4 py-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white transition-all"
                        />
                    </div>

                    {/* Sort - Catalog only (Review keeps its drag-and-drop order) */}
                    {bqViewMode === 'catalog' && <SortLevelsButton sortConfig={catalogSort} setSortConfig={setCatalogSort} />}

                    <div className="relative">
                        <button
                            onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                            className={`w-10 h-10 flex items-center justify-center border hover:bg-gray-50 dark:hover:bg-slate-700 rounded-lg transition-colors ${selectedCategory !== 'All'
                                ? 'bg-primary-50 text-primary-600 border-primary-200 dark:bg-primary-900/30 dark:border-primary-800 dark:text-primary-400'
                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-gray-200 dark:border-slate-600'}`}
                            title="Filter Category"
                        >
                            <Filter size={20} />
                        </button>
                        {showCategoryDropdown && (
                            <>
                                <div className="fixed inset-0 z-10 cursor-default" onClick={() => setShowCategoryDropdown(false)} />
                                <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-gray-100 dark:border-slate-600 z-20 p-2 grid grid-cols-1 gap-1 max-h-[300px] overflow-y-auto">
                                    {categories.map((cat) => (
                                        <button
                                            key={cat}
                                            onClick={() => handleCategorySelect(cat)}
                                            className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors ${selectedCategory === cat
                                                ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/20 dark:text-primary-400'
                                                : 'text-slate-500 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-700'}`}
                                        >
                                            <span className="truncate font-medium">{cat}</span>
                                            {selectedCategory === cat && <CheckSquare size={14} />}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                    {/* Save Button - shared by Catalog and Review; gated on the global
                        hasUnsavedChanges so a qty-only edit in either tab enables it */}
                    <button
                        onClick={commitCatalogChanges}
                        disabled={!hasUnsavedChanges}
                        className={`w-10 h-10 flex items-center justify-center rounded-lg border transition-all ${hasUnsavedChanges
                            ? 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 border-green-200 dark:border-green-800 hover:bg-green-100 dark:hover:bg-green-900/50 shadow-sm'
                            : 'bg-white dark:bg-slate-800 text-gray-300 dark:text-gray-600 border-gray-200 dark:border-slate-700 cursor-not-allowed opacity-60'
                            }`}
                        title="Save Changes"
                    >
                        <Save size={20} />
                    </button>

                    {/* Refresh Button - pulls this project's latest server data, every version
                        (not just the one being viewed). Disabled while there are unsaved
                        changes so it can't silently discard them. */}
                    <button
                        onClick={() => refreshCurrentProject()}
                        disabled={hasUnsavedChanges}
                        className={`w-10 h-10 flex items-center justify-center rounded-lg border transition-colors ${hasUnsavedChanges
                            ? 'bg-white dark:bg-slate-800 text-gray-300 dark:text-gray-600 border-gray-200 dark:border-slate-700 cursor-not-allowed opacity-60'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700'
                            }`}
                        title={hasUnsavedChanges ? "Save or discard changes before refreshing" : "Refresh all versions from server"}
                    >
                        <RefreshCw size={20} />
                    </button>

                    {/* Columns Button - Shared for both views */}
                    <div className="relative">
                        <button
                            onClick={() => setShowColumnDropdown(!showColumnDropdown)}
                            className="w-10 h-10 flex items-center justify-center bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg transition-colors"
                            title={t.columns}
                        >
                            <LayoutTemplate size={20} />
                        </button>
                        {showColumnDropdown && (
                            <>
                                <div className="fixed inset-0 z-10 cursor-default" onClick={() => setShowColumnDropdown(false)} />
                                <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-gray-100 dark:border-slate-600 z-20 p-2 grid grid-cols-1 gap-1 max-h-[300px] overflow-y-auto">
                                    {columnOrder.map((col) => (
                                        <button
                                            key={col.key}
                                            onClick={() => toggleColumn(col.key)}
                                            className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors ${visibleColumns[col.key] ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/20 dark:text-primary-400' : 'text-slate-500 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-700'}`}
                                        >
                                            <span className="truncate mr-2 font-medium">{col.label}</span>
                                            {visibleColumns[col.key] ? <Eye size={14} /> : <EyeOff size={14} className="opacity-50" />}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                    <div className="flex p-1 bg-gray-100 dark:bg-slate-700 rounded-lg border border-gray-200 dark:border-slate-600">
                        <button
                            onClick={() => setBqViewMode('catalog')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${bqViewMode === 'catalog'
                                ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-sm'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                                }`}
                        >
                            <Layers size={16} />
                            Catalog
                        </button>
                        <button
                            onClick={() => setBqViewMode('review')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${bqViewMode === 'review'
                                ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-sm'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                                }`}
                        >
                            <CheckSquare size={16} />
                            Review ({activeItems.length})
                        </button>
                    </div>

                    {/* Add Custom BQ Item Button */}
                    {activeProject && currentVersionId && (
                        <button
                            onClick={openCustomItemModal}
                            className="w-10 h-10 flex items-center justify-center bg-primary-500 hover:bg-primary-600 text-white rounded-lg shadow-lg shadow-primary-500/30 transition-colors"
                            title="Add Custom Item to this BQ"
                        >
                            <Plus size={20} />
                        </button>
                    )}
                </div>
            </div>

            {/* --- View Content --- */}
            <div className="flex-1 overflow-hidden flex flex-col relative mx-0 md:mx-4">

                {/* === CATALOG VIEW === */}
                {bqViewMode === 'catalog' && (
                    <div className="flex flex-col h-full bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden">
                        {/* Catalog Toolbar REMOVED */}

                        {/* Catalog Table */}
                        <div ref={headerRef} className="overflow-hidden border-b border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-700/90 backdrop-blur-sm z-10">
                            <table className="text-left border-collapse table-fixed bg-gray-50 dark:bg-slate-700/90" style={{ width: totalTableWidth + 'px', minWidth: '100%' }}>
                                <colgroup>
                                    {visibleColumns.brand && <col style={{ width: colWidths.brand }} />}
                                    {visibleColumns.axsku && <col style={{ width: colWidths.axsku }} />}
                                    {visibleColumns.mpn && <col style={{ width: colWidths.mpn }} />}
                                    {visibleColumns.group && <col style={{ width: colWidths.group }} />}
                                    {visibleColumns.category && <col style={{ width: colWidths.category }} />}
                                    {visibleColumns.item && <col style={{ width: colWidths.item }} />}
                                    {visibleColumns.description && <col style={{ width: colWidths.description }} />}
                                    {visibleColumns.uom && <col style={{ width: colWidths.uom }} />}
                                    {visibleColumns.price && <col style={{ width: colWidths.price }} />}
                                    {visibleColumns.qty && <col style={{ width: colWidths.qty }} />}
                                    {visibleColumns.forex && <col style={{ width: colWidths.forex }} />}
                                    {visibleColumns.sst && <col style={{ width: colWidths.sst }} />}
                                    {visibleColumns.opta && <col style={{ width: colWidths.opta }} />}
                                    {visibleColumns.rexScDdp && <col style={{ width: colWidths.rexScDdp }} />}
                                    {visibleColumns.rexSp && <col style={{ width: colWidths.rexSp }} />}
                                    {visibleColumns.rexRsp && <col style={{ width: colWidths.rexRsp }} />}
                                    {visibleColumns.rexTsc && <col style={{ width: colWidths.rexTsc }} />}
                                    {visibleColumns.rexTsp && <col style={{ width: colWidths.rexTsp }} />}
                                    {visibleColumns.rexTrsp && <col style={{ width: colWidths.rexTrsp }} />}
                                    {visibleColumns.rexGp && <col style={{ width: colWidths.rexGp }} />}
                                    {visibleColumns.rexGpPercent && <col style={{ width: colWidths.rexGpPercent }} />}
                                    {visibleColumns.action && <col style={{ width: colWidths.action }} />}
                                </colgroup>
                                {renderTableHeader()}
                            </table>
                        </div>

                        <div
                            ref={bodyRef}
                            onScroll={(e) => {
                                if (headerRef.current) {
                                    headerRef.current.scrollLeft = (e.target as HTMLDivElement).scrollLeft;
                                }
                            }}
                            className="flex-1 overflow-auto [&::-webkit-scrollbar-corner]:bg-transparent"
                        >
                            <table className="text-left border-collapse table-fixed" style={{ width: totalTableWidth + 'px', minWidth: '100%' }}>
                                <colgroup>
                                    {visibleColumns.brand && <col style={{ width: colWidths.brand }} />}
                                    {visibleColumns.axsku && <col style={{ width: colWidths.axsku }} />}
                                    {visibleColumns.mpn && <col style={{ width: colWidths.mpn }} />}
                                    {visibleColumns.group && <col style={{ width: colWidths.group }} />}
                                    {visibleColumns.category && <col style={{ width: colWidths.category }} />}
                                    {visibleColumns.item && <col style={{ width: colWidths.item }} />}
                                    {visibleColumns.description && <col style={{ width: colWidths.description }} />}
                                    {visibleColumns.uom && <col style={{ width: colWidths.uom }} />}
                                    {visibleColumns.price && <col style={{ width: colWidths.price }} />}
                                    {visibleColumns.qty && <col style={{ width: colWidths.qty }} />}
                                    {visibleColumns.forex && <col style={{ width: colWidths.forex }} />}
                                    {visibleColumns.sst && <col style={{ width: colWidths.sst }} />}
                                    {visibleColumns.opta && <col style={{ width: colWidths.opta }} />}
                                    {visibleColumns.rexScDdp && <col style={{ width: colWidths.rexScDdp }} />}
                                    {visibleColumns.rexSp && <col style={{ width: colWidths.rexSp }} />}
                                    {visibleColumns.rexRsp && <col style={{ width: colWidths.rexRsp }} />}
                                    {visibleColumns.rexTsc && <col style={{ width: colWidths.rexTsc }} />}
                                    {visibleColumns.rexTsp && <col style={{ width: colWidths.rexTsp }} />}
                                    {visibleColumns.rexTrsp && <col style={{ width: colWidths.rexTrsp }} />}
                                    {visibleColumns.rexGp && <col style={{ width: colWidths.rexGp }} />}
                                    {visibleColumns.rexGpPercent && <col style={{ width: colWidths.rexGpPercent }} />}
                                    {visibleColumns.action && <col style={{ width: colWidths.action }} />}
                                </colgroup>
                                <tbody className="divide-y divide-gray-100 dark:divide-slate-700 text-sm">
                                    {renderTableRows(paginatedItems, 'catalog')}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Footer */}
                        <div className="p-4 border-t border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-700/20 flex items-center justify-between gap-4 shrink-0">
                            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                                <span className="hidden sm:inline">Rows per page:</span>
                                <span className="sm:hidden">Rows:</span>
                                <select
                                    value={itemsPerPage}
                                    onChange={(e) => setItemsPerPage(Number(e.target.value))}
                                    className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded px-2 py-1 focus:ring-1 focus:ring-primary-500 focus:outline-none"
                                >
                                    {[10, 20, 50, 100, 500, 1000].map((num) => (
                                        <option key={num} value={num}>{num}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex items-center gap-4">
                                <span className="text-sm text-slate-600 dark:text-slate-400">
                                    Page {currentPage} of {totalPages || 1}
                                </span>
                                <div className="flex items-center gap-1">
                                    <button onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage === 1} className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300 transition-colors">
                                        <ChevronLeft size={18} />
                                    </button>
                                    <button onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage === totalPages || totalPages === 0} className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300 transition-colors">
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* === REVIEW VIEW === */}
                {/* === REVIEW VIEW === */}
                {bqViewMode === 'review' && (
                    <div className="flex flex-col h-full bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden">

                        <div ref={headerRef} className="overflow-hidden border-b border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-700/90 backdrop-blur-sm z-10">
                            <table className="text-left border-collapse table-fixed bg-gray-50 dark:bg-slate-700/90" style={{ width: totalTableWidth + 'px', minWidth: '100%' }}>
                                {renderTableHeader()}
                            </table>
                        </div>

                        <div
                            ref={bodyRef}
                            onScroll={(e) => {
                                if (headerRef.current) {
                                    headerRef.current.scrollLeft = (e.target as HTMLDivElement).scrollLeft;
                                }
                            }}
                            className="flex-1 overflow-auto [&::-webkit-scrollbar-corner]:bg-transparent"
                        >
                            <table className="text-left border-collapse table-fixed" style={{ width: totalTableWidth + 'px', minWidth: '100%' }}>
                                <colgroup>
                                    {bqViewMode === 'review' && <col style={{ width: colWidths.dragHandle }} />}
                                    {visibleColumns.brand && <col style={{ width: colWidths.brand }} />}
                                    {visibleColumns.axsku && <col style={{ width: colWidths.axsku }} />}
                                    {visibleColumns.mpn && <col style={{ width: colWidths.mpn }} />}
                                    {visibleColumns.group && <col style={{ width: colWidths.group }} />}
                                    {visibleColumns.category && <col style={{ width: colWidths.category }} />}
                                    {visibleColumns.item && <col style={{ width: colWidths.item }} />}
                                    {visibleColumns.description && <col style={{ width: colWidths.description }} />}
                                    {visibleColumns.uom && <col style={{ width: colWidths.uom }} />}
                                    {visibleColumns.price && <col style={{ width: colWidths.price }} />}
                                    {visibleColumns.qty && <col style={{ width: colWidths.qty }} />}
                                    {visibleColumns.forex && <col style={{ width: colWidths.forex }} />}
                                    {visibleColumns.sst && <col style={{ width: colWidths.sst }} />}
                                    {visibleColumns.opta && <col style={{ width: colWidths.opta }} />}
                                    {visibleColumns.rexScDdp && <col style={{ width: colWidths.rexScDdp }} />}
                                    {visibleColumns.rexSp && <col style={{ width: colWidths.rexSp }} />}
                                    {visibleColumns.rexRsp && <col style={{ width: colWidths.rexRsp }} />}
                                    {visibleColumns.rexTsc && <col style={{ width: colWidths.rexTsc }} />}
                                    {visibleColumns.rexTsp && <col style={{ width: colWidths.rexTsp }} />}
                                    {visibleColumns.rexTrsp && <col style={{ width: colWidths.rexTrsp }} />}
                                    {visibleColumns.rexGp && <col style={{ width: colWidths.rexGp }} />}
                                    {visibleColumns.rexGpPercent && <col style={{ width: colWidths.rexGpPercent }} />}
                                    {visibleColumns.isOptional && <col style={{ width: colWidths.isOptional }} />}
                                    {visibleColumns.action && <col style={{ width: colWidths.action }} />}
                                </colgroup>
                                <tbody className="divide-y divide-gray-100 dark:divide-slate-700 text-sm">
                                    {renderTableRows(filteredReviewItems, 'review')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

            </div>

            {/* Sticky Footer for Total */}
            <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-800 border-t border-gray-200 dark:border-slate-700 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-30 transition-all duration-300"
                style={{ left: isSidebarOpen ? (window.innerWidth >= 768 ? '18rem' : '0') : '0' }}>
                <div className="max-w-screen-2xl mx-auto px-6 py-4 flex flex-col xl:flex-row items-center justify-between gap-4">
                    {/* Left Group */}
                    <div className="flex flex-wrap items-center justify-center xl:justify-start gap-4 text-sm text-slate-500 dark:text-slate-400 w-full xl:w-auto">
                        <span>Selected Items: <b className="text-slate-900 dark:text-white">{totalItemsSelected}</b></span>
                    </div>

                    {/* Center Group - Internal Metrics */}
                    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs w-full xl:w-auto bg-gray-50 dark:bg-slate-700/50 rounded-lg px-4 py-2 border border-gray-100 dark:border-slate-700">
                        <div className="flex flex-col items-center sm:block">
                            <span className="text-slate-400 uppercase font-semibold mr-1">TSC:</span>
                            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{formatNumber(totalTSC)}</span>
                        </div>
                        <div className="w-px h-3 bg-gray-300 dark:bg-slate-600 hidden sm:block"></div>
                        <div className="flex flex-col items-center sm:block">
                            <span className="text-slate-400 uppercase font-semibold mr-1">TSP:</span>
                            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{formatNumber(totalTSP)}</span>
                        </div>
                        <div className="w-px h-3 bg-gray-300 dark:bg-slate-600 hidden sm:block"></div>
                        <div className="flex flex-col items-center sm:block">
                            <span className="text-slate-400 uppercase font-semibold mr-1">TRSP:</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">{formatNumber(totalTRSP)}</span>
                        </div>
                        {discount > 0 && (
                            <>
                                <div className="w-px h-3 bg-gray-300 dark:bg-slate-600 hidden sm:block"></div>
                                <div className="flex flex-col items-center sm:block">
                                    <span className="text-slate-400 uppercase font-semibold mr-1" title="Special Discount">Disc:</span>
                                    <span className="font-mono font-medium text-red-500">-{formatNumber(discount)}</span>
                                </div>
                            </>
                        )}
                        <div className="w-px h-3 bg-gray-300 dark:bg-slate-600 hidden sm:block"></div>
                        <div className="flex flex-col items-center sm:block">
                            <span className="text-slate-400 uppercase font-semibold mr-1">GP:</span>
                            <span className={`font-mono font-medium ${totalGP >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>{formatNumber(totalGP)}</span>
                        </div>
                        <div className="w-px h-3 bg-gray-300 dark:bg-slate-600 hidden sm:block"></div>
                        <div className="flex flex-col items-center sm:block">
                            <span className="text-slate-400 uppercase font-semibold mr-1">GP%:</span>
                            <span className={`font-mono font-medium ${totalGPPerc >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>{formatPercent(totalGPPerc)}</span>
                        </div>
                    </div>

                    {/* Right Group - Client Facing Total */}
                    <div className="flex items-center gap-4 justify-center xl:justify-end w-full xl:w-auto">
                        <div className="text-right flex items-center gap-3">
                            <p className="text-xs text-slate-500 uppercase font-semibold">Grand Total</p>
                            <p className="text-2xl font-bold text-primary-600 dark:text-primary-400">
                                {appSettings.currencySymbol} {formatNumber(grandTotal)}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {renderProjectModal()}

            {/* Rename Version Modal */}
            {isRenameVersionModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full max-w-sm p-6 animate-fade-in">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Rename Version</h3>
                        <input
                            type="text"
                            value={newVersionName}
                            onChange={(e) => setNewVersionName(e.target.value)}
                            className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 mb-6 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white"
                            autoFocus
                        />
                        <div className="flex justify-end gap-3">
                            <button onClick={() => setIsRenameVersionModalOpen(false)} className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg">Cancel</button>
                            <button onClick={saveVersionName} className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600">Save</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Version Confirmation Modal */}
            {isDeleteVersionModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full max-w-sm p-6 animate-fade-in text-center">
                        <div className="w-12 h-12 bg-red-100 dark:bg-red-900/20 text-red-500 rounded-full flex items-center justify-center mb-4 mx-auto">
                            <AlertTriangle size={24} />
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Delete Version?</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                            Are you sure you want to delete <span className="font-semibold text-slate-900 dark:text-white">"{activeProject?.versions.find(v => v.id === currentVersionId)?.name}"</span>?
                            This action cannot be undone.
                        </p>
                        <div className="flex justify-center gap-3">
                            <button onClick={() => setIsDeleteVersionModalOpen(false)} className="px-4 py-2 bg-gray-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-gray-200 dark:hover:bg-slate-600 flex-1">Cancel</button>
                            <button onClick={handleDeleteVersion} className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 flex-1 shadow-lg shadow-red-500/30">Delete</button>
                        </div>
                    </div>
                </div>
            )}



            {/* Description Modal */}
            {
                descriptionModal.isOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
                        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden border border-gray-100 dark:border-slate-700">
                            <div className="flex justify-between items-center p-4 border-b border-gray-100 dark:border-slate-700">
                                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Edit2 size={20} className="text-primary-500" />
                                    Edit Description
                                </h3>
                                <button
                                    onClick={() => setDescriptionModal(prev => ({ ...prev, isOpen: false }))}
                                    className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                            <div className="p-6">
                                <div className="mb-4">
                                    <label className="block text-sm font-medium text-slate-500 dark:text-slate-400 mb-2">
                                        Description (Supports multiple lines)
                                    </label>
                                    <textarea
                                        autoFocus
                                        value={descriptionModal.content}
                                        onChange={(e) => setDescriptionModal(prev => ({ ...prev, content: e.target.value }))}
                                        rows={10}
                                        className="w-full bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl px-4 py-3 text-slate-800 dark:text-white focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none font-mono text-sm leading-relaxed"
                                        placeholder="Enter detailed description..."
                                    />
                                </div>
                                <div className="flex justify-end gap-3">
                                    <button
                                        onClick={() => setDescriptionModal(prev => ({ ...prev, isOpen: false }))}
                                        className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors font-medium text-sm"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleSaveDescriptionModal}
                                        className="px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg shadow-sm hover:shadow-md transition-all font-medium text-sm flex items-center gap-2"
                                    >
                                        <Save size={16} />
                                        Save Changes
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Add Custom BQ Item Modal */}
            {isCustomItemModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-fade-in border border-gray-100 dark:border-slate-700 h-[90vh] flex flex-col">
                        <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-slate-700 shrink-0">
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white">Add Custom Item to BQ</h3>
                            <button onClick={() => setIsCustomItemModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.brand}</label>
                                    <input type="text" value={newCustomItem.brand} onChange={(e) => setNewCustomItem(prev => ({ ...prev, brand: e.target.value }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.axsku}</label>
                                    <input type="text" value={newCustomItem.axsku} onChange={(e) => setNewCustomItem(prev => ({ ...prev, axsku: e.target.value }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.mpn}</label>
                                    <input type="text" value={newCustomItem.mpn} onChange={(e) => setNewCustomItem(prev => ({ ...prev, mpn: e.target.value }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.group}</label>
                                    <input type="text" value={newCustomItem.group} onChange={(e) => setNewCustomItem(prev => ({ ...prev, group: e.target.value }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                            </div>

                            <div className="border-t border-gray-100 dark:border-slate-700 pt-2"></div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.category} <span className="text-red-500">*</span></label>
                                <input type="text" value={newCustomItem.category} onChange={(e) => setNewCustomItem(prev => ({ ...prev, category: e.target.value }))} placeholder="Category" className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.item} <span className="text-red-500">*</span></label>
                                <input type="text" value={newCustomItem.itemName} onChange={(e) => setNewCustomItem(prev => ({ ...prev, itemName: e.target.value }))} placeholder="Item name" className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.description} <span className="text-red-500">*</span></label>
                                <input type="text" value={newCustomItem.description} onChange={(e) => setNewCustomItem(prev => ({ ...prev, description: e.target.value }))} placeholder="Description / Type" className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.uom}</label>
                                    <input type="text" value={newCustomItem.uom} onChange={(e) => setNewCustomItem(prev => ({ ...prev, uom: e.target.value }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.rexScFob}</label>
                                    <input type="number" value={newCustomItem.rexScFob} onChange={(e) => setNewCustomItem(prev => ({ ...prev, rexScFob: parseFloat(e.target.value) }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.forex}</label>
                                    <input type="number" value={newCustomItem.forex} onChange={(e) => setNewCustomItem(prev => ({ ...prev, forex: parseFloat(e.target.value) }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.sst}</label>
                                    <input type="number" value={newCustomItem.sst} onChange={(e) => setNewCustomItem(prev => ({ ...prev, sst: parseFloat(e.target.value) }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.opta}</label>
                                    <input type="number" value={newCustomItem.opta} onChange={(e) => setNewCustomItem(prev => ({ ...prev, opta: parseFloat(e.target.value) }))} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white" />
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-4 border-t border-gray-100 dark:border-slate-700 pt-4">
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.rexScDdp}</label>
                                    <SmartPriceCell
                                        field={newCustomItem.rexScDdp as PriceField || { value: 0, strategy: 'MANUAL', manualOverride: 0 }}
                                        strategies={DDP_STRATEGIES}
                                        direction="up"
                                        align="left"
                                        onChange={(updates) => setNewCustomItem(prev => ({ ...prev, rexScDdp: { ...(prev.rexScDdp as PriceField || { value: 0, strategy: 'MANUAL', manualOverride: 0 }), ...updates } }))}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.rexSp}</label>
                                    <SmartPriceCell
                                        field={newCustomItem.rexSp as PriceField || { value: 0, strategy: 'MANUAL', manualOverride: 0 }}
                                        strategies={SP_STRATEGIES}
                                        direction="up"
                                        align="left"
                                        onChange={(updates) => setNewCustomItem(prev => ({ ...prev, rexSp: { ...(prev.rexSp as PriceField || { value: 0, strategy: 'MANUAL', manualOverride: 0 }), ...updates } }))}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 font-bold">{t.rexRsp}</label>
                                    <SmartPriceCell
                                        field={newCustomItem.rexRsp as PriceField || { value: 0, strategy: 'MANUAL', manualOverride: 0 }}
                                        strategies={RSP_STRATEGIES}
                                        direction="up"
                                        align="right"
                                        onChange={(updates) => setNewCustomItem(prev => ({ ...prev, rexRsp: { ...(prev.rexRsp as PriceField || { value: 0, strategy: 'MANUAL', manualOverride: 0 }), ...updates } }))}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="p-6 bg-gray-50 dark:bg-slate-700/30 flex justify-end gap-3 shrink-0">
                            <button onClick={() => setIsCustomItemModalOpen(false)} className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-600 rounded-lg transition-colors">Cancel</button>
                            <button onClick={saveCustomItem} className="px-6 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg shadow-lg shadow-primary-500/30 transition-colors font-medium">Confirm</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BQBuilderView;

