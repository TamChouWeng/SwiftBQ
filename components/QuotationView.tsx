import React, { useMemo, useState, useEffect, useRef, useLayoutEffect } from 'react';
import { Download, FileText, AlertCircle, ArrowLeft, Search, Calendar, Clock, User, ChevronDown, Save, RotateCcw, ArrowUpDown, Link2 } from 'lucide-react';
import { useAppStore, getQuoteNo } from '../store';
import { AppLanguage, BQItem } from '../types';
import { TRANSLATIONS } from '../constants';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatNumber } from '../utils/formatters';
import { getPriceValue } from '../utils/priceHelpers';

interface Props {
    currentLanguage: AppLanguage;
    isSidebarOpen: boolean;
}

// Pagination Constants (Updated to dynamic weights to match jsPDF export line calculations)
const MAX_WEIGHT_FIRST_PAGE = 45;
const MAX_WEIGHT_OTHER_PAGES = 60;
const FOOTER_WEIGHT = 18; // If last page has more than (Max - this) weight, push footer to new page

type SortKey = 'date' | 'validityPeriod';
type SortDirection = 'asc' | 'desc';

type RenderRow =
    | { type: 'item'; data: BQItem }
    | { type: 'category'; label: string }
    | { type: 'section_header'; label: string }
    | { type: 'totals' };

// Helper Component for Auto-Resizing Textarea
const AutoResizeTextarea = ({
    value,
    onChange,
    className,
    style,
    placeholder
}: {
    value: string,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void,
    className?: string,
    style?: React.CSSProperties,
    placeholder?: string
}) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useLayoutEffect(() => {
        if (textareaRef.current) {
            // Reset height to auto to correctly calculate scrollHeight for shrinking content
            textareaRef.current.style.height = 'auto';
            const scrollHeight = textareaRef.current.scrollHeight;
            // Add a small buffer (e.g., 2px) to prevent clipping of descenders
            textareaRef.current.style.height = (scrollHeight + 2) + 'px';
        }
    }, [value]);

    return (
        <textarea
            ref={textareaRef}
            value={value}
            onChange={onChange}
            className={className}
            style={{ ...style, resize: 'none', overflow: 'hidden' }}
            rows={1}
            placeholder={placeholder}
        />
    );
};

const QuotationView: React.FC<Props> = ({ currentLanguage, isSidebarOpen }) => {
    const {
        bqItems,
        currentProjectId,
        setCurrentProjectId,
        currentVersionId,
        setCurrentVersionId,
        projects,
        updateProject,
        getProjectTotal,

        appSettings,
        hasUnsavedChanges,
        isSaving,
        updateVersionDetails,
        saveAllChanges,
        discardAllChanges,
        setVersionEdit,
        versionEdits,
        bqItemEdits,
        setBQItemEdit,
        projectsLoadError,
        retryFetchProjects,
    } = useAppStore();
    const t = TRANSLATIONS[currentLanguage];
    const [searchQuery, setSearchQuery] = useState('');

    // --- Local discount buffer: avoids a DB write on every keystroke ---
    const [localDiscount, setLocalDiscount] = useState<string>('');

    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'date', direction: 'desc' });

    // Local state for selecting version in Quotation View
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

    // Get current project details
    const activeProject = useMemo(() =>
        projects.find(p => p.id === currentProjectId),
        [projects, currentProjectId]);

    useEffect(() => {
        // Prefer the version that's currently active in BQ Builder (currentVersionId),
        // so both tabs always show the same version. Fall back to the first version
        // if BQ Builder has no active version selected yet.
        if (currentVersionId) {
            setSelectedVersionId(currentVersionId);
        } else if (activeProject && !selectedVersionId && activeProject.versions.length > 0) {
            setSelectedVersionId(activeProject.versions[0].id);
        }
    }, [activeProject, currentVersionId]);

    // Discount and SST are per version (Beta 3.9.7): everything below follows the selected version.
    const selectedVersion = activeProject?.versions.find(v => v.id === selectedVersionId);

    // Keep localDiscount in sync when the selected version, its saved discount or the buffered
    // versionEdits change (the last also covers Undo, which clears versionEdits).
    // The unsaved value in versionEdits wins over the saved one.
    useEffect(() => {
        const discount = (selectedVersionId ? versionEdits[selectedVersionId]?.discount : undefined) ?? selectedVersion?.discount ?? 0;
        setLocalDiscount(discount.toString());
    }, [selectedVersionId, selectedVersion?.discount, versionEdits]);

    // Compute Display Terms
    const displayTerms = useMemo(() => {
        if (!activeProject || !selectedVersionId) return '';

        // 1. Check for unsaved edits
        if (versionEdits && versionEdits[selectedVersionId]?.termsConditions !== undefined) {
            return versionEdits[selectedVersionId].termsConditions || '';
        }

        // 2. Fallback to persisted version data
        const ver = activeProject.versions.find(v => v.id === selectedVersionId);
        return ver?.termsConditions || '';
    }, [activeProject, selectedVersionId, versionEdits]);

    // Quotation number of the selected version (unsaved edit first, like the T&C above)
    const displayQuoteNo = (selectedVersionId ? versionEdits?.[selectedVersionId]?.quoteNo : undefined)
        ?? getQuoteNo(activeProject, activeProject?.versions.find(v => v.id === selectedVersionId));

    const handleTermsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        if (!selectedVersionId) return;
        setVersionEdit(selectedVersionId, { termsConditions: e.target.value });
    };

    const activeItems = useMemo(() => {
        const rawItems = bqItems.filter(item => item.projectId === currentProjectId && item.versionId === selectedVersionId);
        const version = activeProject?.versions.find(v => v.id === selectedVersionId);
        const snapshot = version?.masterSnapshot || [];

        return rawItems.map(item => {
            if (item.masterId) {
                const master = snapshot.find(m => m.id === item.masterId);
                if (master) {
                    const price = getPriceValue(master.rexRsp) || 0;
                    return {
                        ...item,
                        rexScFob: master.rexScFob,
                        rexScDdp: master.rexScDdp,
                        rexSp: master.rexSp,
                        rexRsp: master.rexRsp,
                        price: price,
                        total: price * item.qty
                    };
                }
            }
            return item;
        });
    }, [bqItems, currentProjectId, selectedVersionId, activeProject]);

    // Version data link: copies and opens ?v=<selected version id>. pathname keeps the
    // /SwiftBQ/ base so the same link works on GitHub Pages and in local vite dev.
    const handleCopyDataLink = async () => {
        if (!selectedVersionId) return;
        const url = `${window.location.origin}${window.location.pathname}?v=${selectedVersionId}`;
        try { await navigator.clipboard.writeText(url); } catch { window.prompt('Copy this link:', url); }
        window.open(url, '_blank', 'noopener');
    };

    // Calculate totals including discount
    const { subtotal, grandTotal, discount } = currentProjectId && selectedVersionId
        ? getProjectTotal(currentProjectId, selectedVersionId)
        : { subtotal: 0, grandTotal: 0, discount: 0 };
    // Use effectiveDiscount (buffered versionEdits value) so the totals panel updates live while
    // typing without needing a DB write. effectiveDiscount is defined below.

    // Separate Standard and Optional Items
    const standardItems = useMemo(() => activeItems.filter(item => !item.isOptional), [activeItems]);
    const optionalItems = useMemo(() => activeItems.filter(item => item.isOptional), [activeItems]);

    // Group items by category (Standard)
    const groupedItems = standardItems.reduce((acc, item) => {
        const cat = item.category || 'Uncategorized';
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(item);
        return acc;
    }, {} as Record<string, BQItem[]>);

    const filteredProjects = useMemo(() => {
        let result = projects.filter(p =>
            p.projectName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.clientName.toLowerCase().includes(searchQuery.toLowerCase())
        );

        // Sort Logic
        return result.sort((a, b) => {
            let valA: string | number | Date = '';
            let valB: string | number | Date = '';

            if (sortConfig.key === 'date') {
                valA = new Date(a.date).getTime();
                valB = new Date(b.date).getTime();
            } else if (sortConfig.key === 'validityPeriod') {
                valA = Number(a.validityPeriod);
                valB = Number(b.validityPeriod);
            }

            if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
            if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });

    }, [projects, searchQuery, sortConfig]);

    // Buffer discount / SST in the selected version's versionEdits so saveAllChanges /
    // discardAllChanges include or drop the change. No direct DB write here.
    const handleDiscountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        setLocalDiscount(raw); // update visual input immediately
        if (!selectedVersionId) return;
        const val = parseFloat(raw);
        setVersionEdit(selectedVersionId, { discount: isNaN(val) ? 0 : val });
    };

    // Effective values for live totals, PDF and the SST select: unsaved edit first, then saved.
    const effectiveDiscount = (selectedVersionId ? versionEdits[selectedVersionId]?.discount : undefined) ?? selectedVersion?.discount ?? 0;

    const handleSSTChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        if (!selectedVersionId) return;
        setVersionEdit(selectedVersionId, { sst: Number(e.target.value) });
    };

    const effectiveSST = (selectedVersionId ? versionEdits[selectedVersionId]?.sst : undefined) ?? selectedVersion?.sst ?? 0;

    // --- Pagination Logic ---
    const pages = useMemo(() => {
        // 1. Flatten all data into render rows
        const allRows: RenderRow[] = [];

        // Standard Items
        Object.entries(groupedItems).forEach(([cat, items]) => {
            allRows.push({ type: 'category', label: cat });
            (items as BQItem[]).forEach(item => allRows.push({ type: 'item', data: item }));
        });

        // Insert Totals Marker
        allRows.push({ type: 'totals' });

        // Optional Items
        if (optionalItems.length > 0) {
            allRows.push({ type: 'section_header', label: 'OPTIONAL ITEMS' });
            optionalItems.forEach(item => allRows.push({ type: 'item', data: item }));
        }

        // 2. Chunk into pages using dynamic line-weight algorithm
        const _pages: RenderRow[][] = [];
        let currentBatch: RenderRow[] = [];

        let currentWeight = 0;
        let isFirstPage = true;

        allRows.forEach((row) => {
            let rowWeight = 0;

            if (row.type === 'totals') {
                rowWeight = 6;
            } else if (row.type === 'category' || row.type === 'section_header') {
                rowWeight = 2;
            } else if (row.type === 'item') {
                const desc = bqItemEdits[row.data.id]?.description ?? row.data.description ?? '';
                const itemName = row.data.itemName ?? '';

                // Count explicit newlines
                const descLines = (desc.match(/\n/g) || []).length + 1;
                const nameLines = (itemName.match(/\n/g) || []).length + 1;

                // Rough character wrap estimation (assuming ~55 chars per line for desc column)
                const descWrap = Math.ceil(desc.length / 55);
                const nameWrap = Math.ceil(itemName.length / 25);

                rowWeight = Math.max(descLines, nameLines, descWrap, nameWrap, 1);
                rowWeight += 0.5; // Padding buffer per row
            }

            const limit = isFirstPage ? MAX_WEIGHT_FIRST_PAGE : MAX_WEIGHT_OTHER_PAGES;

            if (currentWeight + rowWeight > limit && currentBatch.length > 0) {
                _pages.push(currentBatch);
                currentBatch = [];
                currentWeight = 0;
                isFirstPage = false;
            }

            currentBatch.push(row);
            currentWeight += rowWeight;
        });

        if (currentBatch.length > 0) {
            _pages.push(currentBatch);
        }

        // 3. Check footer space on last page
        if (_pages.length > 0) {
            const lastPage = _pages[_pages.length - 1];
            const limit = _pages.length === 1 ? MAX_WEIGHT_FIRST_PAGE : MAX_WEIGHT_OTHER_PAGES;

            let lastWeight = 0;
            lastPage.forEach(row => {
                if (row.type === 'totals') lastWeight += 6;
                else if (row.type === 'category' || row.type === 'section_header') lastWeight += 2;
                else lastWeight += 2; // rough fallback average
            });

            if (lastWeight > (limit - FOOTER_WEIGHT)) {
                _pages.push([]); // New page for footer
            }
        } else {
            _pages.push([]);
        }

        return _pages;
    }, [groupedItems, optionalItems, bqItemEdits]);

    const handleExportPDF = async () => {
        if (hasUnsavedChanges) {
            alert("Please save your changes before exporting.");
            return;
        }

        if (!activeProject || !selectedVersionId) {
            alert("No project or version selected.");
            return;
        }

        try {
            const doc = new jsPDF('p', 'mm', 'a4');

            // PDF Dimensions
            const pageWidth = 210;
            const pageHeight = 297;

            // Margins (Safe Zones)
            const marginTop = 7;
            const marginBottom = 7;
            const marginLeft = 10;
            const marginRight = 10;
            const contentWidth = pageWidth - marginLeft - marginRight;

            let currentY = marginTop;

            // =============================================
            // 1. HEADER SECTION (Page 1 Only)
            // =============================================

            // Helper to get image dimensions
            const getImageDimensions = (src: string): Promise<{ w: number, h: number, ratio: number }> => {
                return new Promise((resolve, reject) => {
                    const img = new Image();
                    img.onload = () => resolve({ w: img.width, h: img.height, ratio: img.width / img.height });
                    img.onerror = reject;
                    img.src = src;
                });
            };

            // Company Logo (if exists)
            if (appSettings.companyLogo) {
                try {
                    // Load image to get dimensions
                    const dims = await getImageDimensions(appSettings.companyLogo);
                    const maxHeight = 16; // Max height 16mm
                    const maxWidth = 50;  // Max width 50mm

                    let finalW = dims.ratio * maxHeight;
                    let finalH = maxHeight;

                    if (finalW > maxWidth) {
                        finalW = maxWidth;
                        finalH = maxWidth / dims.ratio;
                    }

                    doc.addImage(appSettings.companyLogo, 'PNG', marginLeft, currentY, finalW, finalH);
                } catch (e) {
                    console.warn("Failed to load company logo:", e);
                }
            }

            // QUOTE Title (right aligned)
            doc.setFontSize(24);
            doc.setFont('helvetica', 'bold');
            doc.text('QUOTE', pageWidth - marginRight, currentY + 10, { align: 'right' });

            currentY += 20;

            // Company Name
            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(220, 38, 38); // Red color
            doc.text(appSettings.companyName, marginLeft, currentY);
            currentY += 6;

            // Company Address
            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(0, 0, 0);
            // Company Address (wrapped)
            const companyAddressLines = doc.splitTextToSize(appSettings.companyAddress, contentWidth * 0.6);
            companyAddressLines.forEach(line => {
                doc.text(line, marginLeft, currentY);
                currentY += 4;
            });

            currentY += 2;

            // Bill To / Quote Reference Section
            const leftColX = marginLeft;
            const rightColX = marginLeft + contentWidth * 0.58;
            const refY = currentY;

            // Bill To Section
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('BILL / SHIP TO:', leftColX, refY);
            doc.line(leftColX, refY + 1, leftColX + 25, refY + 1);

            let billY = refY + 6;
            doc.setFontSize(8);
            doc.text('Attn to:', leftColX, billY);
            doc.setFont('helvetica', 'normal');
            doc.text((activeProject.clientContact || 'N/A').toUpperCase(), leftColX + 20, billY);
            billY += 5;

            doc.setFont('helvetica', 'bold');
            doc.text('Client:', leftColX, billY);
            doc.setFont('helvetica', 'normal');
            doc.text(activeProject.clientName.toUpperCase(), leftColX + 20, billY);
            billY += 5;

            doc.setFont('helvetica', 'bold');
            doc.text('Address:', leftColX, billY);
            doc.setFont('helvetica', 'normal');
            const maxAddrWidth = (rightColX - leftColX) - 22; // 20mm reserved for label + 2mm safety margin
            const clientAddressLines = doc.splitTextToSize(activeProject.clientAddress || '', maxAddrWidth);
            clientAddressLines.forEach((line, idx) => {
                doc.text(line, leftColX + 20, billY + (idx * 4));
            });

            // Quote Reference Section
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.text('QUOTE REFERENCE:', rightColX, refY);
            doc.line(rightColX, refY + 1, rightColX + 35, refY + 1);

            let quoteY = refY + 6;
            doc.setFontSize(8);
            doc.text('Quote #:', rightColX, quoteY);
            doc.setFont('helvetica', 'normal');
            doc.text(displayQuoteNo, rightColX + 20, quoteY);
            quoteY += 5;

            doc.setFont('helvetica', 'bold');
            doc.text('Date:', rightColX, quoteY);
            doc.setFont('helvetica', 'normal');
            doc.text(activeProject.date, rightColX + 20, quoteY);
            quoteY += 5;

            doc.setFont('helvetica', 'bold');
            doc.text('Valid for:', rightColX, quoteY);
            doc.setFont('helvetica', 'normal');
            doc.text(`${activeProject.validityPeriod} Days`, rightColX + 20, quoteY);
            quoteY += 5;

            doc.setFont('helvetica', 'bold');
            doc.text('Issued by:', rightColX, quoteY);
            doc.setFont('helvetica', 'normal');
            doc.text(appSettings.profileName, rightColX + 20, quoteY);
            quoteY += 5;

            doc.setFont('helvetica', 'bold');
            doc.text('Contact:', rightColX, quoteY);
            doc.setFont('helvetica', 'normal');
            doc.text(appSettings.profileContact, rightColX + 20, quoteY);

            currentY = Math.max(billY + (clientAddressLines.length * 4), quoteY) + 5;

            // =============================================
            // 2. ITEMS TABLE (using autoTable)
            // =============================================

            // Prepare table data
            const tableData: any[] = [];
            let rowNumber = 1;

            // Standard Items
            Object.entries(groupedItems).forEach(([category, items]) => {
                // Category header row
                tableData.push([
                    { content: '', styles: { fillColor: [200, 200, 200] } },
                    { content: category.toUpperCase(), colSpan: 6, styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'left' } }
                ]);

                // Item rows
                (items as BQItem[]).forEach(item => {
                    const displayDescription = bqItemEdits[item.id]?.description ?? item.description;
                    tableData.push([
                        rowNumber++,
                        item.itemName,
                        displayDescription,
                        formatNumber(item.price),
                        item.qty,
                        item.uom,
                        formatNumber(item.total)
                    ]);
                });
            });

            // Render table with autoTable
            autoTable(doc, {
                startY: currentY,
                head: [[
                    'NO',
                    'ITEM',
                    'DESCRIPTION',
                    `Unit Price (${appSettings.currencySymbol})`,
                    'QTY',
                    'UOM',
                    `Total Price (${appSettings.currencySymbol})`
                ]],
                body: tableData,
                theme: 'grid',
                showHead: 'firstPage', // Only show header on first page
                styles: {
                    fontSize: 8,
                    cellPadding: 2,
                    lineColor: [0, 0, 0],
                    lineWidth: 0.1,
                    textColor: [0, 0, 0]
                },
                headStyles: {
                    fillColor: [240, 240, 240],
                    textColor: [0, 0, 0],
                    fontStyle: 'bold',
                    halign: 'center',
                    fontSize: 7
                },
                columnStyles: {
                    0: { halign: 'center', cellWidth: 10 },
                    1: { halign: 'left', cellWidth: 35 },
                    2: { halign: 'left', cellWidth: 'auto' },
                    3: { halign: 'right', cellWidth: 25 },
                    4: { halign: 'center', cellWidth: 12 },
                    5: { halign: 'center', cellWidth: 15 },
                    6: { halign: 'right', cellWidth: 28, fontStyle: 'bold' }
                },
                margin: { left: marginLeft, right: marginRight }
            });

            // Get position after table
            currentY = (doc as any).lastAutoTable.finalY + 5;

            // =============================================
            // 3. TOTALS SECTION
            // =============================================

            const totalsHeight = 35; // Estimated height for totals block

            // Check if totals fit on current page
            if (currentY + totalsHeight > pageHeight - marginBottom) {
                doc.addPage();
                currentY = marginTop * 2;
            }

            const totalsWidth = 80;
            const totalsX = pageWidth - marginRight - totalsWidth;

            // Subtotal
            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(0, 0, 0);
            doc.text(`Subtotal (${appSettings.currencySymbol}):`, totalsX, currentY, { align: 'left' });
            doc.text(formatNumber(subtotal), totalsX + totalsWidth, currentY, { align: 'right' });
            currentY += 6;

            const postDiscountTotal = subtotal - discount;

            // Special Discount (if applicable)
            if (discount > 0) {
                doc.text(`Special Discount (${appSettings.currencySymbol}):`, totalsX, currentY, { align: 'left' });
                doc.text(`- ${formatNumber(discount)}`, totalsX + totalsWidth, currentY, { align: 'right' });
                currentY += 4;

                // Big Underline
                doc.setLineWidth(0.5);
                doc.line(totalsX, currentY, totalsX + totalsWidth, currentY);
                doc.setLineWidth(0.1);
                currentY += 5;

                // Total After Discount
                doc.text(`Total After Discount (${appSettings.currencySymbol}):`, totalsX, currentY, { align: 'left' });
                doc.text(formatNumber(postDiscountTotal), totalsX + totalsWidth, currentY, { align: 'right' });
                currentY += 6;
            }

            // SST
            if (effectiveSST > 0) {
                const sstAmount = postDiscountTotal * (effectiveSST / 100);
                doc.text(`SST of ${effectiveSST}%:`, totalsX, currentY, { align: 'left' });
                doc.text(formatNumber(sstAmount), totalsX + totalsWidth, currentY, { align: 'right' });
                currentY += 4;
            } else {
                currentY -= 2;
            }

            // Standard Underline
            doc.line(totalsX, currentY, totalsX + totalsWidth, currentY);
            currentY += 5;

            // Grand Total
            const finalTotal = postDiscountTotal * (1 + effectiveSST / 100);
            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            const totalLabel = effectiveSST > 0 ? `TOTAL INCLUSIVE SST (${appSettings.currencySymbol}):` : `TOTAL (${appSettings.currencySymbol}):`;
            doc.text(totalLabel, totalsX, currentY, { align: 'left' });
            doc.text(formatNumber(finalTotal), totalsX + totalsWidth, currentY, { align: 'right' });
            currentY += 10;

            // =============================================
            // 3.5 OPTIONAL ITEMS TABLE
            // =============================================
            if (optionalItems.length > 0) {
                const optionalTableData: any[] = [];
                optionalTableData.push([
                    { content: '', styles: { fillColor: [200, 200, 200] } },
                    { content: 'OPTIONAL ITEMS', colSpan: 6, styles: { fontStyle: 'bold', fillColor: [230, 230, 230], halign: 'center' } }
                ]);

                optionalItems.forEach(item => {
                    const displayDescription = bqItemEdits[item.id]?.description ?? item.description;
                    optionalTableData.push([
                        rowNumber++,
                        item.itemName,
                        displayDescription,
                        formatNumber(item.price),
                        item.qty,
                        item.uom,
                        formatNumber(item.total)
                    ]);
                });

                autoTable(doc, {
                    startY: currentY,
                    head: [[
                        'NO',
                        'ITEM',
                        'DESCRIPTION',
                        `Unit Price (${appSettings.currencySymbol})`,
                        'QTY',
                        'UOM',
                        `Total Price (${appSettings.currencySymbol})`
                    ]],
                    body: optionalTableData,
                    theme: 'grid',
                    showHead: 'never',
                    styles: {
                        fontSize: 8,
                        cellPadding: 2,
                        lineColor: [0, 0, 0],
                        lineWidth: 0.1,
                        textColor: [0, 0, 0]
                    },
                    headStyles: {
                        fillColor: [240, 240, 240],
                        textColor: [0, 0, 0],
                        fontStyle: 'bold',
                        halign: 'center',
                        fontSize: 7
                    },
                    columnStyles: {
                        0: { halign: 'center', cellWidth: 10 },
                        1: { halign: 'left', cellWidth: 35 },
                        2: { halign: 'left', cellWidth: 'auto' },
                        3: { halign: 'right', cellWidth: 25 },
                        4: { halign: 'center', cellWidth: 12 },
                        5: { halign: 'center', cellWidth: 15 },
                        6: { halign: 'right', cellWidth: 28, fontStyle: 'bold' }
                    },
                    margin: { left: marginLeft, right: marginRight }
                });

                currentY = (doc as any).lastAutoTable.finalY + 5;
            }

            // =============================================
            // 4. TERMS & CONDITIONS (Keep-Together Block)
            // =============================================

            const tncHeight = 20; // Estimated height for T&C block

            // Check if T&C fits on current page
            if (currentY + tncHeight > pageHeight - marginBottom) {
                doc.addPage();
                currentY = marginTop * 2;
            }

            // Terms & Conditions Header
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('TERMS & CONDITIONS:', marginLeft, currentY);
            doc.line(marginLeft, currentY + 1, marginLeft + 60, currentY + 1);
            currentY += 6;

            // Terms Content
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            // ponytail: older templates used a run of ~60 spaces to fake a line break before "Payment Terms";
            // print any run of 10+ spaces as a real line break (PDF only, stored text untouched).
            const termsLines = doc.splitTextToSize((displayTerms || 'N/A').replace(/ {10,}/g, '\n'), contentWidth);
            doc.text(termsLines, marginLeft, currentY);
            currentY += (termsLines.length * 4) + 1;

            // =============================================
            // 5. SIGNATURE SECTION (Keep-Together Block)
            // =============================================

            const signatureHeight = 40; // Estimated height for signature block

            // Check if signature fits on current page
            if (currentY + signatureHeight > pageHeight - marginBottom) {
                doc.addPage();
                currentY = marginTop * 2;
            }

            // Thank you message & instruction
            doc.setFontSize(8);
            doc.setFont('helvetica', 'italic');
            doc.text('Thank you for your business,', marginLeft, currentY);
            doc.setFont('helvetica', 'bold');
            doc.text('Sign and return to confirm your order.', pageWidth - marginRight - 40, currentY, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            currentY += 20;

            // Signature boxes
            const leftSigX = marginLeft;
            const rightSigX = pageWidth - marginRight - 75;
            const sigY = currentY;

            // Left signature (Company)
            doc.line(leftSigX, sigY, leftSigX + 75, sigY);
            currentY = sigY + 4;

            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text(appSettings.companyName, leftSigX, currentY);
            currentY += 4;

            doc.setFontSize(7);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(37, 99, 235); // Blue
            doc.text(appSettings.companyEmail || 'email@example.com', leftSigX, currentY);
            doc.setTextColor(0, 0, 0);
            currentY += 6;

            doc.setFont('helvetica', 'italic');
            doc.text('All cheques should be crossed and made to:', leftSigX, currentY);
            currentY += 4;
            doc.setFont('helvetica', 'bold');
            doc.text(appSettings.companyName, leftSigX, currentY);
            currentY += 4;
            doc.setFont('helvetica', 'normal');
            doc.text(`Bank Name: ${appSettings.bankName}`, leftSigX, currentY);
            currentY += 4;
            doc.text(`Bank Account: ${appSettings.bankAccount}`, leftSigX, currentY);

            // Add signature image if exists
            if (appSettings.profileSignature) {
                try {
                    doc.addImage(appSettings.profileSignature, 'PNG', leftSigX, sigY - 18, 30, 15);
                } catch (e) {
                    console.warn("Failed to load signature:", e);
                }
            }

            // Right signature (Client)
            doc.line(rightSigX, sigY, rightSigX + 75, sigY);
            doc.setFontSize(7);
            doc.setFont('helvetica', 'bold');
            doc.text('Company Stamp', rightSigX, sigY + 4);
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(6);
            doc.text('(if any)', rightSigX, sigY + 8);

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.text('Authorized Signature', rightSigX + 60, sigY + 6, { align: 'right' });

            doc.text('Name:', rightSigX, sigY + 18);
            doc.text('Mobile:', rightSigX, sigY + 26);

            // =============================================
            // 6. SAVE PDF
            // =============================================

            // Free-text numbers may contain characters that aren't allowed in file names.
            doc.save(`Quotation-${displayQuoteNo.trim().replace(/[\\/:*?"<>|]/g, '-') || 'draft'}.pdf`);

        } catch (err) {
            console.error("PDF Export Failed", err);
            alert("Failed to generate PDF. Please try again.");
        }
    };

    const contentPadding = !isSidebarOpen ? 'pl-4 md:pl-24 pr-4' : 'px-4';


    // Global row counter for pagination
    let globalRowCounter = 1;

    if (!currentProjectId) {
        return (
            <div className={`space-y-6 animate-fade-in pb-20 transition-all duration-300 ${contentPadding}`}>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-1">{t.quotationView}</h1>
                        <p className="text-slate-500 dark:text-slate-400 text-sm">Select a project to view and export quotation</p>
                    </div>
                </div>

                {/* Search Bar */}
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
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

                {/* Project List */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {filteredProjects.map(project => (
                        <div
                            key={project.id}
                            onClick={() => {
                                setCurrentProjectId(project.id);
                                if (project.versions.length > 0) {
                                    setCurrentVersionId(project.versions[project.versions.length - 1].id);
                                } else {
                                    setCurrentVersionId(null);
                                }
                            }}
                            className="group bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-slate-700 hover:shadow-md hover:border-primary-200 dark:hover:border-primary-800 transition-all cursor-pointer relative overflow-hidden"
                        >
                            <div className="flex justify-between items-start mb-4">
                                <div className="p-3 bg-primary-50 dark:bg-primary-900/20 text-primary-600 rounded-xl">
                                    <FileText size={24} />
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

                    {/* Empty State */}
                    {filteredProjects.length === 0 && (
                        <div className="col-span-full flex flex-col items-center justify-center py-20 text-center text-slate-400 dark:text-slate-500">
                            <AlertCircle size={48} className="mb-4 opacity-50" />
                            <p>No projects found. Go to BQ Builder to create one.</p>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // === DETAIL VIEW ===
    return (
        <div className="animate-fade-in space-y-6 pb-12 flex flex-col h-[calc(100vh-3.5rem)]">
            {/* Title Header */}
            <div className={`transition-all duration-300 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 shrink-0 ${contentPadding}`}>
                <div className="flex flex-col gap-4">
                    <div className="flex items-start gap-4">
                        <button
                            onClick={() => {
                                if (hasUnsavedChanges) {
                                    if (window.confirm("You have unsaved changes. Discard them?")) {
                                        discardAllChanges();
                                        setCurrentProjectId(null);
                                        setCurrentVersionId(null);
                                        setSelectedVersionId(null);
                                    }
                                } else {
                                    setCurrentProjectId(null);
                                    setCurrentVersionId(null);
                                    setSelectedVersionId(null);
                                }
                            }}
                            className="mt-1 p-2 rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-white dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors"
                            title="Back to Projects"
                        >
                            <ArrowLeft size={20} />
                        </button>
                        <div>
                            <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-1">{t.quotationView}</h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Project: {activeProject?.projectName}</p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-4 w-full xl:w-auto">
                    {/* Version Selection */}
                    <div className="flex flex-col items-end sm:items-start">
                        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 uppercase">Select Version to Export</label>
                        <div className="relative inline-block">
                            <select
                                value={selectedVersionId || ''}
                                onChange={(e) => {
                                    if (hasUnsavedChanges) {
                                        if (!window.confirm("Changing version will discard unsaved changes. Continue?")) return;
                                        discardAllChanges();
                                    }
                                    const newVersionId = e.target.value;
                                    setSelectedVersionId(newVersionId);
                                    setCurrentVersionId(newVersionId);
                                }}
                                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm rounded-lg pl-3 pr-8 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none appearance-none font-medium min-w-[160px]"
                            >
                                {activeProject?.versions.map(v => (
                                    <option key={v.id} value={v.id}>{v.name}</option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                        </div>
                    </div>

                    {/* Discount Input */}
                    <div className="flex flex-col items-end sm:items-start">
                        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 uppercase">Special Discount</label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-medium">{appSettings.currencySymbol}</span>
                            <input
                                type="number"
                                value={localDiscount}
                                onChange={handleDiscountChange}
                                placeholder="0.00"
                                className="w-32 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm rounded-lg pl-10 pr-3 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none font-medium text-right"
                            />
                        </div>
                    </div>

                    {/* SST Selection */}
                    <div className="flex flex-col items-end sm:items-start">
                        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 uppercase">SELECT SST TO APPLY</label>
                        <div className="relative inline-block">
                            <select
                                value={effectiveSST}
                                onChange={handleSSTChange}
                                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm rounded-lg pl-3 pr-8 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none appearance-none font-medium min-w-[100px]"
                            >
                                <option value={0}>0%</option>
                                <option value={6}>6%</option>
                                <option value={8}>8%</option>
                                <option value={10}>10%</option>
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                        </div>
                    </div>

                    {/* Quotation Number (per version; uniqueness is checked on Save) */}
                    <div className="flex flex-col items-end sm:items-start">
                        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 uppercase">Quotation No.</label>
                        <input
                            type="text"
                            value={displayQuoteNo}
                            onChange={(e) => selectedVersionId && setVersionEdit(selectedVersionId, { quoteNo: e.target.value })}
                            disabled={!selectedVersionId}
                            placeholder="Assigning number…"
                            className="w-44 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:outline-none font-medium"
                        />
                    </div>

                    <div className="flex gap-2 mt-4 sm:mt-0">
                        {/* Undo Button */}
                        <button
                            onClick={discardAllChanges}
                            disabled={!hasUnsavedChanges}
                            className={`w-10 h-10 flex items-center justify-center rounded-lg shadow-sm transition-colors border ${hasUnsavedChanges
                                ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50'
                                : 'bg-gray-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 border-transparent cursor-not-allowed'
                                }`}
                            title="Undo Changes"
                        >
                            <RotateCcw size={20} />
                        </button>

                        {/* Save Button */}
                        <button
                            onClick={saveAllChanges}
                            disabled={!hasUnsavedChanges}
                            className={`w-10 h-10 flex items-center justify-center rounded-lg shadow-sm transition-colors border ${hasUnsavedChanges
                                ? 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 border-green-200 dark:border-green-800 hover:bg-green-100'
                                : 'bg-gray-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 border-transparent cursor-not-allowed'
                                }`}
                            title="Save Changes"
                        >
                            <Save size={20} />
                        </button>

                        {/* Data Link Button: disabled with unsaved changes, because the link shows saved data only */}
                        <button
                            onClick={handleCopyDataLink}
                            disabled={hasUnsavedChanges || !selectedVersionId}
                            className={`w-10 h-10 flex items-center justify-center rounded-lg shadow-lg transition-colors ${hasUnsavedChanges || !selectedVersionId
                                ? 'bg-gray-300 dark:bg-slate-700 text-gray-500 dark:text-slate-500 cursor-not-allowed'
                                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100'
                                }`}
                            title={hasUnsavedChanges ? 'Save changes to enable the data link' : 'Copy & open data link'}
                        >
                            <Link2 size={20} />
                        </button>

                        {/* Export Button */}
                        <button
                            onClick={handleExportPDF}
                            disabled={hasUnsavedChanges}
                            className={`w-10 h-10 flex items-center justify-center rounded-lg shadow-lg transition-colors ${hasUnsavedChanges
                                ? 'bg-gray-300 dark:bg-slate-700 text-gray-500 dark:text-slate-500 cursor-not-allowed'
                                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100'
                                }`}
                            title={hasUnsavedChanges ? "Save changes to enable export" : t.exportPDF}
                        >
                            <Download size={20} />
                        </button>
                    </div>
                </div>
            </div>

            {activeItems.length === 0 && pages.length <= 1 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center animate-fade-in flex-1">
                    <div className="bg-gray-100 dark:bg-slate-800 p-6 rounded-full mb-4">
                        <FileText size={48} className="text-slate-400" />
                    </div>
                    <h2 className="text-xl font-semibold text-slate-700 dark:text-slate-300">{t.noData}</h2>
                    <p className="text-sm text-slate-500 mt-2">Ensure the selected version has items.</p>
                </div>
            ) : (
                /* Pagination Wrapper */
                <div className="flex-1 overflow-auto bg-gray-200 dark:bg-slate-950 p-8 flex flex-col items-center gap-8">
                    {pages.map((pageRows, pageIndex) => {
                        const isFirstPage = pageIndex === 0;
                        const isLastPage = pageIndex === pages.length - 1;

                        return (
                            <div
                                key={pageIndex}
                                className="quotation-page bg-white text-black p-[10mm] w-[210mm] min-h-[297mm] shadow-2xl relative font-sans flex flex-col shrink-0"
                                style={{ fontSize: '10pt', lineHeight: '1.3' }}
                            >
                                {/* 1. Header Section (First Page Only) */}
                                {isFirstPage && (
                                    <>
                                        <div className="flex justify-between items-start mb-4">
                                            {/* Left: Company Details */}
                                            <div className="w-[60%] pb-2">
                                                {appSettings.companyLogo && (
                                                    <img
                                                        src={appSettings.companyLogo}
                                                        alt="Company Logo"
                                                        className="max-h-20 w-auto mb-3"
                                                        style={{ objectFit: 'contain' }} // Fallback safety
                                                        onError={(e) => {
                                                            e.currentTarget.style.display = 'none'; // Hide if broken
                                                        }}
                                                    />
                                                )}
                                                <h2 className="font-bold text-xl text-red-600 mb-2">{appSettings.companyName}</h2>
                                                <p className="whitespace-pre-line text-xs leading-normal">{appSettings.companyAddress}</p>
                                            </div>

                                            {/* Right: QUOTE Title */}
                                            <div className="w-[40%] text-right pb-2">
                                                <h1 className="text-3xl font-bold tracking-widest uppercase mb-4">QUOTE</h1>
                                            </div>
                                        </div>

                                        {/* 2. Bill To / Reference Section */}
                                        <div className="flex justify-between gap-8 mb-6">
                                            {/* Bill To */}
                                            <div className="w-[55%]">
                                                <div className="mb-3">
                                                    <span className="font-bold text-xs uppercase border-b border-black pb-1 inline-block">BILL / SHIP TO:</span>
                                                </div>
                                                <table className="w-full text-xs text-black border-collapse">
                                                    <tbody>
                                                        <tr>
                                                            <td className="w-20 font-semibold align-top py-0.5">Attn to:</td>
                                                            <td className="align-top py-0.5 uppercase">{activeProject?.clientContact || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="w-20 font-semibold align-top py-0.5">Client:</td>
                                                            <td className="align-top py-0.5 uppercase">{activeProject?.clientName}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="w-20 font-semibold align-top py-0.5">Address:</td>
                                                            <td className="align-top py-0.5 whitespace-pre-wrap">{activeProject?.clientAddress}</td>
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </div>

                                            {/* Quote Reference */}
                                            <div className="w-[40%]">
                                                <div className="mb-3">
                                                    <span className="font-bold text-xs uppercase border-b border-black pb-1 inline-block">QUOTE REFERENCE:</span>
                                                </div>
                                                <table className="w-full text-xs text-black border-collapse">
                                                    <tbody>
                                                        <tr>
                                                            <td className="w-24 font-semibold align-top py-0.5">Quote #:</td>
                                                            <td className="align-top py-0.5">{displayQuoteNo}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="w-24 font-semibold align-top py-0.5">Date:</td>
                                                            <td className="align-top py-0.5">{activeProject?.date}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="w-24 font-semibold align-top py-0.5">Valid for:</td>
                                                            <td className="align-top py-0.5">{activeProject?.validityPeriod} Days</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="w-24 font-semibold align-top py-0.5">Issued by:</td>
                                                            <td className="align-top py-0.5">{appSettings.profileName}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="w-24 font-semibold align-top py-0.5">Contact:</td>
                                                            <td className="align-top py-0.5">{appSettings.profileContact}</td>
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {/* Block A (Standard Items) */}
                                <div className="mb-6">
                                    {pageRows.filter(r => r.type === 'category' || (r.type === 'item' && !r.data.isOptional)).length > 0 && (
                                        <table className="w-full border-collapse border border-black text-xs text-black">
                                            <colgroup>
                                                <col className="w-8" />
                                                <col className="w-32" />
                                                <col className="w-auto" />
                                                <col className="w-20" />
                                                <col className="w-10" />
                                                <col className="w-12" />
                                                <col className="w-24" />
                                            </colgroup>
                                            {isFirstPage && (
                                                <thead>
                                                    <tr className="bg-gray-100">
                                                        <th className="border border-black py-1.5 px-1 w-8 text-center font-bold text-[10px]">NO</th>
                                                        <th className="border border-black py-1.5 px-1 w-32 text-center font-bold text-[10px]">ITEM</th>
                                                        <th className="border border-black py-1.5 px-1 text-center font-bold text-[10px]">DESCRIPTION</th>
                                                        <th className="border border-black py-1.5 px-1 w-20 text-center font-bold text-[10px]">Unit Price ({appSettings.currencySymbol})</th>
                                                        <th className="border border-black py-1.5 px-1 w-10 text-center font-bold text-[10px]">QTY</th>
                                                        <th className="border border-black py-1.5 px-1 w-12 text-center font-bold text-[10px]">UOM</th>
                                                        <th className="border border-black py-1.5 px-1 w-24 text-center font-bold text-[10px]">Total Price ({appSettings.currencySymbol})</th>
                                                    </tr>
                                                </thead>
                                            )}
                                            <tbody>
                                                {pageRows.map((row, idx) => {
                                                    if (row.type === 'category') {
                                                        return (
                                                            <tr key={`cat-${idx}`}>
                                                                <td className="border border-black p-1 bg-gray-200"></td>
                                                                <td className="border border-black p-1 font-bold bg-gray-50 uppercase pl-2 text-[10px]" colSpan={6}>
                                                                    {row.label}
                                                                </td>
                                                            </tr>
                                                        );
                                                    } else if (row.type === 'item' && !row.data.isOptional) {
                                                        const item = row.data;
                                                        const displayDescription = bqItemEdits[item.id]?.description ?? item.description;
                                                        return (
                                                            <tr key={item.id}>
                                                                <td className="border border-black p-1 text-center align-top text-[10px]">{globalRowCounter++}</td>
                                                                <td className="border border-black p-1 align-top">
                                                                    <div className="font-bold text-[10px] mb-1 leading-tight">{item.itemName}</div>
                                                                </td>
                                                                <td className="border border-black p-1 align-top whitespace-pre-wrap text-[10px] leading-tight">
                                                                    <AutoResizeTextarea
                                                                        value={displayDescription}
                                                                        onChange={(e) => setBQItemEdit(item.id, { description: e.target.value })}
                                                                        className="w-full bg-transparent border-none p-0 text-[10px] text-black whitespace-pre-wrap leading-tight focus:ring-0"
                                                                    />
                                                                </td>
                                                                <td className="border border-black p-1 text-right align-top text-[10px]">{formatNumber(item.price)}</td>
                                                                <td className="border border-black p-1 text-center align-top text-[10px]">{item.qty}</td>
                                                                <td className="border border-black p-1 text-center align-top text-[10px]">{item.uom}</td>
                                                                <td className="border border-black p-1 text-right align-top font-semibold text-[10px]">{formatNumber(item.total)}</td>
                                                            </tr>
                                                        );
                                                    }
                                                    return null;
                                                })}
                                            </tbody>
                                        </table>
                                    )}

                                    {/* Block B (The Totals Box) */}
                                    {pageRows.some(r => r.type === 'totals') && (
                                        <div className="flex justify-end my-6 text-black break-inside-avoid">
                                            <div className="w-[45%]">
                                                <div className="flex justify-between py-1">
                                                    <span className="text-[11px]">Subtotal ({appSettings.currencySymbol}):</span>
                                                    <span className="text-[11px]">{formatNumber(subtotal)}</span>
                                                </div>

                                                {effectiveDiscount > 0 && (
                                                    <>
                                                        <div className="flex justify-between py-1">
                                                            <span className="text-[11px]">Special Discount ({appSettings.currencySymbol}):</span>
                                                            <span className="text-[11px]">- {formatNumber(effectiveDiscount)}</span>
                                                        </div>
                                                        <div className="border-t-[1.5px] border-black my-1"></div>
                                                        <div className="flex justify-between py-1">
                                                            <span className="text-[11px]">Total After Discount ({appSettings.currencySymbol}):</span>
                                                            <span className="text-[11px]">{formatNumber(subtotal - effectiveDiscount)}</span>
                                                        </div>
                                                    </>
                                                )}

                                                {effectiveSST > 0 && (
                                                    <div className="flex justify-between py-1">
                                                        <span className="text-[11px]">SST of {effectiveSST}%:</span>
                                                        <span className="text-[11px]">{formatNumber((subtotal - effectiveDiscount) * (effectiveSST / 100))}</span>
                                                    </div>
                                                )}

                                                <div className="border-t border-black my-1"></div>

                                                <div className="flex justify-between py-1 font-bold uppercase">
                                                    <span className="text-[11px]">
                                                        {effectiveSST > 0 ? `TOTAL INCLUSIVE SST (${appSettings.currencySymbol}):` : `TOTAL (${appSettings.currencySymbol}):`}
                                                    </span>
                                                    <span className="text-[11px]">{formatNumber((subtotal - effectiveDiscount) * (1 + effectiveSST / 100))}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Block C (Optional Items) */}
                                    {pageRows.filter(r => r.type === 'section_header' || (r.type === 'item' && r.data.isOptional)).length > 0 && (
                                        <table className="w-full border-collapse border border-black text-xs text-black mt-6 break-inside-avoid">
                                            <colgroup>
                                                <col className="w-8" />
                                                <col className="w-32" />
                                                <col className="w-auto" />
                                                <col className="w-20" />
                                                <col className="w-10" />
                                                <col className="w-12" />
                                                <col className="w-24" />
                                            </colgroup>
                                            <tbody>
                                                {pageRows.map((row, idx) => {
                                                    if (row.type === 'section_header') {
                                                        return (
                                                            <tr key={`header-${idx}`}>
                                                                <td className="border border-black p-1 bg-gray-200"></td>
                                                                <td className="border border-black p-1 font-bold bg-gray-100 text-center uppercase text-[10px]" colSpan={6}>
                                                                    {row.label}
                                                                </td>
                                                            </tr>
                                                        );
                                                    } else if (row.type === 'item' && row.data.isOptional) {
                                                        const item = row.data;
                                                        const displayDescription = bqItemEdits[item.id]?.description ?? item.description;
                                                        return (
                                                            <tr key={item.id}>
                                                                <td className="border border-black p-1 text-center align-top text-[10px]">{globalRowCounter++}</td>
                                                                <td className="border border-black p-1 align-top">
                                                                    <div className="font-bold text-[10px] mb-1 leading-tight">{item.itemName}</div>
                                                                </td>
                                                                <td className="border border-black p-1 align-top whitespace-pre-wrap text-[10px] leading-tight">
                                                                    <AutoResizeTextarea
                                                                        value={displayDescription}
                                                                        onChange={(e) => setBQItemEdit(item.id, { description: e.target.value })}
                                                                        className="w-full bg-transparent border-none p-0 text-[10px] text-black whitespace-pre-wrap leading-tight focus:ring-0"
                                                                    />
                                                                </td>
                                                                <td className="border border-black p-1 text-right align-top text-[10px]">{formatNumber(item.price)}</td>
                                                                <td className="border border-black p-1 text-center align-top text-[10px]">{item.qty}</td>
                                                                <td className="border border-black p-1 text-center align-top text-[10px]">{item.uom}</td>
                                                                <td className="border border-black p-1 text-right align-top font-semibold text-[10px]">{formatNumber(item.total)}</td>
                                                            </tr>
                                                        );
                                                    }
                                                    return null;
                                                })}
                                            </tbody>
                                        </table>
                                    )}
                                </div>

                                {/* 4. Footer Section (Last Page Only) */}
                                {isLastPage && (
                                    <div className="mt-4">
                                        {/* Terms & Signature */}
                                        <div className="text-black">
                                            <div className="text-xs mb-6">
                                                <div className="mb-3 flex items-center justify-between">
                                                    <span className="font-bold border-b border-black pb-1 inline-block">TERMS & CONDITIONS:</span>
                                                </div>
                                                <AutoResizeTextarea
                                                    value={displayTerms}
                                                    onChange={handleTermsChange}
                                                    className="w-full text-black bg-transparent border-none p-0 focus:ring-1 focus:ring-blue-200 rounded resize-none overflow-hidden whitespace-pre-wrap"
                                                    style={{ minHeight: '80px', lineHeight: '1.4' }}
                                                    placeholder="Enter Terms & Conditions..."
                                                />
                                            </div>

                                            <div className="flex justify-between items-end text-xs italic">
                                                <div className="w-[50%]"><p>Thank you for your business,</p></div>
                                                <div className="w-[40%] text-center font-bold text-[10px] not-italic"><p>Sign and return to confirm your order.</p></div>
                                            </div>

                                            <div className="h-16"></div>

                                            <div className="flex justify-between items-start text-xs">
                                                <div className="w-[50%] relative">
                                                    <div className="border-t border-black pt-1">
                                                        <div className="text-[10px] space-y-1">
                                                            <p className="font-bold text-xs">{appSettings.companyName}</p>
                                                            <p className="text-blue-600 underline">{appSettings.companyEmail || 'email@example.com'}</p>
                                                            <div className="mt-2">
                                                                <p className="italic mb-1">All cheques should be crossed and made to :</p>
                                                                <p className="font-bold">{appSettings.companyName}</p>
                                                                <p>Bank Name: <span className="font-semibold">{appSettings.bankName}</span></p>
                                                                <p>Bank Account: <span className="font-semibold">{appSettings.bankAccount}</span></p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {appSettings.profileSignature && (
                                                        <img
                                                            src={appSettings.profileSignature}
                                                            alt="Signature"
                                                            className="absolute left-0 bottom-full mb-2 h-16 w-auto object-contain mix-blend-multiply"
                                                            onError={(e) => {
                                                                e.currentTarget.style.display = 'none';
                                                            }}
                                                        />
                                                    )}
                                                </div>

                                                <div className="w-[40%]">
                                                    <div className="border-t border-black pt-1">
                                                        <div className="flex justify-between text-[10px] text-black font-bold mb-4 items-start">
                                                            <div className="flex flex-col"><span>Company Stamp</span><span className="font-normal italic text-[9px] text-gray-500">(if any)</span></div>
                                                            <div className="flex flex-col text-right"><span>Authorized</span><span>Signature</span></div>
                                                        </div>
                                                        <div className="space-y-3 font-bold text-black text-[10px]">
                                                            <div className="flex items-end gap-2"><span className="w-12">Name:</span></div>
                                                            <div className="flex items-end gap-2"><span className="w-12">Mobile:</span></div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    );
};

export default QuotationView;