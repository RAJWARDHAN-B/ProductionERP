import { useState, useEffect, Fragment } from 'react';
import { supabase } from '../../supabaseClient';
import { deleteProductionReport, fetchProductionReports } from '../../apiClient';
import { LogOut, FileSpreadsheet, Plus, Trash2, Edit2, HardHat, TrendingUp, Clock, Factory, Filter, ChevronDown, ChevronRight } from 'lucide-react';
import ReportForm from '../ReportForm';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export default function ProductionReportTab({ session }) {
  const [reports, setReports] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingReport, setEditingReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedReportDisplay, setSelectedReportDisplay] = useState(null);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDate, setExportDate] = useState(new Date().toISOString().split('T')[0]);
  const [exportShift, setExportShift] = useState('both');

  const toggleGroup = (key) => {
    setExpandedGroups(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Filters
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterShift, setFilterShift] = useState('both'); // 'both', '1st', '2nd'

  const filteredReports = reports.filter(r => {
    let match = true;
    if (filterStartDate && r.date < filterStartDate) match = false;
    if (filterEndDate && r.date > filterEndDate) match = false;
    if (filterShift !== 'both' && r.shift !== filterShift) match = false;
    return match;
  });

  const groupedReports = filteredReports.reduce((acc, r) => {
    const key = `${r.date}_${r.shift}`;
    if (!acc[key]) {
      acc[key] = {
        key,
        date: r.date,
        shift: r.shift,
        totalProdHr: 0,
        totalAcceptance: 0,
        totalFailure: 0,
        totalOutputHrs: 0,
        totalUtil: 0,
        entries: []
      };
    }
    acc[key].entries.push(r);
    acc[key].totalProdHr += r.prod_per_hr || 0;
    acc[key].totalAcceptance += r.actual_production || 0;
    acc[key].totalFailure += r.rejection || 0;
    acc[key].totalOutputHrs += Number(r.output_hours) || 0;
    acc[key].totalUtil += Number(r.utilization) || 0;
    return acc;
  }, {});

  const groupedArray = Object.values(groupedReports).map(g => {
    const n = g.entries.length;
    g.avgOutputHrs = n ? (g.totalOutputHrs / n).toFixed(2) : 0;
    g.avgUtil = n ? (g.totalUtil / n).toFixed(2) : 0;
    return g;
  });

  groupedArray.sort((a, b) => {
    if (a.date !== b.date) return new Date(b.date) - new Date(a.date);
    return a.shift.localeCompare(b.shift);
  });

  useEffect(() => {
    fetchReports();
  }, [session]);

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
    if (!window.confirm("Delete record permanently?")) return;
    try {
      await deleteProductionReport(id);
      await fetchReports();
    } catch (error) {
      alert(error.message);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const exportExcel = async () => {
    try {
      const exportReports = reports.filter(r => {
        let match = true;
        if (exportDate && r.date !== exportDate) match = false;
        if (exportShift !== 'both' && r.shift !== exportShift) match = false;
        return match;
      });

      if (exportReports.length === 0) {
        alert("No records found for the selected date and shift.");
        return;
      }

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Daily Production Report');

      const dateObj = new Date(exportDate);
      const today = exportDate ? dateObj.toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB');
      const shiftLabel = exportShift === 'both' ? 'Both' : exportShift;

      // ── Fetch & embed logo ──
      const logoResp = await fetch('/GABRIL-LOGO-removebg.png');
      const logoBuffer = await logoResp.arrayBuffer();
      const logoId = wb.addImage({ buffer: logoBuffer, extension: 'png' });
      // Pin logo to top-left: cols A-C (0-2), rows 1-3 (0-2)
      ws.addImage(logoId, {
        tl: { col: 0, row: 0 },
        br: { col: 3, row: 3 },
        editAs: 'oneCell',
      });
      // Reserve rows 1-3 height for logo
      ws.getRow(1).height = 30;
      ws.getRow(2).height = 28;
      ws.getRow(3).height = 28;

      // ── Rows 1-3: title/meta in cols D onward ──
      const titleStyle = { bold: true, size: 13 };
      ws.getCell('D1').value = 'GABRIL INDUSTRIES PVT. LTD.';
      ws.getCell('D1').font = { bold: true, size: 14 };
      ws.getCell('M1').value = 'Doc No: GIPL/PROD/F/22';
      ws.getCell('D2').value = 'DAILY PRODUCTION REPORT';
      ws.getCell('D2').font = titleStyle;
      ws.getCell('M2').value = `Date : ${today}`;
      ws.getCell('M3').value = `Shift : ${shiftLabel}`;

      // ── Row 4: Column headers ──
      const headers = [
        'M/C No', 'Part No', 'Barcode No', 'Prod/Hr', 'Actual Production', 'Operator Name',
        'Available M/C Hrs', 'Rejection', 'End Pieces', 'Machine Utilization %', 'Actual Output Hrs', 'Remark', 'Machine Status',
      ];
      const hdrRow = ws.getRow(4);
      headers.forEach((h, i) => {
        const cell = hdrRow.getCell(i + 1);
        cell.value = h;
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin' }, bottom: { style: 'thin' },
          left: { style: 'thin' }, right: { style: 'thin' },
        };
      });
      hdrRow.height = 30;

      // ── Data rows (appended after row 4) ──
      let totalProdHr = 0, totalActual = 0, totalUtil = 0, totalOutHrs = 0;

      exportReports.forEach((r, idx) => {
        let prodUnit = 'pcs', rejUnit = 'pcs', endUnit = 'pcs';
        const newUnitMatch = r.remarks && r.remarks.match(/\[Units: Prod:([^,]+), Rej:([^,]+), End:([^\]]+)\]/);
        if (newUnitMatch) {
          prodUnit = newUnitMatch[1].toLowerCase();
          rejUnit = newUnitMatch[2].toLowerCase();
          endUnit = newUnitMatch[3].toLowerCase();
        } else {
          const oldUnit = r.remarks && r.remarks.includes('[Unit: Kgs]') ? 'kgs' : (r.remarks && r.remarks.includes('[Unit: NOS]') ? 'nos' : 'pcs');
          prodUnit = oldUnit; rejUnit = oldUnit; endUnit = oldUnit;
        }
        const cleanRemark = (r.remarks || '').replace(/\[Units?:.*?\] \|? ?/, '').trim();

        totalProdHr += r.prod_per_hr || 0;
        totalActual += r.actual_production || 0;
        totalUtil += r.utilization || 0;
        totalOutHrs += Number(r.output_hours) || 0;

        const row = ws.addRow([
          r.machine_no, r.part_no, r.barcode || '',
          r.prod_per_hr, `${r.actual_production} ${prodUnit}`, r.operator_name,
          r.available_hours, `${r.rejection} ${rejUnit}`, `${r.end_pieces} ${endUnit}`,
          `${r.utilization}%`, r.output_hours,
          cleanRemark || r.why_reason || '', r.machine_status || '',
        ]);
        const bgColor = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
        row.eachCell({ includeEmpty: true }, cell => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
          cell.border = {
            top: { style: 'hair' }, bottom: { style: 'hair' },
            left: { style: 'hair' }, right: { style: 'hair' },
          };
        });
      });

      // ── Totals / Averages / Footer ──
      const n = exportReports.length || 1;
      ws.addRow([]);
      const tRow = ws.addRow(['', '', '', 'TOTAL', totalActual, '', '', '', '', '', totalOutHrs.toFixed(2), '', '']);
      tRow.font = { bold: true };
      tRow.eachCell({ includeEmpty: true }, cell => {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'hair' }, bottom: { style: 'hair' },
          left: { style: 'hair' }, right: { style: 'hair' },
        };
      });

      const aRow = ws.addRow(['', '', '', 'AVERAGE', '', '', '', '', '', `${(totalUtil / n).toFixed(1)}%`, `${(totalOutHrs / n).toFixed(2)}`, '', '']);
      aRow.font = { bold: true };
      aRow.eachCell({ includeEmpty: true }, cell => {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'hair' }, bottom: { style: 'hair' },
          left: { style: 'hair' }, right: { style: 'hair' },
        };
      });
      ws.addRow([]);

      const shiftIncharge = window.prompt("Enter Shift Incharge Name (Leave blank to omit):", "") || "";
      const prodIncharge = window.prompt("Enter Production Incharge Name (Leave blank to omit):", "") || "";
      const remHdr = ws.addRow(['ADDITIONAL REMARK']);
      remHdr.font = { bold: true };
      ws.addRow(['ABSENT', exportReports.length > 0 && exportReports[0].absent_operators?.length ? exportReports[0].absent_operators.join(', ') : 'NIL']);
      ws.addRow([]);
      ws.addRow(['SHIFT INCHARGE SIGN', shiftIncharge, '', '', '', '', 'PRODUCTION INCHARGE', prodIncharge]);

      // ── Column widths ──
      ws.columns = [
        { width: 10 }, { width: 16 }, { width: 20 }, { width: 9 }, { width: 17 },
        { width: 20 }, { width: 17 }, { width: 11 }, { width: 11 },
        { width: 20 }, { width: 15 }, { width: 22 }, { width: 18 },
      ];

      // ── Download ──
      const buffer = await wb.xlsx.writeBuffer();
      saveAs(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `Gabril_Daily_Production_${today.replace(/\//g, '-')}.xlsx`
      );
    } catch (error) {
      console.error('Export failed', error);
      alert('Export failed: ' + error.message);
    }
  };

  // Dashboard Stats
  const totalProdHr = filteredReports.reduce((acc, r) => acc + (r.prod_per_hr || 0), 0);
  const totalActual = filteredReports.reduce((acc, r) => acc + (r.actual_production || 0), 0);
  const avgOutputHrs = filteredReports.length ? (filteredReports.reduce((acc, r) => acc + (Number(r.output_hours) || 0), 0) / filteredReports.length).toFixed(2) : 0;
  const avgUtil = filteredReports.length ? (filteredReports.reduce((acc, r) => acc + (Number(r.utilization) || 0), 0) / filteredReports.length).toFixed(2) : 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-slate-50">
        <div className="max-w-7xl mx-auto w-full space-y-8">

        {/* STATS KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-slate-700 flex items-center gap-4">
            <div className="bg-slate-100 p-3 rounded-lg"><Factory className="text-slate-600" size={24} /></div>
            <div>
              <h3 className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Prod/Hr</h3>
              <p className="text-3xl font-extrabold text-slate-900">{totalProdHr}</p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-emerald-500 flex items-center gap-4">
            <div className="bg-emerald-50 p-3 rounded-lg"><TrendingUp className="text-emerald-600" size={24} /></div>
            <div>
              <h3 className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Acceptance</h3>
              <p className="text-3xl font-extrabold text-slate-900">{totalActual}</p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-blue-500 flex items-center gap-4">
            <div className="bg-blue-50 p-3 rounded-lg"><Clock className="text-blue-600" size={24} /></div>
            <div>
              <h3 className="text-slate-500 text-xs font-bold uppercase tracking-wider">Avg Output Hrs</h3>
              <p className="text-3xl font-extrabold text-slate-900">{avgOutputHrs}<span className="text-lg text-slate-500 font-medium ml-1">hrs</span></p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-amber-500 flex items-center gap-4">
            <div className="bg-amber-50 p-3 rounded-lg"><HardHat className="text-amber-600" size={24} /></div>
            <div>
              <h3 className="text-slate-500 text-xs font-bold uppercase tracking-wider">Avg Utilization</h3>
              <p className="text-3xl font-extrabold text-slate-900">{avgUtil}<span className="text-lg text-slate-500 font-medium ml-1">%</span></p>
            </div>
          </div>
        </div>

        {/* CONTROLS */}
        <div className="bg-slate-900 rounded-xl shadow-md p-4 flex flex-col sm:flex-row justify-between items-center gap-4 border border-slate-800">
          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <h2 className="text-lg font-bold text-white tracking-widest pl-2">PRODUCTION REGISTRY</h2>

            {/* FILTERS */}
            <div className="flex flex-wrap items-center gap-2 bg-slate-800 p-2 rounded-lg border border-slate-700">
              <Filter size={16} className="text-slate-400 ml-1" />
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                className="bg-slate-900 text-sm text-slate-200 border border-slate-600 rounded px-2 py-1 outline-none focus:border-indigo-500"
                title="Start Date"
              />
              <span className="text-slate-400 text-xs font-bold">TO</span>
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                className="bg-slate-900 text-sm text-slate-200 border border-slate-600 rounded px-2 py-1 outline-none focus:border-indigo-500"
                title="End Date"
              />
              <select
                value={filterShift}
                onChange={(e) => setFilterShift(e.target.value)}
                className="bg-slate-900 text-sm text-slate-200 border border-slate-600 rounded px-2 py-1 outline-none focus:border-indigo-500"
              >
                <option value="both">Both Shifts</option>
                <option value="1st">Shift 1</option>
                <option value="2nd">Shift 2</option>
              </select>
            </div>
          </div>

          <div className="flex gap-4 w-full sm:w-auto justify-end">
            <button
              onClick={() => { setEditingReport(null); setShowForm(!showForm); }}
              className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2.5 rounded-md font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow transition-colors"
            >
              {showForm && !editingReport ? 'CANCEL ENTRY' : <><Plus size={18} strokeWidth={3} /> NEW ENTRY</>}
            </button>
            <button
              onClick={() => setShowExportModal(true)}
              className="w-full sm:w-auto bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 px-6 py-2.5 rounded-md font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow transition-colors"
            >
              <FileSpreadsheet size={18} /> EXPORT REPORT
            </button>
          </div>
        </div>

        {showForm && (
          <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
            <div className="bg-slate-100 border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-extrabold text-slate-800 uppercase tracking-widest flex items-center gap-2">
                <Edit2 size={18} className="text-slate-500" />
                {editingReport ? 'Modify Record' : 'Record New Production'}
              </h2>
            </div>
            <div className="p-6">
              <ReportForm
                initialData={editingReport}
                onSuccess={() => { setShowForm(false); setEditingReport(null); fetchReports(); }}
                onCancel={() => { setShowForm(false); setEditingReport(null); }}
                userId={session.user.id}
              />
            </div>
          </div>
        )}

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
                  <p className="font-black text-emerald-600 text-lg">
                    {selectedReportDisplay.actual_production} {
                      (() => {
                        const match = selectedReportDisplay.remarks && selectedReportDisplay.remarks.match(/\[Units: Prod:([^,]+)/);
                        if (match) return match[1].toLowerCase();
                        return selectedReportDisplay.remarks && selectedReportDisplay.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs';
                      })()
                    }
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-red-600 uppercase">Failure (Rejection)</p>
                  <p className="font-bold text-red-600 text-lg">
                    {selectedReportDisplay.rejection} {
                      (() => {
                        const match = selectedReportDisplay.remarks && selectedReportDisplay.remarks.match(/Rej:([^,]+)/);
                        if (match) return match[1].toLowerCase();
                        return selectedReportDisplay.remarks && selectedReportDisplay.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs';
                      })()
                    }
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-blue-600 uppercase">End Qty</p>
                  <p className="font-bold text-blue-600 text-lg">
                    {selectedReportDisplay.end_pieces} {
                      (() => {
                        const match = selectedReportDisplay.remarks && selectedReportDisplay.remarks.match(/End:([^\]]+)\]/);
                        if (match) return match[1].toLowerCase();
                        return selectedReportDisplay.remarks && selectedReportDisplay.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs';
                      })()
                    }
                  </p>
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
                    {selectedReportDisplay.remarks ? selectedReportDisplay.remarks.replace(/\[Units?:.*?\] \|? ?/, '') : 'No remarks recorded.'}
                    {selectedReportDisplay.machine_status ? `\nMachine Status: ${selectedReportDisplay.machine_status}` : ''}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* DATA TABLE */}
        <div className="bg-white rounded-xl shadow-md overflow-hidden border border-slate-200">
          {loading ? (
            <div className="p-12 text-center text-slate-500 font-medium flex flex-col items-center gap-4">
              <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-slate-800 animate-spin"></div>
              Loading production records...
            </div>
          ) : reports.length === 0 ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
              <Factory size={48} className="text-slate-300" />
              <p className="font-semibold text-lg">No records found for current session</p>
              <p className="text-sm">Click "New Entry" above to add production data.</p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
              <Factory size={48} className="text-slate-300" />
              <p className="font-semibold text-lg">No records found for current filters</p>
              <p className="text-sm">Try adjusting your date or shift filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-300 border-collapse table-auto w-full border-b border-t border-slate-300">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider sticky left-0 bg-slate-50 border-r border-slate-300 z-10 w-24 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Actions</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Date</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Shift</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">M/C No</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Part</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Operator</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Prod/Hr</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Acceptance</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Failure</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Avg Hrs</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-300">Util %</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Remarks</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {groupedArray.map((group) => (
                    <Fragment key={group.key}>
                      <tr className="hover:bg-slate-50 transition-colors cursor-pointer bg-slate-100" onClick={() => toggleGroup(group.key)}>
                        <td className="px-4 py-3 whitespace-nowrap sticky left-0 bg-slate-100 border-r border-slate-300 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] text-center">
                          <button className="p-1 rounded bg-white text-slate-600 hover:text-indigo-600 shadow-sm border border-slate-200">
                            {expandedGroups[group.key] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </button>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-slate-900 border-r border-slate-300 text-center">{group.date}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-600 font-bold border-r border-slate-300 text-center">
                          <span className={`px-2 py-1 rounded bg-white border border-slate-200 shadow-sm ${group.shift === '1st' ? 'text-amber-600' : 'text-indigo-600'}`}>{group.shift}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-bold text-slate-500 border-r border-slate-300 text-center">{group.entries.length} Entries</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 border-r border-slate-300 text-center">—</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 border-r border-slate-300 text-center">—</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-slate-800 border-r border-slate-300 text-center">{group.totalProdHr}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-black text-emerald-600 border-r border-slate-300 text-center">{group.totalAcceptance}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-red-500 border-r border-slate-300 text-center">{group.totalFailure}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-800 font-bold border-r border-slate-300 text-center">{group.avgOutputHrs}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-slate-700 border-r border-slate-300">
                          <div className="flex items-center justify-center gap-2">
                            <span>{group.avgUtil}%</span>
                            <div className="w-16 bg-slate-300 rounded-full h-1.5 flex-shrink-0">
                              <div className={`h-1.5 rounded-full ${group.avgUtil >= 100 ? 'bg-emerald-500' : group.avgUtil >= 80 ? 'bg-blue-500' : group.avgUtil >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.min(group.avgUtil, 100)}%` }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-500 max-w-[180px] truncate text-center">—</td>
                      </tr>

                      {expandedGroups[group.key] && group.entries.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => setSelectedReportDisplay(r)}>
                          <td className="px-4 py-3 whitespace-nowrap sticky left-0 bg-white group-hover:bg-slate-50 border-r border-slate-300 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]" onClick={e => e.stopPropagation()}>
                            <div className="flex gap-3 justify-center">
                              <button onClick={(e) => { e.stopPropagation(); setEditingReport(r); setShowForm(true); }} className="text-slate-400 hover:text-blue-600 transition-colors bg-slate-100 p-1.5 rounded"><Edit2 size={16} /></button>
                              <button onClick={(e) => { e.stopPropagation(); handleDelete(r.id); }} className="text-slate-400 hover:text-red-600 transition-colors bg-slate-100 p-1.5 rounded"><Trash2 size={16} /></button>
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 border-r border-slate-300 text-center">—</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 border-r border-slate-300 text-center">—</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-black text-slate-900 border-r border-slate-300 text-center">{r.machine_no}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-600 border-r border-slate-300 text-center">{r.part_no}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-slate-800 border-r border-slate-300 text-center">{r.operator_name}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 font-mono border-r border-slate-300 text-center">{r.prod_per_hr}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-black text-emerald-600 border-r border-slate-300 text-center">
                            {r.actual_production} <span className="text-xs font-bold text-emerald-400">
                              {
                                (() => {
                                  const match = r.remarks && r.remarks.match(/\[Units: Prod:([^,]+)/);
                                  if (match) return match[1].toLowerCase();
                                  return r.remarks && r.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs';
                                })()
                              }
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-red-500 border-r border-slate-300 text-center">
                            {r.rejection} <span className="text-xs font-bold text-red-300">
                              {
                                (() => {
                                  const match = r.remarks && r.remarks.match(/Rej:([^,]+)/);
                                  if (match) return match[1].toLowerCase();
                                  return r.remarks && r.remarks.includes('[Unit: Kgs]') ? 'kgs' : 'pcs';
                                })()
                              }
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 font-mono border-r border-slate-300 text-center">{r.output_hours}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-slate-700 border-r border-slate-300">
                            <div className="flex items-center justify-center gap-2">
                              <span>{r.utilization}%</span>
                              <div className="w-16 bg-slate-200 rounded-full h-1.5 flex-shrink-0">
                                <div className={`h-1.5 rounded-full ${r.utilization >= 100 ? 'bg-emerald-500' : r.utilization >= 80 ? 'bg-blue-500' : r.utilization >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.min(r.utilization, 100)}%` }}></div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-500 max-w-[180px] truncate text-center">
                            {(r.remarks && r.remarks.replace(/\[Units?:.*?\] \|? ?/, '').trim()) || r.machine_status || '—'}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* EXPORT MODAL */}
        {showExportModal && (
          <div className="fixed inset-0 bg-slate-900 bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={() => setShowExportModal(false)}>
            <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full" onClick={e => e.stopPropagation()}>
              <div className="bg-slate-900 px-6 py-4 flex justify-between items-center rounded-t-xl">
                <h2 className="text-white font-bold tracking-widest flex items-center gap-2"><FileSpreadsheet size={18} /> EXPORT DATA</h2>
                <button onClick={() => setShowExportModal(false)} className="text-slate-400 hover:text-white transition-colors bg-slate-800 p-1.5 rounded">✕</button>
              </div>
              <div className="p-6 flex flex-col gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Select Date</label>
                  <input
                    type="date"
                    value={exportDate}
                    onChange={e => setExportDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded p-2.5 text-sm font-medium outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Select Shift</label>
                  <select
                    value={exportShift}
                    onChange={e => setExportShift(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded p-2.5 text-sm font-medium outline-none focus:border-indigo-500"
                  >
                    <option value="both">Both Shifts</option>
                    <option value="1st">Shift 1 (1st)</option>
                    <option value="2nd">Shift 2 (2nd)</option>
                  </select>
                </div>
                <button
                  onClick={() => { setShowExportModal(false); exportExcel(); }}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded shadow transition-colors mt-2 tracking-wide"
                >
                  GENERATE EXCEL
                </button>
              </div>
            </div>
          </div>
        )}

        </div>
      </main>
    </div>
  );
}
