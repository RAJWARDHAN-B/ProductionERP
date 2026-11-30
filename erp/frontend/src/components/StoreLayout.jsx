import React, { useState, useEffect } from 'react';
import CompanyLogo from './CompanyLogo';
import { supabase } from '../supabaseClient';
import { Package, Search, Box, LogOut, AlertTriangle, ClipboardList, RotateCcw, ChevronRight } from 'lucide-react';

import StoreRawMaterialsTab from './store/StoreRawMaterialsTab';
import StorePipelineSummaryTab from './store/StorePipelineSummaryTab';
import StoreFinishedGoodsTab from './store/StoreFinishedGoodsTab';
import StoreRequisitionsTab from './store/StoreRequisitionsTab';
import StoreReturnsTab from './store/StoreReturnsTab';
import StoreConsumptionTab from './store/StoreConsumptionTab';
import StoreQualityMetricsTab from './store/StoreQualityMetricsTab';

export default function StoreLayout({ session }) {
    const [activeTab, setActiveTab] = useState(() => localStorage.getItem('storeActiveTab') || 'raw');

    useEffect(() => {
        localStorage.setItem('storeActiveTab', activeTab);
    }, [activeTab]);

    const [items, setItems] = useState([]);
    const [finishedGoods, setFinishedGoods] = useState([]);
    const [requisitions, setRequisitions] = useState([]);
    const [returns, setReturns] = useState([]);
    const [wipInventory, setWipInventory] = useState([]);
    const [secondaryReports, setSecondaryReports] = useState([]);
    const [qualityReports, setQualityReports] = useState([]);
    const [partsMap, setPartsMap] = useState({});
    const [productionReports, setProductionReports] = useState([]);
    const [allDispatchRecords, setAllDispatchRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        fetchAll();
    }, [activeTab]);

    const fetchAll = async () => {
        setLoading(true);
        const [rawRes, fgRes, reqRes, retRes, wipRes, partsRes, reportsRes, secRes, dispRes, qrRes] = await Promise.all([
            supabase.from('items').select('*').order('item_name'),
            supabase.from('finished_goods').select('*').order('name'),
            supabase.from('material_requisitions').select('*, items(item_name, unit)').order('requested_at', { ascending: false }),
            supabase.from('material_returns').select('*, items(item_name, unit)').order('requested_at', { ascending: false }),
            supabase.from('wip_production_queue').select('*, production_reports(operator_name, machine_no)').gt('available_qty', 0).order('date', { ascending: false }),
            supabase.from('parts').select('*').order('part_no'),
            supabase.from('production_reports').select('part_no, actual_production, rejection, end_pieces, remarks, machine_no, date').order('created_at', { ascending: false }).limit(1500),
            supabase.from('inspection_secondary_reports').select('sec_part_no, sec_prod_qty, sec_rejection_qty, sec_operation_type, date').not('sec_part_no', 'is', null).order('created_at', { ascending: false }).limit(1500),
            supabase.from('dispatch_records').select('part_no, dispatched_qty, date').order('date', { ascending: false }),
            supabase.from('quality_reports').select('part_no, operation_type, prod_qty, rejection_qty, rework_qty, date').order('created_at', { ascending: false }).limit(1500),
        ]);
        if (rawRes.data) setItems(rawRes.data);
        if (fgRes.data) setFinishedGoods(fgRes.data);
        if (reqRes.data) setRequisitions(reqRes.data);
        if (retRes.data) setReturns(retRes.data);
        if (wipRes.data) setWipInventory(wipRes.data);
        if (partsRes.data) {
            const map = {};
            partsRes.data.forEach(p => {
                const rawQops = p.quality_operations || [];
                const qualityOps = Array.isArray(rawQops) && rawQops.length > 0 && typeof rawQops[0] === 'string'
                    ? rawQops.map(s => ({ stepName: s, reasons: [] }))
                    : rawQops;
                map[p.part_no] = {
                    grossWeight: p.gross_weight,
                    rawMaterialId: p.raw_material_id,
                    ops: p.secondary_operations || [],
                    qualityOps,
                };
            });
            setPartsMap(map);
        }
        if (qrRes.data) setQualityReports(qrRes.data);
        if (reportsRes.data) setProductionReports(reportsRes.data);
        if (secRes.data) setSecondaryReports(secRes.data);
        if (dispRes.data) setAllDispatchRecords(dispRes.data);
        setLoading(false);
    };

    const handleLogout = async () => { await supabase.auth.signOut(); };

    // Low stock items
    const lowStockItems = items.filter(i => Number(i.min_stock) > 0 && Number(i.current_stock || 0) < Number(i.min_stock));
    const pendingReqCount = requisitions.filter(r => r.status === 'Pending').length;
    const pendingRetCount = returns.filter(r => r.status === 'Pending').length;

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
            {/* Header */}
            <header className="bg-slate-900 shadow-lg border-b-4 border-amber-600 z-20">
                <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
                            <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-white tracking-wide leading-tight">Store &amp; Inventory Management</h1>
                            <p className="text-xs text-amber-400 uppercase tracking-widest font-bold">Store Portal</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="hidden md:flex flex-col text-right">
                            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Store</span>
                            <span className="text-sm text-slate-200 font-bold">{session?.user?.email}</span>
                        </div>
                        <button onClick={handleLogout} className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold">
                            <LogOut size={16} /> Sign Out
                        </button>
                    </div>
                </div>
            </header>

            <div className="flex flex-1 overflow-hidden">
                <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
                    <nav className="flex-1 py-4">
                        {[
                            { key: 'raw', label: 'Raw Materials', icon: Package },
                            { key: 'pipeline', label: 'Pipeline Summary', icon: Box },
                            { key: 'finished', label: 'Finished Goods', icon: Box },
                            { key: 'requisitions', label: `Requisitions${pendingReqCount > 0 ? ` (${pendingReqCount})` : ''}`, icon: ClipboardList },
                            { key: 'returns', label: `Returns${pendingRetCount > 0 ? ` (${pendingRetCount})` : ''}`, icon: RotateCcw },
                            { key: 'consumption', label: 'Consumption by Machine', icon: ClipboardList },
                            { key: 'quality_metrics', label: 'Quality Metrics', icon: AlertTriangle },
                        ].map(t => {
                            const Icon = t.icon;
                            const active = activeTab === t.key;
                            return (
                                <button
                                    key={t.key}
                                    onClick={() => setActiveTab(t.key)}
                                    className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${active ? 'bg-amber-600 text-white border-r-4 border-amber-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                                >
                                    <Icon size={17} />
                                    <span>{t.label}</span>
                                    {active && <ChevronRight size={14} className="ml-auto" />}
                                </button>
                            );
                        })}
                    </nav>
                    <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
                        v2.0 · Store Portal
                    </div>
                </aside>

                <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
                    <div className="space-y-4">

                        {/* Low Stock Alerts */}
                        {lowStockItems.length > 0 && (
                            <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-1.5">
                                <div className="flex items-center gap-2 text-red-700 font-bold text-sm mb-2">
                                    <AlertTriangle size={18} /> Low Stock Alerts
                                </div>
                                {lowStockItems.map(i => (
                                    <div key={i.id} className="flex items-center gap-2 text-red-600 text-sm">
                                        <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                                        Order <strong>{i.item_name}</strong> — Current: <strong>{i.current_stock || 0} {i.unit}</strong>, Min: <strong>{i.min_stock} {i.unit}</strong>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                            <div>
                                <h2 className="text-xl font-extrabold text-slate-800">
                                    {activeTab === 'raw' && 'Raw Materials'}
                                    {activeTab === 'pipeline' && 'Pipeline Summary'}
                                    {activeTab === 'finished' && 'Finished Goods'}
                                    {activeTab === 'requisitions' && 'Requisitions'}
                                    {activeTab === 'returns' && 'Returns'}
                                    {activeTab === 'consumption' && 'Consumption by Machine'}
                                    {activeTab === 'quality_metrics' && 'Quality Metrics'}
                                </h2>
                                <p className="text-sm text-slate-500">
                                    {activeTab === 'raw' && 'Manage raw material inventory and minimum stock alerts.'}
                                    {activeTab === 'pipeline' && 'View the current WIP inventory across all production stages.'}
                                    {activeTab === 'finished' && 'Monitor finished goods inventory ready for dispatch.'}
                                    {activeTab === 'requisitions' && 'Review and approve material requisitions.'}
                                    {activeTab === 'returns' && 'Review and approve material returns.'}
                                    {activeTab === 'consumption' && 'Track raw material consumption by machine.'}
                                    {activeTab === 'quality_metrics' && 'View quality metrics and rejection reasons.'}
                                </p>
                            </div>
                            {/* Search only on inventory tabs */}
                            {(activeTab === 'raw' || activeTab === 'finished' || activeTab === 'pipeline') && (
                                <div className="flex gap-3">
                                    <div className="relative w-64">
                                        <input
                                            type="text"
                                            placeholder="Search..."
                                            value={searchTerm}
                                            onChange={e => setSearchTerm(e.target.value)}
                                            className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-sm font-medium p-2 py-2 pl-9 transition-colors shadow-sm outline-none"
                                        />
                                        <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            {/* Content */}
                            <div className="overflow-auto" style={{ maxHeight: 'calc(100vh - 16rem)' }}>
                                {loading ? (
                                    <div className="flex items-center justify-center h-48 text-slate-500 gap-3">
                                        <div className="w-6 h-6 border-4 border-slate-200 border-t-amber-500 rounded-full animate-spin"></div>
                                        <span>Loading...</span>
                                    </div>
                                ) : activeTab === 'raw' ? (
                                    <StoreRawMaterialsTab
                                        items={items}
                                        searchTerm={searchTerm}
                                        fetchAll={fetchAll}
                                    />
                                ) : activeTab === 'pipeline' ? (
                                    <StorePipelineSummaryTab
                                        partsMap={partsMap}
                                        searchTerm={searchTerm}
                                        productionReports={productionReports}
                                        secondaryReports={secondaryReports}
                                        allDispatchRecords={allDispatchRecords}
                                        qualityReports={qualityReports}
                                        finishedGoods={finishedGoods}
                                    />
                                ) : activeTab === 'finished' ? (
                                    <StoreFinishedGoodsTab
                                        finishedGoods={finishedGoods}
                                        searchTerm={searchTerm}
                                    />
                                ) : activeTab === 'requisitions' ? (
                                    <StoreRequisitionsTab
                                        requisitions={requisitions}
                                        items={items}
                                        session={session}
                                        fetchAll={fetchAll}
                                    />
                                ) : activeTab === 'returns' ? (
                                    <StoreReturnsTab
                                        returns={returns}
                                        items={items}
                                        session={session}
                                        fetchAll={fetchAll}
                                    />
                                ) : activeTab === 'consumption' ? (
                                    <StoreConsumptionTab
                                        productionReports={productionReports}
                                        partsMap={partsMap}
                                        items={items}
                                    />
                                ) : activeTab === 'quality_metrics' ? (
                                    <StoreQualityMetricsTab
                                        partsMap={partsMap}
                                        productionReports={productionReports}
                                        secondaryReports={secondaryReports}
                                        qualityReports={qualityReports}
                                    />
                                ) : null}
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
