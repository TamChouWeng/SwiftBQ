import React, { useEffect, useState } from 'react';
import { supabase } from '../store';
import { getPriceValue } from '../utils/priceHelpers';
import { formatNumber } from '../utils/formatters';

/**
 * Read-only "version data link" page (?v=<versionId>), rendered by index.tsx
 * INSTEAD of <App/>, so no login, no AppProvider, no localStorage.
 * It only SELECTs projects / project_versions / bq_items and never touches profiles.
 */

interface Row {
    no: number; category: string; item: string; brand: string; axsku: string; mpn: string;
    description: string; uom: string; qty: number; optional: boolean;
    fob: number; ddp: number; sp: number; rsp: number; total: number;
}

interface Data {
    header: [string, string][];
    rows: Row[];
    totals: [string, number][];
    optionalTotal: number;
    fileBase: string;
}

const tableStyle: React.CSSProperties = { borderCollapse: 'collapse', marginBottom: 16 };

const SharedVersionView: React.FC<{ versionId: string }> = ({ versionId }) => {
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notFound, setNotFound] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setData(null); setError(null); setNotFound(false);
        (async () => {
            try {
                const { data: version, error: vErr } = await supabase
                    .from('project_versions').select('*').eq('id', versionId).maybeSingle();
                if (vErr) throw vErr;
                if (!version) { if (!cancelled) setNotFound(true); return; }

                // Explicit column list: never '*' on projects.
                const { data: project, error: pErr } = await supabase
                    .from('projects')
                    .select('id, project_name, client_name, date, validity_period, quote_id, discount, sst')
                    .eq('id', version.project_id).maybeSingle();
                if (pErr) throw pErr;
                if (!project) { if (!cancelled) setNotFound(true); return; }

                const { data: items, error: iErr } = await supabase
                    .from('bq_items').select('*').eq('version_id', versionId)
                    .order('order_index', { ascending: true }).order('created_at', { ascending: true });
                if (iErr) throw iErr;

                // Same price resolution as QuotationView.activeItems: the version's frozen
                // master snapshot wins over the item's own prices when the master is in it.
                const snapshot: any[] = version.master_list_snapshot || [];
                const rows: Row[] = (items || []).map((it: any, idx: number) => {
                    const master = it.master_id ? snapshot.find(m => m.id === it.master_id) : undefined;
                    const src = master
                        ? { fob: master.rexScFob, ddp: master.rexScDdp, sp: master.rexSp, rsp: master.rexRsp }
                        : { fob: it.rex_sc_fob, ddp: it.rex_sc_ddp, sp: it.rex_sp, rsp: it.rex_rsp };
                    const qty = Number(it.qty) || 0;
                    const rsp = getPriceValue(src.rsp) || 0;
                    return {
                        no: idx + 1, category: it.category || '', item: it.item_name || '', brand: it.brand || '',
                        axsku: it.axsku || '', mpn: it.mpn || '', description: it.description || '', uom: it.uom || '',
                        qty, optional: !!it.is_optional,
                        fob: getPriceValue(src.fob) || 0, ddp: getPriceValue(src.ddp) || 0,
                        sp: getPriceValue(src.sp) || 0, rsp, total: qty * rsp,
                    };
                });

                // Per-version discount/SST after Phase 3; falls back to the project's before it.
                const discount = Number(version.discount ?? project.discount) || 0;
                const sst = Number(version.sst ?? project.sst) || 0;
                const subtotal = rows.filter(r => !r.optional).reduce((a, r) => a + r.total, 0);
                const optionalTotal = rows.filter(r => r.optional).reduce((a, r) => a + r.total, 0);
                const afterDiscount = subtotal - discount;
                const quoteNo = version.quote_no || project.quote_id || '';

                if (cancelled) return;
                document.title = `SwiftBQ · ${project.project_name || ''} · ${version.version_name || ''}`;
                setData({
                    header: [
                        ['Project', project.project_name || ''],
                        ['Client', project.client_name || ''],
                        ['Version', version.version_name || ''],
                        ['Quotation No.', quoteNo],
                        ['Version created', version.created_at ? new Date(version.created_at).toLocaleString() : ''],
                        ['Project date', project.date || ''],
                        ['Validity (days)', String(project.validity_period ?? '')],
                        ['Generated at', new Date().toLocaleString()],
                    ],
                    rows,
                    totals: [
                        ['Subtotal (standard items)', subtotal],
                        ['Discount', discount],
                        ['After discount', afterDiscount],
                        ['SST %', sst],
                        ['SST amount', afterDiscount * sst / 100],
                        ['Grand total', afterDiscount * (1 + sst / 100)],
                    ],
                    optionalTotal,
                    fileBase: String(quoteNo || version.version_name || 'version'),
                });
            } catch (err: any) {
                if (!cancelled) setError(err?.message || String(err));
            }
        })();
        return () => { cancelled = true; };
    }, [versionId, attempt]);

    if (notFound) return <p style={{ padding: 16 }}>Link not found — the version may have been deleted.</p>;
    if (error) return (
        <div style={{ padding: 16 }}>
            <p>Error: {error}</p>
            <button onClick={() => setAttempt(a => a + 1)}>Retry</button>
        </div>
    );
    if (!data) return <p style={{ padding: 16 }}>Loading…</p>;

    const itemHeaders = ['No.', 'Category', 'Item', 'Brand', 'AX SKU', 'MPN', 'Description', 'UOM', 'Qty', 'Optional',
        'REX SC FOB', 'REX SC DDP', 'REX SP', 'REX RSP (unit)', 'REX TRSP (line total)'];
    const rowCells = (r: Row) => [r.no, r.category, r.item, r.brand, r.axsku, r.mpn, r.description, r.uom, r.qty,
        r.optional ? 'Yes' : 'No', r.fob, r.ddp, r.sp, r.rsp, r.total];
    const optionalLabel = 'Optional items total (not in grand total)';

    const downloadCsv = () => {
        const cell = (v: unknown) => '"' + String(v).replace(/"/g, '""') + '"';
        const num = (n: number) => n.toFixed(2);
        const line = (cells: unknown[]) => cells.map(cell).join(',');
        const lines = [
            ...data.header.map(h => line(h)),
            '',
            line(itemHeaders),
            ...data.rows.map(r => line(rowCells(r).map((v, i) => i >= 10 ? num(v as number) : v))),
            '',
            ...data.totals.map(([k, v]) => line([k, num(v)])),
            line([optionalLabel, num(data.optionalTotal)]),
        ];
        // BOM so Excel reads the file as UTF-8 (Chinese / Malay text).
        const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        // Same filename sanitising as the PDF export in QuotationView.
        const safe = data.fileBase.trim().replace(/[\\/:*?"<>|]/g, '-') || 'version';
        a.download = `${safe}_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div style={{ padding: 16, fontFamily: 'sans-serif', fontSize: 13 }}>
            <p><button onClick={downloadCsv}>Download CSV</button></p>

            <table border={1} cellPadding={4} style={tableStyle}>
                <tbody>
                    {data.header.map(([k, v]) => <tr key={k}><th align="left">{k}</th><td>{v}</td></tr>)}
                </tbody>
            </table>

            <table border={1} cellPadding={4} style={tableStyle}>
                <thead><tr>{itemHeaders.map(h => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                    {data.rows.map(r => (
                        <tr key={r.no}>
                            {rowCells(r).map((v, i) => (
                                <td key={i} align={i === 8 || i >= 10 ? 'right' : 'left'}>
                                    {i >= 10 ? formatNumber(v as number) : String(v)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>

            <table border={1} cellPadding={4} style={tableStyle}>
                <tbody>
                    {data.totals.map(([k, v]) => (
                        <tr key={k}>
                            <th align="left">{k === 'Grand total' ? <b>{k}</b> : k}</th>
                            <td align="right">{k === 'SST %' ? `${v}%` : k === 'Grand total' ? <b>{formatNumber(v)}</b> : formatNumber(v)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p>{optionalLabel}: {formatNumber(data.optionalTotal)}</p>
        </div>
    );
};

export default SharedVersionView;
