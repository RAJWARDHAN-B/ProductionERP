import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { fetchProductionReports } from '../../apiClient';
import { ClipboardList, RotateCcw, CheckCircle, AlertCircle, Plus, LogOut, Package, ChevronRight } from 'lucide-react';

export default function ProductionMaterialTab({ session }) {
    const [activeTab, setActiveTab] = useState(() => localStorage.getItem('productionActiveTab') || 'requisition');

    useEffect(() => {
        localStorage.setItem('productionActiveTab', activeTab);
    }, [activeTab]);
    const [rawItems, setRawItems] = useState([]);
    const [myRequisitions, setMyRequisitions] = useState([]);
    const [myReturns, setMyReturns] = useState([]);
    const [partsMap, setPartsMap] = useState({});       // raw_material_id keyed by part_no
    const [productionReports, setProductionReports] = useState([]);
    const [loading, setLoading] = useState(false);

    // Requisition form
    const [reqForm, setReqForm] = useState({
        shift_incharge: '',
        shift: '1',
        item_id: '',
        required_qty: '',
    });
    const [reqSubmitting, setReqSubmitting] = useState(false);
    const [reqMsg, setReqMsg] = useState('');
    const [reqErr, setReqErr] = useState('');

    // Return form
    const [retForm, setRetForm] = useState({
        shift_incharge: '',
        shift: '1',
        item_id: '',
        return_qty: '',
    });
    const [retSubmitting, setRetSubmitting] = useState(false);
    const [retMsg, setRetMsg] = useState('');
    const [retErr, setRetErr] = useState('');

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
        const [itemsRes, reqRes, retRes, partsRes, reports] = await Promise.all([
            supabase.from('items').select('id, item_name, unit, current_stock').order('item_name'),
            supabase.from('material_requisitions').select('*, items(item_name, unit)')
                .eq('requested_by', session.user.id).order('requested_at', { ascending: false }),
            supabase.from('material_returns').select('*, items(item_name, unit)')
                .eq('requested_by', session.user.id).order('requested_at', { ascending: false }),
            supabase.from('parts').select('part_no, gross_weight, raw_material_id').not('raw_material_id', 'is', null),
            fetchProductionReports({ limit: 500 }),
        ]);
        if (itemsRes.data) setRawItems(itemsRes.data);
        if (reqRes.data) setMyRequisitions(reqRes.data);
        if (retRes.data) setMyReturns(retRes.data);
        if (partsRes.data) {
            const map = {};
            partsRes.data.forEach(p => { map[p.part_no] = { grossWeight: p.gross_weight, rawMaterialId: p.raw_material_id }; });
            setPartsMap(map);
        }
        setProductionReports(reports);
        } catch (error) {
            console.error('Failed to load material dashboard data:', error);
            alert(`Failed to load material dashboard data: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    // Generate unique request number
    const genNumber = (prefix) => {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return `${prefix}-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
    };

    const submitRequisition = async (e) => {
        e.preventDefault();
        setReqErr(''); setReqMsg('');
        if (!reqForm.item_id || !reqForm.required_qty || !reqForm.shift_incharge) {
            setReqErr('Please fill all required fields.'); return;
        }
        setReqSubmitting(true);
        const { error } = await supabase.from('material_requisitions').insert([{
            request_number: genNumber('MRQ'),
            shift_incharge: reqForm.shift_incharge,
            shift: Number(reqForm.shift),
            item_id: reqForm.item_id,
            required_qty: Number(reqForm.required_qty),
            status: 'Pending',
            requested_by: session.user.id,
            requested_at: new Date().toISOString(),
        }]);
        if (error) { setReqErr('Failed to submit: ' + error.message); }
        else {
            setReqMsg('Material requisition submitted successfully!');
            setReqForm({ shift_incharge: '', shift: '1', item_id: '', required_qty: '' });
            fetchData();
            setTimeout(() => setReqMsg(''), 4000);
        }
        setReqSubmitting(false);
    };

    const submitReturn = async (e) => {
        e.preventDefault();
        setRetErr(''); setRetMsg('');
        if (!retForm.item_id || !retForm.return_qty || !retForm.shift_incharge) {
            setRetErr('Please fill all required fields.'); return;
        }
        setRetSubmitting(true);
        const { error } = await supabase.from('material_returns').insert([{
            return_number: genNumber('MRT'),
            shift_incharge: retForm.shift_incharge,
            shift: Number(retForm.shift),
            item_id: retForm.item_id,
            return_qty: Number(retForm.return_qty),
            status: 'Pending',
            requested_by: session.user.id,
            requested_at: new Date().toISOString(),
        }]);
        if (error) { setRetErr('Failed to submit: ' + error.message); }
        else {
            setRetMsg('Material return submitted successfully!');
            setRetForm({ shift_incharge: '', shift: '1', item_id: '', return_qty: '' });
            fetchData();
            setTimeout(() => setRetMsg(''), 4000);
        }
        setRetSubmitting(false);
    };

    const statusBadge = (s) => {
        const map = { Pending: 'bg-amber-100 text-amber-800', Approved: 'bg-emerald-100 text-emerald-800', Rejected: 'bg-red-100 text-red-800' };
        return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${map[s] || 'bg-slate-100'}`}>{s}</span>;
    };

    const selectedItem = rawItems.find(i => i.id === reqForm.item_id);

    return (
        <div className="p-6 w-full h-full overflow-y-auto">
            <div className="max-w-5xl mx-auto w-full space-y-6">
                        {/* ── Material Balance Dashboard ── */}
                {(() => {
                    // 1. Sum issued qty per item from approved requisitions
                    const issuedMap = {};
                    myRequisitions
                        .filter(r => r.status === 'Approved' && r.issued_qty)
                        .forEach(r => {
                            const key = r.item_id;
                            if (!issuedMap[key]) {
                                issuedMap[key] = { name: r.items?.item_name || 'Unknown', unit: r.items?.unit || '', issued: 0 };
                            }
                            issuedMap[key].issued += Number(r.issued_qty);
                        });

                    // 2. Compute consumed kg per raw_material_id from production_reports
                    const consumedMap = {};
                    const parseUnits = (remarks) => {
                        const m = remarks?.match(/\[Units: Prod:([^,]+), Rej:([^,]+), End:([^\]]+)\]/);
                        return m ? { prod: m[1], rej: m[2], end: m[3] } : { prod: 'NOS', rej: 'NOS', end: 'NOS' };
                    };
                    const toKg = (value, unit, grossWeight) => {
                        const v = parseFloat(value) || 0;
                        if (unit === 'Kgs') return v;
                        // gross_weight is stored in grams → divide by 1000 to get kg
                        return v * (grossWeight || 0) / 1000;
                    };
                    productionReports.forEach(r => {
                        const partInfo = partsMap[r.part_no];
                        if (!partInfo?.rawMaterialId) return;
                        const units = parseUnits(r.remarks);
                        const kg = toKg(r.actual_production, units.prod, partInfo.grossWeight)
                                 + toKg(r.rejection,         units.rej,  partInfo.grossWeight)
                                 + toKg(r.end_pieces,        units.end,  partInfo.grossWeight);
                        consumedMap[partInfo.rawMaterialId] = (consumedMap[partInfo.rawMaterialId] || 0) + kg;
                    });

                    const balanceItems = Object.entries(issuedMap).map(([itemId, data]) => ({
                        ...data,
                        consumed: consumedMap[itemId] || 0,
                        remaining: data.issued - (consumedMap[itemId] || 0),
                    }));

                    if (balanceItems.length === 0) return null;
                    return (
                        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <Package size={16} className="text-indigo-600" />
                                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-600">Material Balance (Session)</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                {balanceItems.map((b, i) => {
                                    const pct = b.issued > 0 ? Math.max(0, Math.min(100, (b.remaining / b.issued) * 100)) : 0;
                                    const barColor = pct > 50 ? 'bg-emerald-500' : pct > 20 ? 'bg-amber-500' : 'bg-red-500';
                                    return (
                                        <div key={i} className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                                            <p className="text-xs font-bold text-slate-700 truncate" title={b.name}>{b.name}</p>
                                            <div className="flex justify-between text-xs text-slate-500">
                                                <span>Issued: <strong className="text-indigo-600">{b.issued.toFixed(2)} {b.unit}</strong></span>
                                                <span>Consumed: <strong className="text-red-500">{b.consumed.toFixed(2)} {b.unit}</strong></span>
                                            </div>
                                            <div className="w-full bg-slate-200 rounded-full h-2">
                                                <div className={`${barColor} h-2 rounded-full transition-all`} style={{ width: `${pct}%` }} />
                                            </div>
                                            <p className="text-sm font-black text-slate-800">
                                                {b.remaining.toFixed(2)} <span className="text-xs font-bold text-slate-400 uppercase">{b.unit}</span>
                                                <span className="text-xs font-medium text-slate-400 ml-1">remaining</span>
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })()}

                {/* Sub-tab toggle (Removed because it is now in the sidebar) */}

                {activeTab === 'requisition' && (
                    <div className="space-y-6">
                        {/* Requisition Form */}
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="bg-indigo-700 px-6 py-4 flex items-center gap-2">
                                <ClipboardList size={18} className="text-white" />
                                <h2 className="font-bold text-white uppercase tracking-wider text-sm">New Material Requisition Slip</h2>
                            </div>
                            <form onSubmit={submitRequisition} className="p-6 space-y-5">
                                {reqErr && (
                                    <div className="flex items-center gap-3 p-3 bg-red-50 text-red-700 border border-red-200 rounded-lg text-sm">
                                        <AlertCircle size={16} /> {reqErr}
                                    </div>
                                )}
                                {reqMsg && (
                                    <div className="flex items-center gap-3 p-3 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-sm">
                                        <CheckCircle size={16} /> {reqMsg}
                                    </div>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Shift Incharge Name *</label>
                                        <input type="text" required value={reqForm.shift_incharge}
                                            onChange={e => setReqForm({ ...reqForm, shift_incharge: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-medium"
                                            placeholder="Enter shift incharge name" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Shift *</label>
                                        <select value={reqForm.shift} onChange={e => setReqForm({ ...reqForm, shift: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-medium">
                                            <option value="1">Shift 1</option>
                                            <option value="2">Shift 2</option>
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Raw Material Item *</label>
                                        <select required value={reqForm.item_id} onChange={e => setReqForm({ ...reqForm, item_id: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-medium">
                                            <option value="">-- Select Item --</option>
                                            {rawItems.map(i => (
                                                <option key={i.id} value={i.id}>{i.item_name} (Stock: {i.current_stock || 0} {i.unit})</option>
                                            ))}
                                        </select>
                                        {selectedItem && (
                                            <p className="text-xs text-slate-500 mt-1">Current stock: <strong>{selectedItem.current_stock || 0} {selectedItem.unit}</strong></p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Required Quantity *</label>
                                        <input type="number" required min="0.01" step="0.01" value={reqForm.required_qty}
                                            onChange={e => setReqForm({ ...reqForm, required_qty: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-lg"
                                            placeholder="0" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Date &amp; Time</label>
                                        <input type="text" readOnly value={new Date().toLocaleString('en-IN')}
                                            className="w-full px-4 py-2.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-500 font-medium" />
                                    </div>
                                </div>
                                <div className="flex justify-end pt-2">
                                    <button type="submit" disabled={reqSubmitting}
                                        className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-lg font-bold shadow-md transition-colors disabled:opacity-50">
                                        <Plus size={16} /> {reqSubmitting ? 'Submitting...' : 'Submit Requisition'}
                                    </button>
                                </div>
                            </form>
                        </div>

                        {/* My Requisitions History */}
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                                <h3 className="font-bold text-slate-700 text-sm uppercase tracking-wide">My Requisition History</h3>
                            </div>
                            <div className="overflow-auto">
                                <table className="min-w-full divide-y divide-slate-100">
                                    <thead className="bg-slate-50">
                                        <tr>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Request No.</th>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Item</th>
                                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase">Requested</th>
                                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase">Issued</th>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Incharge / Shift</th>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Date</th>
                                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {myRequisitions.length === 0 ? (
                                            <tr><td colSpan={7} className="py-10 text-center text-slate-400">No requisitions submitted yet.</td></tr>
                                        ) : myRequisitions.map(r => (
                                            <tr key={r.id} className="hover:bg-slate-50">
                                                <td className="px-5 py-3 font-bold text-emerald-700 text-sm">{r.request_number}</td>
                                                <td className="px-5 py-3 font-medium text-slate-800">{r.items?.item_name}</td>
                                                <td className="px-5 py-3 text-center">{r.required_qty} <span className="text-xs text-slate-400">{r.items?.unit}</span></td>
                                                <td className="px-5 py-3 text-center font-bold text-emerald-700">{r.issued_qty ?? <span className="text-slate-300">—</span>}</td>
                                                <td className="px-5 py-3 text-sm text-slate-600">{r.shift_incharge} / Shift {r.shift}</td>
                                                <td className="px-5 py-3 text-xs text-slate-500">{new Date(r.requested_at).toLocaleString('en-IN')}</td>
                                                <td className="px-5 py-3 text-center">{statusBadge(r.status)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'return' && (
                    <div className="space-y-6">
                        {/* Return Form */}
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="bg-indigo-700 px-6 py-4 flex items-center gap-2">
                                <RotateCcw size={18} className="text-white" />
                                <h2 className="font-bold text-white uppercase tracking-wider text-sm">Material Return Slip</h2>
                            </div>
                            <form onSubmit={submitReturn} className="p-6 space-y-5">
                                {retErr && (
                                    <div className="flex items-center gap-3 p-3 bg-red-50 text-red-700 border border-red-200 rounded-lg text-sm">
                                        <AlertCircle size={16} /> {retErr}
                                    </div>
                                )}
                                {retMsg && (
                                    <div className="flex items-center gap-3 p-3 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-sm">
                                        <CheckCircle size={16} /> {retMsg}
                                    </div>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Shift Incharge Name *</label>
                                        <input type="text" required value={retForm.shift_incharge}
                                            onChange={e => setRetForm({ ...retForm, shift_incharge: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-medium"
                                            placeholder="Enter shift incharge name" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Shift *</label>
                                        <select value={retForm.shift} onChange={e => setRetForm({ ...retForm, shift: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-medium">
                                            <option value="1">Shift 1</option>
                                            <option value="2">Shift 2</option>
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Item to Return *</label>
                                        <select required value={retForm.item_id} onChange={e => setRetForm({ ...retForm, item_id: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-medium">
                                            <option value="">-- Select Item --</option>
                                            {rawItems.map(i => (
                                                <option key={i.id} value={i.id}>{i.item_name} (Stock: {i.current_stock || 0} {i.unit})</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Return Quantity *</label>
                                        <input type="number" required min="0.01" step="0.01" value={retForm.return_qty}
                                            onChange={e => setRetForm({ ...retForm, return_qty: e.target.value })}
                                            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-lg"
                                            placeholder="0" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Date &amp; Time</label>
                                        <input type="text" readOnly value={new Date().toLocaleString('en-IN')}
                                            className="w-full px-4 py-2.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-500 font-medium" />
                                    </div>
                                </div>
                                <div className="flex justify-end pt-2">
                                    <button type="submit" disabled={retSubmitting}
                                        className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-lg font-bold shadow-md transition-colors disabled:opacity-50">
                                        <RotateCcw size={16} /> {retSubmitting ? 'Submitting...' : 'Submit Return'}
                                    </button>
                                </div>
                            </form>
                        </div>

                        {/* My Returns History */}
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                                <h3 className="font-bold text-slate-700 text-sm uppercase tracking-wide">My Return History</h3>
                            </div>
                            <div className="overflow-auto">
                                <table className="min-w-full divide-y divide-slate-100">
                                    <thead className="bg-slate-50">
                                        <tr>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Return No.</th>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Item</th>
                                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase">Return Qty</th>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Incharge / Shift</th>
                                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Date</th>
                                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {myReturns.length === 0 ? (
                                            <tr><td colSpan={6} className="py-10 text-center text-slate-400">No returns submitted yet.</td></tr>
                                        ) : myReturns.map(r => (
                                            <tr key={r.id} className="hover:bg-slate-50">
                                                <td className="px-5 py-3 font-bold text-amber-700 text-sm">{r.return_number}</td>
                                                <td className="px-5 py-3 font-medium text-slate-800">{r.items?.item_name}</td>
                                                <td className="px-5 py-3 text-center font-bold">{r.return_qty} <span className="text-xs text-slate-400">{r.items?.unit}</span></td>
                                                <td className="px-5 py-3 text-sm text-slate-600">{r.shift_incharge} / Shift {r.shift}</td>
                                                <td className="px-5 py-3 text-xs text-slate-500">{new Date(r.requested_at).toLocaleString('en-IN')}</td>
                                                <td className="px-5 py-3 text-center">{statusBadge(r.status)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
