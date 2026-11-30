import React, { useState, useEffect } from 'react';
import { deleteProductionReport, fetchProductionReports } from '../../apiClient';
import { Clock, Trash2 } from 'lucide-react';
import { Badge, EmptyState } from './adminComponents';

export default function AdminReportsTab() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterShift, setFilterShift] = useState('');
  const [selectedReportDisplay, setSelectedReportDisplay] = useState(null);

  useEffect(() => { fetchReports(); }, []);

  const fetchReports = async () => {
    setLoading(true);
    try {
      setReports(await fetchProductionReports());
    } catch (error) {
      console.error('Error fetching production reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Permanently delete this production record?')) return;
    try {
      await deleteProductionReport(id);
      await fetchReports();
    } catch (error) {
      alert(error.message);
    }
  };

  const filtered = reports.filter(r => {
    const q = search.toLowerCase();
    const matchSearch = !q || r.machine_no?.toLowerCase().includes(q) || r.operator_name?.toLowerCase().includes(q) || r.part_no?.toLowerCase().includes(q);
    const matchShift = !filterShift || r.shift === filterShift;
    return matchSearch && matchShift;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">Production Submissions</h2>
          <p className="text-sm text-slate-500">All operator-submitted records with timestamps and submitter info</p>
        </div>
        <div className="flex gap-3">
          <input
            className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 w-48"
            placeholder="Search machine, operator..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select
            className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            value={filterShift}
            onChange={e => setFilterShift(e.target.value)}
          >
            <option value="">All Shifts</option>
            <option value="1st">1st Shift</option>
            <option value="2nd">2nd Shift</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center flex flex-col items-center gap-3 text-slate-400">
            <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-emerald-600 animate-spin" />
            Loading records...
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState message="No records found." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-800 text-white">
                <tr>
                  {['Submitted At', 'Submitted By', 'Date', 'Shift', 'Machine', 'Operator', 'Part No', 'Barcode', 'Prod/Hr', 'Actual', 'Avail Hrs', 'Output Hrs', 'Util %', 'Absent Ops', 'Remarks', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {filtered.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => setSelectedReportDisplay(r)}>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                        <Clock size={13} className="text-emerald-600 flex-shrink-0" />
                        <span className="text-xs">{new Date(r.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded font-mono">
                        {r.user_id ? r.user_id.substring(0, 8) + '…' : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-800">{r.date}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant={r.shift === '1st' ? 'amber' : 'blue'}>{r.shift} Shift</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-black text-slate-900">{r.machine_no}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-800">{r.operator_name}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-slate-700">{r.part_no}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-slate-500">{r.barcode || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{r.prod_per_hr}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-black text-emerald-600">{r.actual_production}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{r.available_hours}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-slate-600">{r.output_hours}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant={r.utilization >= 100 ? 'green' : r.utilization >= 70 ? 'blue' : r.utilization >= 50 ? 'amber' : 'red'}>
                        {r.utilization}%
                      </Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                      {Array.isArray(r.absent_operators) && r.absent_operators.length > 0
                        ? r.absent_operators.join(', ')
                        : '—'}
                    </td>
                    <td className="px-4 py-3 max-w-[200px]">
                      <span className="text-xs text-slate-500 truncate block" title={r.remarks}>{r.remarks || '—'}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(r.id); }}
                        className="text-red-500 hover:text-white hover:bg-red-500 p-1.5 rounded transition-colors"
                        title="Delete record"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="text-xs text-slate-400 text-right">{filtered.length} records displayed</p>

      {/* DETAILS MODAL */}
      {selectedReportDisplay && (
        <div className="fixed inset-0 bg-slate-900 bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={() => setSelectedReportDisplay(null)}>
           <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
              <div className="bg-slate-900 px-6 py-4 flex justify-between items-center sticky top-0">
                 <h2 className="text-white font-bold tracking-widest flex items-center gap-2">PRODUCTION DETAILS</h2>
                 <button onClick={() => setSelectedReportDisplay(null)} className="text-slate-400 hover:text-white transition-colors bg-slate-800 p-1.5 rounded">✕</button>
              </div>
              <div className="p-6 grid grid-cols-2 sm:grid-cols-3 gap-6">
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Date</p>
                    <p className="font-semibold text-slate-900">{selectedReportDisplay.date}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Shift</p>
                    <p className="font-semibold text-slate-900">{selectedReportDisplay.shift}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Machine No</p>
                    <p className="font-black text-slate-900">{selectedReportDisplay.machine_no}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Part No</p>
                    <p className="font-semibold text-slate-900">{selectedReportDisplay.part_no}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Barcode No.</p>
                     <p className="text-slate-700">{selectedReportDisplay.barcode || '—'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Operator Name</p>
                    <p className="font-semibold text-slate-900">{selectedReportDisplay.operator_name}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Prod/hr (Cycle time)</p>
                     <p className="text-slate-700">{selectedReportDisplay.prod_per_hr}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Available M/c hrs</p>
                    <p className="text-slate-700">{selectedReportDisplay.available_hours} hours</p>
                 </div>
                 {selectedReportDisplay.why_reason && (
                 <div className="col-span-2 sm:col-span-1 border border-amber-200 bg-amber-50 p-2 rounded">
                    <p className="text-xs font-bold text-amber-700 uppercase">Why Shortfall</p>
                    <p className="text-amber-900 font-medium">{selectedReportDisplay.why_reason}</p>
                 </div>
                 )}
                 <div>
                    <p className="text-xs font-bold text-emerald-600 uppercase">Acceptance (Actual)</p>
                    <p className="font-black text-emerald-600 text-lg">{selectedReportDisplay.actual_production} {selectedReportDisplay.remarks && selectedReportDisplay.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-red-600 uppercase">Failure (Rejection)</p>
                    <p className="font-bold text-red-600 text-lg">{selectedReportDisplay.rejection} {selectedReportDisplay.remarks && selectedReportDisplay.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-blue-600 uppercase">End Qty</p>
                     <p className="font-bold text-blue-600 text-lg">{selectedReportDisplay.end_pieces} {selectedReportDisplay.remarks && selectedReportDisplay.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Machine Util %</p>
                    <p className="text-slate-700">{selectedReportDisplay.utilization}%</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Actual Output Hrs</p>
                    <p className="text-slate-700">{selectedReportDisplay.output_hours}</p>
                 </div>
                 <div className="col-span-2 sm:col-span-3 border-t border-slate-200 pt-4 mt-2">
                    <p className="text-xs font-bold text-slate-500 uppercase mb-2">Remarks / Details</p>
                    <div className="bg-slate-50 p-3 rounded border border-slate-200 text-sm whitespace-pre-wrap">
                       {selectedReportDisplay.remarks ? selectedReportDisplay.remarks.replace(/\[Unit:.*?\] \|? ?/, '') : 'No remarks recorded.'}
                       {selectedReportDisplay.machine_status ? `\nMachine Status: ${selectedReportDisplay.machine_status}` : ''}
                    </div>
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
