import React, { useState, useEffect } from 'react';
import CompanyLogo from './CompanyLogo';
import { supabase } from '../supabaseClient';
import { fetchProductionReports } from '../apiClient';
import {
    LogOut, ClipboardCheck, PackageCheck, Settings, AlertTriangle,
    Play, ChevronRight, Microscope
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { parseQualityOps } from './quality/qualityUtils';

import QualityPipelineTab from './quality/QualityPipelineTab';
import QualityEntryTab from './quality/QualityEntryTab';
import QualityInspectionTab from './quality/QualityInspectionTab';
import QualitySupplierTab from './quality/QualitySupplierTab';
import QualitySetupTab from './quality/QualitySetupTab';

const TABS = [
    { id: 'pipeline', label: 'QC Pipeline', icon: Play },
    { id: 'entry', label: 'Enter QC Results', icon: ClipboardCheck },
    { id: 'inspection', label: 'Daily Inspection', icon: Microscope },
    { id: 'supplier', label: 'Supplier GRN QC', icon: PackageCheck },
    { id: 'setup', label: 'Quality Setup', icon: Settings },
];

export default function QualityLayout({ session }) {
    const [activeTab, setActiveTab] = useState('pipeline');
    const [dbError, setDbError] = useState(false);

    // ─── Supplier GRN QC State ───────────────────────────────────────────
    const [grns, setGrns] = useState([]);
    const [selectedGrn, setSelectedGrn] = useState(null);
    const [grnItems, setGrnItems] = useState([]);
    const [itemStatuses, setItemStatuses] = useState({});
    const [processing, setProcessing] = useState(false);
    const [loadingInvoices, setLoadingInvoices] = useState(true);

    // ─── Manufactured Parts QC State ─────────────────────────────────────
    const [parts, setParts] = useState([]);
    const [productionReports, setProductionReports] = useState([]);
    const [secondaryReports, setSecondaryReports] = useState([]);
    const [qualityReports, setQualityReports] = useState([]);
    const [loadingData, setLoadingData] = useState(true);

    // ─── Setup State ─────────────────────────────────────────────────────
    const [setupPart, setSetupPart] = useState('');
    const [setupSteps, setSetupSteps] = useState([]);
    const [newStepName, setNewStepName] = useState('');
    const [editingStepIdx, setEditingStepIdx] = useState(null);
    const [newReason, setNewReason] = useState('');
    const [setupSaving, setSetupSaving] = useState(false);

    // ─── QC Entry Form State ─────────────────────────────────────────────
    const [qcForm, setQcForm] = useState(null);
    const [qcDate, setQcDate] = useState(new Date().toISOString().split('T')[0]);
    const [qcShift, setQcShift] = useState('1st');
    const [qcPartNo, setQcPartNo] = useState('');
    const [qcStepIndex, setQcStepIndex] = useState(0);
    const [qcOkQty, setQcOkQty] = useState('');
    const [qcReasonCounts, setQcReasonCounts] = useState({});
    const [qcSubmitting, setQcSubmitting] = useState(false);
    const [qcMsg, setQcMsg] = useState('');
    const [selectedQcRecord, setSelectedQcRecord] = useState(null);

    // ─── Daily Inspection State ──────────────────────────────────────────
    const [inspReports, setInspReports] = useState([]);
    const [showInspForm, setShowInspForm] = useState(false);
    const [editingInspReport, setEditingInspReport] = useState(null);
    const [loadingInsp, setLoadingInsp] = useState(true);
    const [selectedInspDisplay, setSelectedInspDisplay] = useState(null);

    useEffect(() => {
        if (activeTab === 'supplier') fetchGrnsForQc();
        else if (activeTab === 'inspection') fetchInspReports();
        else fetchManufacturedData();
    }, [activeTab]);

    // ─── Fetch Functions ─────────────────────────────────────────────────

    const fetchGrnsForQc = async () => {
        setLoadingInvoices(true);
        const { data } = await supabase.from('grn_entries').select('*, purchase_orders(po_number)')
            .in('qc_status', ['pending', 'hold']).order('created_at', { ascending: false });
        if (data) setGrns(data);
        setLoadingInvoices(false);
    };

    const fetchManufacturedData = async () => {
        setLoadingData(true);
        setDbError(false);
        let productionReports;
        try {
            productionReports = await fetchProductionReports();
        } catch (error) {
            console.error('Failed to load production reports for quality dashboard:', error);
            setDbError(true);
            setLoadingData(false);
            return;
        }
        const [pRes, srRes, qrRes] = await Promise.all([
            supabase.from('parts').select('*').order('part_no'),
            supabase.from('inspection_secondary_reports').select('sec_part_no, sec_operation_type, sec_prod_qty, sec_rejection_qty').not('sec_part_no', 'is', null).order('created_at', { ascending: false }),
            supabase.from('quality_reports').select('*').order('created_at', { ascending: false })
        ]);
        if (qrRes.error) setDbError(true);
        else setQualityReports(qrRes.data || []);
        if (pRes.data) setParts(pRes.data);
        setProductionReports(productionReports);
        if (srRes.data) setSecondaryReports(srRes.data);
        setLoadingData(false);
    };

    const fetchInspReports = async () => {
        setLoadingInsp(true);
        const { data, error } = await supabase.from('inspection_secondary_reports')
            .select('*').order('created_at', { ascending: false });
        if (!error) setInspReports(data || []);
        setLoadingInsp(false);
    };

    const handleLogout = async () => { await supabase.auth.signOut(); };

    // ─── Supplier QC Logic ───────────────────────────────────────────────

    const handleSelectGrn = async (grn) => {
        setSelectedGrn(grn);
        setItemStatuses({});
        const { data } = await supabase.from('grn_items').select('*').eq('grn_id', grn.id);
        if (data) setGrnItems(data);
    };

    const handleItemStatus = (itemId, status) => setItemStatuses(prev => ({ ...prev, [itemId]: status }));
    const allOk = grnItems.length > 0 && grnItems.every(item => itemStatuses[item.id] === 'OK');

    const handleAllOk = async () => {
        setProcessing(true);
        try {
            for (const item of grnItems) {
                const { data: existingItems } = await supabase.from('items').select('*').eq('item_name', item.item_name).limit(1);
                if (existingItems && existingItems.length > 0) {
                    const existing = existingItems[0];
                    await supabase.from('items').update({
                        current_stock: (existing.current_stock || 0) + Number(item.quantity),
                        unit: item.unit || existing.unit,
                        rate: Number(item.rate) || existing.rate,
                    }).eq('id', existing.id);
                } else {
                    await supabase.from('items').insert([{
                        item_name: item.item_name, item_description: item.item_description,
                        supplier_name: selectedGrn.supplier_name, rate: item.rate,
                        unit: item.unit, current_stock: Number(item.quantity)
                    }]);
                }
            }
            await supabase.from('grn_entries').update({ qc_status: 'approved' }).eq('id', selectedGrn.id);
            alert('Quality Check Completed. Items added to store successfully.');
            setSelectedGrn(null); setGrnItems([]); setItemStatuses({});
            fetchGrnsForQc();
        } catch (error) {
            alert('Error updating store: ' + error.message);
        }
        setProcessing(false);
    };

    const handleHold = async () => {
        setProcessing(true);
        try {
            await supabase.from('grn_entries').update({ qc_status: 'hold' }).eq('id', selectedGrn.id);
            alert('GRN placed on Hold.');
            setSelectedGrn(null); setGrnItems([]); setItemStatuses({});
            fetchGrnsForQc();
        } catch (error) {
            alert('Error placing on hold: ' + error.message);
        }
        setProcessing(false);
    };

    // ─── Setup Logic ─────────────────────────────────────────────────────

    const handleSetupPartChange = (partNo) => {
        setSetupPart(partNo);
        setEditingStepIdx(null);
        setNewStepName('');
        setNewReason('');
        if (partNo) {
            const p = parts.find(x => x.part_no === partNo);
            setSetupSteps(parseQualityOps(p?.quality_operations || []));
        } else setSetupSteps([]);
    };

    const addStep = () => {
        const name = newStepName.trim();
        if (!name) return;
        setSetupSteps(prev => [...prev, { stepName: name, reasons: [] }]);
        setNewStepName('');
    };

    const removeStep = (idx) => {
        setSetupSteps(prev => prev.filter((_, i) => i !== idx));
        if (editingStepIdx === idx) setEditingStepIdx(null);
    };

    const moveStep = (idx, dir) => {
        setSetupSteps(prev => {
            const arr = [...prev];
            const target = idx + dir;
            if (target < 0 || target >= arr.length) return arr;
            [arr[idx], arr[target]] = [arr[target], arr[idx]];
            return arr;
        });
        setEditingStepIdx(null);
    };

    const addReason = (stepIdx) => {
        const name = newReason.trim();
        if (!name) return;
        setSetupSteps(prev => {
            const arr = [...prev];
            arr[stepIdx] = { ...arr[stepIdx], reasons: [...(arr[stepIdx].reasons || []), { name }] };
            return arr;
        });
        setNewReason('');
    };

    const removeReason = (stepIdx, reasonIdx) => {
        setSetupSteps(prev => {
            const arr = [...prev];
            arr[stepIdx] = { ...arr[stepIdx], reasons: arr[stepIdx].reasons.filter((_, i) => i !== reasonIdx) };
            return arr;
        });
    };

    const handleSaveSetup = async () => {
        if (!setupPart) return;
        setSetupSaving(true);
        const { error } = await supabase.from('parts').update({ quality_operations: setupSteps }).eq('part_no', setupPart);
        if (error) alert(error.message);
        else { alert('Quality steps updated.'); fetchManufacturedData(); }
        setSetupSaving(false);
    };

    // ─── QC Execution Logic ──────────────────────────────────────────────

    const getAvailableForQcStep = (part, stepIndex, stepName) => {
        const pInfo = parts.find(p => p.part_no === part);
        if (!pInfo) return 0;
        const ops = parseQualityOps(pInfo.quality_operations || []);
        let totalInput = 0;
        if (stepIndex === 0) {
            const secOps = pInfo.secondary_operations || [];
            if (secOps.length > 0) {
                const lastSecOp = secOps[secOps.length - 1];
                totalInput = secondaryReports.filter(r => r.sec_part_no === part && r.sec_operation_type === lastSecOp)
                    .reduce((s, r) => s + (Number(r.sec_prod_qty) || 0), 0);
            } else {
                totalInput = productionReports.filter(r => r.part_no === part)
                    .reduce((s, r) => s + (Number(r.actual_production) || 0), 0);
            }
        } else {
            const prevStepName = ops[stepIndex - 1]?.stepName;
            totalInput = qualityReports.filter(r => r.part_no === part && r.operation_type === prevStepName)
                .reduce((s, r) => s + (Number(r.prod_qty) || 0), 0);
        }
        const totalProcessedThisStep = qualityReports.filter(r => r.part_no === part && r.operation_type === stepName)
            .reduce((s, r) => s + (Number(r.prod_qty) || 0) + (Number(r.rejection_qty) || 0) + (Number(r.rework_qty) || 0), 0);
        return Math.max(0, totalInput - totalProcessedThisStep);
    };

    const openQcForm = (partNo, stepIndex) => {
        const pInfo = parts.find(p => p.part_no === partNo);
        const ops = parseQualityOps(pInfo?.quality_operations || []);
        const step = ops[stepIndex];
        if (!step) { setQcForm(null); return; }
        setQcPartNo(partNo);
        setQcStepIndex(stepIndex);
        setQcForm({ step_name: step.stepName, reasons: step.reasons || [] });
        setQcOkQty('');
        setQcReasonCounts({});
        setQcMsg('');
    };

    const handleQcSubmit = async () => {
        if (!qcForm) return;
        const okQty = parseInt(qcOkQty) || 0;
        const reasons = qcForm.reasons || [];
        let totalRejected = 0, totalRework = 0;
        const reasonsPayload = {};
        reasons.forEach(r => {
            const counts = qcReasonCounts[r.name] || { reject: 0, rework: 0 };
            const rej = parseInt(counts.reject) || 0;
            const rew = parseInt(counts.rework) || 0;
            reasonsPayload[r.name] = { reject: rej, rework: rew };
            totalRejected += rej;
            totalRework += rew;
        });
        if (okQty === 0 && totalRejected === 0 && totalRework === 0) { setQcMsg('Enter at least one quantity.'); return; }

        setQcSubmitting(true);
        setQcMsg('');
        const { error } = await supabase.from('quality_reports').insert([{
            part_no: qcPartNo, operation_type: qcForm.step_name,
            prod_qty: okQty, rejection_qty: totalRejected, rework_qty: totalRework,
            rejection_reasons: reasonsPayload, shift: qcShift, date: qcDate,
        }]);
        if (error) { setQcMsg(error.message); setQcSubmitting(false); return; }

        const partInfo = parts.find(p => p.part_no === qcPartNo);
        const ops = parseQualityOps(partInfo?.quality_operations || []);
        const isLastStep = qcStepIndex === ops.length - 1;
        if (isLastStep && okQty > 0) {
            const { data: fgData, error: fgFetchErr } = await supabase.from('finished_goods').select('*').eq('part_number', qcPartNo).limit(1);
            if (!fgFetchErr) {
                if (fgData && fgData.length > 0) {
                    const { error: updErr } = await supabase.from('finished_goods').update({ quantity: (Number(fgData[0].quantity) || 0) + okQty }).eq('id', fgData[0].id);
                    if (updErr) { setQcMsg("Failed to update finished goods: " + updErr.message); setQcSubmitting(false); return; }
                } else {
                    const { error: insErr } = await supabase.from('finished_goods').insert([{
                        part_number: qcPartNo, name: partInfo?.part_name || qcPartNo, quantity: okQty, rate: 0
                    }]);
                    if (insErr) { setQcMsg("Failed to insert finished goods: " + insErr.message); setQcSubmitting(false); return; }
                }
            }
        }
        setQcForm(null); setQcPartNo(''); setQcSubmitting(false);
        fetchManufacturedData();
    };

    // ─── Inspection Export & Delete ──────────────────────────────────────

    const exportInspExcel = async () => {
        try {
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet('Inspection & Secondary Ops');
            const today = new Date().toLocaleDateString('en-GB');
            const shiftLabel = inspReports.length > 0 ? inspReports[0].shift : 'No Select';
            const logoResp = await fetch('/GABRIL-LOGO-removebg.png');
            const logoBuffer = await logoResp.arrayBuffer();
            const logoId = wb.addImage({ buffer: logoBuffer, extension: 'png' });
            ws.addImage(logoId, { tl: { col: 0, row: 0 }, br: { col: 3, row: 3 }, editAs: 'oneCell' });
            ws.getRow(1).height = 30; ws.getRow(2).height = 28; ws.getRow(3).height = 28;
            ws.getCell('D1').value = 'GABRIL INDUSTRIES PVT. LTD.';
            ws.getCell('D1').font = { bold: true, size: 14 };
            ws.getCell('S1').value = 'Doc No: GIPL/PROD/F/22';
            ws.getCell('D2').value = 'DAILY INSPECTION & SECONDARY OPERATIONS REPORT';
            ws.getCell('D2').font = { bold: true, size: 13 };
            ws.getCell('S2').value = `Date : ${today}`;
            ws.getCell('S3').value = `Shift : ${shiftLabel}`;
            const colHeaders = [
                'Sr. No.', 'Date', 'Shift',
                'Operator Name', 'Part No.', 'Barcode No.', 'Nature of Work', 'OK Qty', 'Rejection Qty', 'Rework Qty', 'Act. Output Hrs (I)',
                'Operator Name', 'Part No.', 'Barcode No.', 'Operation Type', 'Machine Name & No', 'Prod. Qty', 'Rejection Qty', 'Act. Output Hrs (S)', 'Remark',
            ];
            const hdrRow = ws.getRow(5);
            colHeaders.forEach((h, i) => {
                const cell = hdrRow.getCell(i + 1);
                cell.value = h;
                const isInsp = i >= 3 && i <= 10;
                const isSec = i >= 11;
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isInsp ? 'FF1E3A8A' : isSec ? 'FF78350F' : 'FF1E293B' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
            });
            hdrRow.height = 32;
            inspReports.forEach((r, idx) => {
                const row = ws.addRow([
                    idx + 1, r.date, r.shift,
                    r.insp_operator_name || '', r.insp_part_no || '', r.insp_barcode || '',
                    r.insp_nature_of_work || '', r.insp_ok_qty || 0, r.insp_rejection_qty || 0,
                    r.insp_rework_qty || 0, r.insp_actual_output_hrs || 0,
                    r.sec_operator_name || '', r.sec_part_no || '', r.sec_barcode || '',
                    r.sec_operation_type || '', r.sec_machine_name || '',
                    r.sec_prod_qty || 0, r.sec_rejection_qty || 0,
                    r.sec_actual_output_hrs || 0, r.sec_remark || '',
                ]);
                const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
                row.eachCell({ includeEmpty: true }, cell => {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
                    cell.alignment = { vertical: 'middle' };
                    cell.border = { top: { style: 'hair' }, bottom: { style: 'hair' }, left: { style: 'hair' }, right: { style: 'hair' } };
                });
            });
            ws.addRow([]); ws.addRow(['Signature:']).font = { bold: true };
            ws.columns = [
                { width: 7 }, { width: 12 }, { width: 7 },
                { width: 18 }, { width: 16 }, { width: 20 }, { width: 18 }, { width: 9 }, { width: 13 }, { width: 11 }, { width: 18 },
                { width: 18 }, { width: 16 }, { width: 20 }, { width: 16 }, { width: 18 }, { width: 10 }, { width: 13 }, { width: 18 }, { width: 22 },
            ];
            const buffer = await wb.xlsx.writeBuffer();
            saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Gabril_Inspection_SecOps_${today.replace(/\//g, '-')}.xlsx`);
        } catch (err) {
            console.error('Export failed', err);
            alert('Export failed: ' + err.message);
        }
    };

    const handleInspDelete = async (id) => {
        if (!window.confirm("Delete log record permanently?")) return;
        const { error } = await supabase.from('inspection_secondary_reports').delete().eq('id', id);
        if (error) alert(error.message);
        else fetchInspReports();
    };

    // ─── Derived State ───────────────────────────────────────────────────

    const partsWithQuality = parts.filter(p => parseQualityOps(p.quality_operations || []).length > 0);
    const qcSelectedPartInfo = parts.find(p => p.part_no === qcPartNo);
    const qcSelectedOps = parseQualityOps(qcSelectedPartInfo?.quality_operations || []);
    const qcCurrentStep = qcSelectedOps[qcStepIndex];
    const qcAvailable = qcPartNo && qcCurrentStep ? getAvailableForQcStep(qcPartNo, qcStepIndex, qcCurrentStep.stepName) : 0;

    // ─── Render ──────────────────────────────────────────────────────────

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
            {/* TOP HEADER */}
            <header className="bg-slate-900 shadow-lg border-b-4 border-rose-600 z-20">
                <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
                            <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-white tracking-wide leading-tight">Quality Control</h1>
                            <p className="text-xs text-rose-400 uppercase tracking-widest font-bold">QC & Inspection Portal</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="hidden md:flex flex-col text-right">
                            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Quality</span>
                            <span className="text-sm text-slate-200 font-bold">{session.user.email}</span>
                        </div>
                        <button
                            onClick={handleLogout}
                            className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold"
                        >
                            <LogOut size={16} /> Sign Out
                        </button>
                    </div>
                </div>
            </header>

            <div className="flex flex-1 overflow-hidden">
                {/* SIDEBAR */}
                <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
                    <nav className="flex-1 py-4">
                        {TABS.map(tab => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left ${active
                                        ? 'bg-rose-600 text-white border-r-4 border-rose-300'
                                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                                        }`}
                                >
                                    <Icon size={17} />
                                    <span>{tab.label}</span>
                                    {active && <ChevronRight size={14} className="ml-auto" />}
                                </button>
                            );
                        })}
                    </nav>
                    <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
                        v2.0 · Quality Portal
                    </div>
                </aside>

                {/* MAIN CONTENT */}
                <main className={`flex-1 bg-slate-50 ${activeTab === 'entry' ? 'overflow-hidden p-0' : 'overflow-y-auto p-6'}`}>
                    {dbError && (
                        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 mb-4">
                            <AlertTriangle className="text-red-600 mt-0.5" />
                            <div>
                                <h3 className="font-bold text-red-800">Database Schema Missing</h3>
                                <p className="text-sm text-red-700 mt-1">Please ask your administrator to run the <code className="bg-red-100 px-1 rounded">quality_schema.sql</code> script in the Supabase SQL editor.</p>
                            </div>
                        </div>
                    )}

                    {activeTab === 'pipeline' && (
                        <QualityPipelineTab
                            partsWithQuality={partsWithQuality}
                            qualityReports={qualityReports}
                            getAvailableForQcStep={getAvailableForQcStep}
                            openQcForm={openQcForm}
                            setActiveTab={setActiveTab}
                            loadingData={loadingData}
                        />
                    )}

                    {activeTab === 'entry' && (
                        <QualityEntryTab
                            qcForm={qcForm}
                            qcDate={qcDate} setQcDate={setQcDate}
                            qcShift={qcShift} setQcShift={setQcShift}
                            qcPartNo={qcPartNo} setQcPartNo={setQcPartNo}
                            qcStepIndex={qcStepIndex} setQcStepIndex={setQcStepIndex}
                            qcOkQty={qcOkQty} setQcOkQty={setQcOkQty}
                            qcReasonCounts={qcReasonCounts} setQcReasonCounts={setQcReasonCounts}
                            qcSubmitting={qcSubmitting}
                            qcMsg={qcMsg}
                            partsWithQuality={partsWithQuality}
                            qcSelectedOps={qcSelectedOps}
                            qcCurrentStep={qcCurrentStep}
                            qcAvailable={qcAvailable}
                            openQcForm={openQcForm}
                            handleQcSubmit={handleQcSubmit}
                            qualityReports={qualityReports}
                            selectedQcRecord={selectedQcRecord} setSelectedQcRecord={setSelectedQcRecord}
                        />
                    )}

                    {activeTab === 'inspection' && (
                        <QualityInspectionTab
                            inspReports={inspReports}
                            showInspForm={showInspForm} setShowInspForm={setShowInspForm}
                            editingInspReport={editingInspReport} setEditingInspReport={setEditingInspReport}
                            loadingInsp={loadingInsp}
                            selectedInspDisplay={selectedInspDisplay} setSelectedInspDisplay={setSelectedInspDisplay}
                            session={session}
                            fetchInspReports={fetchInspReports}
                            exportInspExcel={exportInspExcel}
                            handleInspDelete={handleInspDelete}
                        />
                    )}

                    {activeTab === 'supplier' && (
                        <QualitySupplierTab
                            grns={grns}
                            selectedGrn={selectedGrn}
                            grnItems={grnItems}
                            itemStatuses={itemStatuses}
                            loadingInvoices={loadingInvoices}
                            handleSelectGrn={handleSelectGrn}
                            handleItemStatus={handleItemStatus}
                            allOk={allOk}
                            handleAllOk={handleAllOk}
                            handleHold={handleHold}
                            processing={processing}
                        />
                    )}

                    {activeTab === 'setup' && (
                        <QualitySetupTab
                            parts={parts}
                            setupPart={setupPart} setSetupPart={setSetupPart}
                            setupSteps={setupSteps} setSetupSteps={setSetupSteps}
                            newStepName={newStepName} setNewStepName={setNewStepName}
                            editingStepIdx={editingStepIdx} setEditingStepIdx={setEditingStepIdx}
                            newReason={newReason} setNewReason={setNewReason}
                            setupSaving={setupSaving}
                            handleSetupPartChange={handleSetupPartChange}
                            addStep={addStep}
                            removeStep={removeStep}
                            moveStep={moveStep}
                            addReason={addReason}
                            removeReason={removeReason}
                            handleSaveSetup={handleSaveSetup}
                        />
                    )}
                </main>
            </div>
        </div>
    );
}
