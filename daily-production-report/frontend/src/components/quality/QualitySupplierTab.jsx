import React from 'react';
import { PackageCheck, ShieldCheck, XCircle, CheckCircle } from 'lucide-react';
import { SectionHeader } from './qualityUtils';

export default function QualitySupplierTab({
    grns,
    selectedGrn,
    grnItems,
    itemStatuses,
    loadingInvoices,
    handleSelectGrn,
    handleItemStatus,
    allOk,
    handleAllOk,
    handleHold,
    processing
}) {
    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-xl font-extrabold text-slate-800">Supplier GRN QC</h2>
                <p className="text-sm text-slate-500">Inspect and approve incoming supplier GRNs before adding to store and invoicing.</p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-1 space-y-3">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <SectionHeader icon={PackageCheck} title="Pending Checks" />
                        <div className="p-4 space-y-2">
                            {loadingInvoices ? (
                                <p className="text-slate-500 text-sm text-center py-4">Loading...</p>
                            ) : grns.length === 0 ? (
                                <div className="text-center text-slate-500 py-6">
                                    <PackageCheck size={32} className="mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">No pending GRNs for QC.</p>
                                </div>
                            ) : grns.map(grn => (
                                <button key={grn.id} onClick={() => handleSelectGrn(grn)}
                                    className={`w-full text-left p-4 rounded-xl border transition-all ${selectedGrn?.id === grn.id ? 'border-rose-500 bg-rose-50 shadow-md' : 'border-slate-200 bg-white hover:border-rose-300 hover:shadow-sm'}`}>
                                    <div className="flex justify-between items-start">
                                        <div className="font-bold text-slate-800">{grn.grn_number}</div>
                                        {grn.qc_status === 'hold' && <span className="bg-amber-100 text-amber-800 text-[10px] px-2 py-0.5 rounded font-bold">HOLD</span>}
                                    </div>
                                    <div className="text-xs text-slate-500 mt-1">Supplier: {grn.supplier_name}</div>
                                    <div className="text-xs text-slate-500 mt-0.5">PO: <span className="font-mono text-indigo-600">{grn.purchase_orders?.po_number}</span></div>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-2">
                    {selectedGrn ? (
                        <div className="bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
                            <SectionHeader icon={ShieldCheck} title={`GRN QC — ${selectedGrn.grn_number}`} />
                            <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 border-b border-slate-200">
                                <div><span className="text-xs uppercase text-slate-500 font-bold block">GRN No.</span><span className="font-bold text-slate-800">{selectedGrn.grn_number}</span></div>
                                <div><span className="text-xs uppercase text-slate-500 font-bold block">PO No.</span><span className="font-bold text-indigo-700">{selectedGrn.purchase_orders?.po_number}</span></div>
                                <div><span className="text-xs uppercase text-slate-500 font-bold block">Supplier</span><span className="font-medium text-slate-700">{selectedGrn.supplier_name}</span></div>
                                <div><span className="text-xs uppercase text-slate-500 font-bold block">Date</span><span className="font-medium text-slate-700">{new Date(selectedGrn.grn_date).toLocaleDateString()}</span></div>
                            </div>
                            <div className="p-6 space-y-4">
                                {grnItems.map(item => (
                                    <div key={item.id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-slate-50 border border-slate-200 p-4 rounded-lg gap-4">
                                        <div>
                                            <div className="font-bold text-slate-800">{item.item_name}</div>
                                            <div className="text-sm text-slate-500 mt-1">Qty: <span className="font-black text-indigo-600">{item.quantity}</span> {item.unit}</div>
                                        </div>
                                        <div className="flex gap-2 w-full sm:w-auto">
                                            <button onClick={() => handleItemStatus(item.id, 'NOT OK')} className={`flex-1 sm:flex-none px-4 py-2 rounded font-bold text-sm flex justify-center items-center gap-1 transition-colors ${itemStatuses[item.id] === 'NOT OK' ? 'bg-red-600 text-white shadow-md' : 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'}`}>
                                                <XCircle size={16} /> NOT OK
                                            </button>
                                            <button onClick={() => handleItemStatus(item.id, 'OK')} className={`flex-1 sm:flex-none px-4 py-2 rounded font-bold text-sm flex justify-center items-center gap-1 transition-colors ${itemStatuses[item.id] === 'OK' ? 'bg-emerald-600 text-white shadow-md' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200'}`}>
                                                <CheckCircle size={16} /> OK
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="p-6 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
                                <div className="text-sm text-slate-500">
                                    {allOk ? <span className="font-bold text-emerald-600">All items marked OK. Ready to approve.</span> : <span>Review all items to approve.</span>}
                                </div>
                                <div className="flex gap-3">
                                    <button onClick={handleHold} disabled={processing} className="px-5 py-2 border border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 font-bold rounded shadow-sm disabled:opacity-50">Put on Hold</button>
                                    <button onClick={handleAllOk} disabled={!allOk || processing} className="px-6 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded shadow-md disabled:opacity-50 disabled:bg-slate-300">Approve & Add to Store</button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-white border border-slate-200 rounded-xl flex flex-col items-center justify-center p-12 h-full min-h-[300px] text-slate-400">
                            <ShieldCheck size={48} className="mb-4 opacity-20" />
                            <p className="font-medium text-lg">Select a GRN</p>
                            <p className="text-sm">Choose a pending GRN from the list to start quality check.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
