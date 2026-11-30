import React from 'react';
import { Microscope, Plus, X, Edit2, FileSpreadsheet, PencilLine, Trash2 } from 'lucide-react';
import { SectionHeader } from './qualityUtils';
import InspectionForm from '../production/ProductionSecOpsTab';

export default function QualityInspectionTab({
    inspReports,
    showInspForm, setShowInspForm,
    editingInspReport, setEditingInspReport,
    loadingInsp,
    selectedInspDisplay, setSelectedInspDisplay,
    session,
    fetchInspReports,
    exportInspExcel,
    handleInspDelete
}) {
    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <div>
                    <h2 className="text-xl font-extrabold text-slate-800">Secondary Operations Log</h2>
                    <p className="text-sm text-slate-500">Log and track secondary operation records.</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => { setEditingInspReport(null); setShowInspForm(!showInspForm); }}
                        className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-md text-sm flex items-center gap-2 shadow-sm transition-colors"
                    >
                        {showInspForm && !editingInspReport ? <><X size={16} /> Cancel</> : <><Plus size={16} /> New Entry</>}
                    </button>
                    <button onClick={exportInspExcel}
                        className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-md text-sm flex items-center gap-2 shadow-sm transition-colors border border-slate-600">
                        <FileSpreadsheet size={16} /> Export
                    </button>
                </div>
            </div>

            {showInspForm && (
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <SectionHeader icon={editingInspReport ? Edit2 : Plus} title={editingInspReport ? 'Modify Log Entry' : 'Record New Inspection / Secondary Op'} />
                    <div className="p-6">
                        <InspectionForm
                            initialData={editingInspReport}
                            onSuccess={() => { setShowInspForm(false); setEditingInspReport(null); fetchInspReports(); }}
                            onCancel={() => { setShowInspForm(false); setEditingInspReport(null); }}
                            userId={session?.user?.id}
                        />
                    </div>
                </div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <SectionHeader icon={Microscope} title="Inspection Records" />
                {loadingInsp ? (
                    <div className="py-16 text-center flex flex-col items-center gap-3 text-slate-400">
                        <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-rose-600 animate-spin" />
                        Loading records...
                    </div>
                ) : inspReports.length === 0 ? (
                    <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
                        <PencilLine size={48} className="text-slate-300" />
                        <p className="font-semibold text-lg">No records found</p>
                        <p className="text-sm">Click "New Entry" above to add tracking data.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-max divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-800 text-white">
                                <tr>
                                    <th className="px-4 py-3 text-left text-xs font-bold uppercase sticky left-0 bg-slate-800 border-b border-slate-700">Actions</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold uppercase border-b border-slate-700">Date</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold uppercase border-b border-slate-700">Shift</th>
                                    {['Operator', 'Part No.', 'Barcode', 'Op. Type', 'Machine', 'Prod. Qty', 'Rej. Qty', 'Act. Hrs', 'Remark'].map(h => (
                                        <th key={h} className="px-4 py-3 text-left text-xs font-bold text-amber-300 uppercase bg-slate-800 border-b border-slate-700">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-slate-100">
                                {inspReports.map(r => (
                                    <tr key={r.id} className="hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => setSelectedInspDisplay(r)}>
                                        <td className="px-4 py-3 sticky left-0 bg-white" onClick={e => e.stopPropagation()}>
                                            <div className="flex gap-2">
                                                <button onClick={() => { setEditingInspReport(r); setShowInspForm(true); }} className="text-blue-600 hover:text-white hover:bg-blue-600 bg-blue-50 p-1.5 rounded transition-colors"><Edit2 size={14} /></button>
                                                <button onClick={() => handleInspDelete(r.id)} className="text-red-500 hover:text-white hover:bg-red-500 bg-red-50 p-1.5 rounded transition-colors"><Trash2 size={14} /></button>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{r.date}</td>
                                        <td className="px-4 py-3 text-slate-500 font-bold whitespace-nowrap">{r.shift}</td>
                                        <td className="px-4 py-3 text-amber-900 font-medium whitespace-nowrap bg-amber-50/20">{r.sec_operator_name || '—'}</td>
                                        <td className="px-4 py-3 text-amber-800 whitespace-nowrap bg-amber-50/20">{r.sec_part_no || '—'}</td>
                                        <td className="px-4 py-3 text-amber-600 font-mono whitespace-nowrap bg-amber-50/20">{r.sec_barcode || '—'}</td>
                                        <td className="px-4 py-3 text-amber-700 max-w-[120px] truncate bg-amber-50/20" title={r.sec_operation_type}>{r.sec_operation_type || '—'}</td>
                                        <td className="px-4 py-3 font-bold text-amber-900 whitespace-nowrap bg-amber-50/20">{r.sec_machine_name || '—'}</td>
                                        <td className="px-4 py-3 font-bold text-emerald-600 whitespace-nowrap bg-amber-50/20">{r.sec_prod_qty || '—'}</td>
                                        <td className="px-4 py-3 font-bold text-red-500 whitespace-nowrap bg-amber-50/20">{r.sec_rejection_qty || '—'}</td>
                                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap bg-amber-50/20">{r.sec_actual_output_hrs || '—'}</td>
                                        <td className="px-4 py-3 text-slate-500 max-w-[120px] truncate bg-amber-50/20" title={r.sec_remark}>{r.sec_remark || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className="text-xs text-slate-400 text-right px-6 py-2">{inspReports.length} records displayed</p>
            </div>

            {/* Inspection Details Modal */}
            {selectedInspDisplay && (
                <div className="fixed inset-0 bg-slate-900 bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={() => setSelectedInspDisplay(null)}>
                    <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                        <div className="bg-slate-900 px-6 py-4 flex justify-between items-center sticky top-0 z-10">
                            <h2 className="text-white font-bold tracking-widest">INSPECTION & SECONDARY OPS DETAILS</h2>
                            <button onClick={() => setSelectedInspDisplay(null)} className="text-slate-400 hover:text-white transition-colors bg-slate-800 p-1.5 rounded">✕</button>
                        </div>
                        <div className="p-6">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-8 border-b border-slate-200 pb-6">
                                <div><p className="text-xs font-bold text-slate-500 uppercase">Date</p><p className="font-semibold text-slate-900">{selectedInspDisplay.date}</p></div>
                                <div><p className="text-xs font-bold text-slate-500 uppercase">Shift</p><p className="font-semibold text-slate-900">{selectedInspDisplay.shift}</p></div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="bg-blue-50/50 border border-blue-100 rounded-lg p-5">
                                    <h3 className="text-sm font-extrabold text-blue-800 uppercase tracking-widest mb-4 border-b border-blue-200 pb-2">Inspection Data</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div><p className="text-xs font-bold text-blue-600/70 uppercase">Operator</p><p className="font-semibold text-blue-900">{selectedInspDisplay.insp_operator_name || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-blue-600/70 uppercase">Part No.</p><p className="font-semibold text-blue-900">{selectedInspDisplay.insp_part_no || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-blue-600/70 uppercase">Barcode</p><p className="font-mono text-blue-800">{selectedInspDisplay.insp_barcode || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-blue-600/70 uppercase">Nature of Work</p><p className="font-medium text-blue-900">{selectedInspDisplay.insp_nature_of_work || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-emerald-600 uppercase">OK Qty</p><p className="font-black text-emerald-700 text-lg">{selectedInspDisplay.insp_ok_qty || 0}</p></div>
                                        <div><p className="text-xs font-bold text-red-500 uppercase">Rejection Qty</p><p className="font-black text-red-600 text-lg">{selectedInspDisplay.insp_rejection_qty || 0}</p></div>
                                        <div><p className="text-xs font-bold text-amber-500 uppercase">Rework Qty</p><p className="font-black text-amber-600 text-lg">{selectedInspDisplay.insp_rework_qty || 0}</p></div>
                                        <div><p className="text-xs font-bold text-blue-600/70 uppercase">Act. Output Hrs</p><p className="font-mono text-blue-900">{selectedInspDisplay.insp_actual_output_hrs || '—'}</p></div>
                                    </div>
                                </div>
                                <div className="bg-amber-50/50 border border-amber-100 rounded-lg p-5">
                                    <h3 className="text-sm font-extrabold text-amber-800 uppercase tracking-widest mb-4 border-b border-amber-200 pb-2">Secondary Operations Data</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div><p className="text-xs font-bold text-amber-700/70 uppercase">Operator</p><p className="font-semibold text-amber-900">{selectedInspDisplay.sec_operator_name || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-amber-700/70 uppercase">Part No.</p><p className="font-semibold text-amber-900">{selectedInspDisplay.sec_part_no || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-amber-700/70 uppercase">Barcode</p><p className="font-mono text-amber-800">{selectedInspDisplay.sec_barcode || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-amber-700/70 uppercase">Machine Name</p><p className="font-bold text-amber-900">{selectedInspDisplay.sec_machine_name || '—'}</p></div>
                                        <div className="col-span-2"><p className="text-xs font-bold text-amber-700/70 uppercase">Operation Type</p><p className="font-medium text-amber-900">{selectedInspDisplay.sec_operation_type || '—'}</p></div>
                                        <div><p className="text-xs font-bold text-emerald-600 uppercase">Production Qty</p><p className="font-black text-emerald-700 text-lg">{selectedInspDisplay.sec_prod_qty || 0}</p></div>
                                        <div><p className="text-xs font-bold text-red-500 uppercase">Rejection Qty</p><p className="font-black text-red-600 text-lg">{selectedInspDisplay.sec_rejection_qty || 0}</p></div>
                                        <div><p className="text-xs font-bold text-amber-700/70 uppercase">Act. Output Hrs</p><p className="font-mono text-amber-900">{selectedInspDisplay.sec_actual_output_hrs || '—'}</p></div>
                                        <div className="col-span-2 mt-2"><p className="text-xs font-bold text-slate-500 uppercase">Remark</p><div className="bg-white/60 p-2 rounded border border-amber-200/50 text-sm italic text-amber-900">{selectedInspDisplay.sec_remark || 'No remark added.'}</div></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
