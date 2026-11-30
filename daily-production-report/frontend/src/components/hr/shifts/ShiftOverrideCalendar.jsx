import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, AlertTriangle, Save, Loader2 } from 'lucide-react';
import { supabase } from '../../../supabaseClient';
import { Field, inp, sel } from '../hrUtils';
import { recomputeAndUpdateAttendance, batchRecomputeAttendance } from './shiftAttendanceEngine';

export default function ShiftOverrideCalendar({
    shifts,
    employees,
}) {
    // Selected employee & month for the calendar
    const [selectedEmpId, setSelectedEmpId] = useState('');
    const [selectedMonth, setSelectedMonth] = useState(
        () => `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    );

    // Override map: { [YYYY-MM-DD]: shift_id }
    const [shiftOverrides, setShiftOverrides] = useState({});
    const [loadingOverrides, setLoadingOverrides] = useState(false);
    const [savingDates, setSavingDates] = useState(new Set());

    // Bulk override form state
    const [bulkForm, setBulkForm] = useState({
        empId: '',
        fromDate: '',
        toDate: '',
        shiftId: '',
    });
    const [bulkSubmitting, setBulkSubmitting] = useState(false);

    // Fetch overrides for selected employee and month
    const fetchOverrides = async (empId, month) => {
        if (!empId || !month) {
            setShiftOverrides({});
            return;
        }
        setLoadingOverrides(true);
        try {
            const [y, m] = month.split('-').map(Number);
            const from = `${month}-01`;
            const lastDay = new Date(y, m, 0).getDate();
            const to = `${month}-${String(lastDay).padStart(2, '0')}`;

            const { data, error } = await supabase
                .from('employee_shift_overrides')
                .select('override_date, shift_id')
                .eq('employee_id', empId)
                .gte('override_date', from)
                .lte('override_date', to);

            if (error) throw error;

            const map = {};
            (data || []).forEach(r => {
                map[r.override_date] = r.shift_id;
            });
            setShiftOverrides(map);
        } catch (err) {
            console.error('Failed to fetch shift overrides:', err);
            setShiftOverrides({});
        } finally {
            setLoadingOverrides(false);
        }
    };

    useEffect(() => {
        if (selectedEmpId && selectedMonth) {
            fetchOverrides(selectedEmpId, selectedMonth);
        } else {
            setShiftOverrides({});
        }
    }, [selectedEmpId, selectedMonth]);

    // Handle single day override change from the calendar
    const handleDayOverrideChange = async (dateStr, nextVal) => {
        if (!selectedEmpId) return;

        setSavingDates(prev => new Set(prev).add(dateStr));
        try {
            const emp = employees.find(e => e.id === selectedEmpId);
            const isRemoving = nextVal === '__clear__' || nextVal === '__default__' || !nextVal;
            const targetShiftId = isRemoving ? null : nextVal;

            if (isRemoving) {
                const { error: delErr } = await supabase
                    .from('employee_shift_overrides')
                    .delete()
                    .eq('employee_id', selectedEmpId)
                    .eq('override_date', dateStr);
                if (delErr) throw delErr;

                setShiftOverrides(prev => {
                    const next = { ...prev };
                    delete next[dateStr];
                    return next;
                });
            } else {
                const { error: upsertErr } = await supabase
                    .from('employee_shift_overrides')
                    .upsert(
                        { employee_id: selectedEmpId, override_date: dateStr, shift_id: targetShiftId },
                        { onConflict: 'employee_id,override_date' }
                    );
                if (upsertErr) throw upsertErr;

                setShiftOverrides(prev => ({ ...prev, [dateStr]: targetShiftId }));
            }

            // Immediately recompute attendance_daily for this day using the new effective shift
            if (emp?.biometric_id) {
                const effectiveShiftId = targetShiftId || emp.shift_id || null;
                const effectiveShift = effectiveShiftId ? shifts.find(s => s.id === effectiveShiftId) : null;
                await recomputeAndUpdateAttendance(selectedEmpId, emp.biometric_id, dateStr, effectiveShift);
            }
        } catch (err) {
            console.error('Failed to update shift override for date:', dateStr, err);
            alert(`Error updating shift override for ${dateStr}: ` + (err.message || 'Database error'));
        } finally {
            setSavingDates(prev => {
                const next = new Set(prev);
                next.delete(dateStr);
                return next;
            });
        }
    };

    // Bulk override submit handler
    const handleSaveBulkOverride = async (e) => {
        e.preventDefault();
        const { empId, fromDate, toDate, shiftId } = bulkForm;
        if (!empId || !fromDate || !toDate || !shiftId) return;

        setBulkSubmitting(true);
        try {
            // Timezone-safe calendar date range generation
            const [sY, sM, sD] = fromDate.split('-').map(Number);
            const [eY, eM, eD] = toDate.split('-').map(Number);
            const curr = new Date(sY, sM - 1, sD);
            const end = new Date(eY, eM - 1, eD);

            if (curr > end) throw new Error('To Date cannot be earlier than From Date.');

            const rows = [];
            const dateList = [];
            while (curr <= end) {
                const y = curr.getFullYear();
                const m = String(curr.getMonth() + 1).padStart(2, '0');
                const d = String(curr.getDate()).padStart(2, '0');
                const dateStr = `${y}-${m}-${d}`;
                rows.push({ employee_id: empId, override_date: dateStr, shift_id: shiftId });
                dateList.push(dateStr);
                curr.setDate(curr.getDate() + 1);
            }

            // Upsert overrides into Supabase
            const { error: upsertErr } = await supabase
                .from('employee_shift_overrides')
                .upsert(rows, { onConflict: 'employee_id,override_date' });
            if (upsertErr) throw upsertErr;

            // Recompute attendance in concurrent batches
            const emp = employees.find(e => e.id === empId);
            const effectiveShift = shifts.find(s => s.id === shiftId);
            if (emp?.biometric_id) {
                await batchRecomputeAttendance(empId, emp.biometric_id, dateList, effectiveShift, 4);
            }

            alert(`Successfully updated shifts for ${rows.length} days and recomputed attendance!`);
            setBulkForm({ empId: '', fromDate: '', toDate: '', shiftId: '' });

            // If the selected calendar employee matches the bulk target, refresh the view
            if (selectedEmpId === empId) {
                fetchOverrides(selectedEmpId, selectedMonth);
            }
        } catch (err) {
            console.error('Error applying bulk shift override:', err);
            alert('Error applying bulk override: ' + (err.message || 'Unknown error'));
        } finally {
            setBulkSubmitting(false);
        }
    };

    const selectedEmpObj = employees.find(e => e.id === selectedEmpId);
    const defaultShift = shifts.find(s => s.id === selectedEmpObj?.shift_id);

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
            {/* Header & Employee/Month Selector */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <CalendarIcon size={18} className="text-pink-600" /> Per-Day Shift Overrides
                    </h3>
                    <p className="text-sm text-slate-500">
                        Assign temporary shift overrides for specific dates or ranges (e.g. night rotations, urgent coverages).
                    </p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    <select
                        value={selectedEmpId}
                        onChange={e => setSelectedEmpId(e.target.value)}
                        className="border border-slate-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none min-w-[240px] bg-white font-medium text-slate-700"
                    >
                        <option value="">-- Select Employee Calendar --</option>
                        {employees
                            .filter(e => e.status === 'Active')
                            .map(e => (
                                <option key={e.id} value={e.id}>
                                    {e.first_name} {e.last_name} ({e.biometric_id || 'No Bio ID'})
                                </option>
                            ))}
                    </select>
                    <input
                        type="month"
                        value={selectedMonth}
                        onChange={e => setSelectedMonth(e.target.value)}
                        className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none bg-white font-medium text-slate-700"
                    />
                </div>
            </div>

            {/* Live Recompute Alert */}
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm flex items-start gap-3">
                <AlertTriangle size={18} className="text-emerald-600 mt-0.5 shrink-0" />
                <div>
                    <strong>Live Attendance Recomputation:</strong> Whenever a shift override is applied or changed, existing raw biometric punches in <code>attendance_logs</code> are automatically re-evaluated under the new shift parameters. Normal hours, OT, and late/early minutes sync instantly to <code>attendance_daily</code>.
                </div>
            </div>

            {/* Bulk Date Range Override Form */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                    Bulk Date-Range Override Tool
                </h4>
                <form onSubmit={handleSaveBulkOverride} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
                    <Field label="Employee" required className="md:col-span-1">
                        <select
                            required
                            value={bulkForm.empId}
                            onChange={e => setBulkForm({ ...bulkForm, empId: e.target.value })}
                            className={sel}
                        >
                            <option value="">-- Choose Employee --</option>
                            {employees
                                .filter(e => e.status === 'Active')
                                .map(e => (
                                    <option key={e.id} value={e.id}>
                                        {e.first_name} {e.last_name} ({e.biometric_id || '—'})
                                    </option>
                                ))}
                        </select>
                    </Field>
                    <Field label="From Date" required className="md:col-span-1">
                        <input
                            required
                            type="date"
                            value={bulkForm.fromDate}
                            onChange={e => setBulkForm({ ...bulkForm, fromDate: e.target.value })}
                            className={inp}
                        />
                    </Field>
                    <Field label="To Date" required className="md:col-span-1">
                        <input
                            required
                            type="date"
                            value={bulkForm.toDate}
                            onChange={e => setBulkForm({ ...bulkForm, toDate: e.target.value })}
                            className={inp}
                        />
                    </Field>
                    <Field label="Target Shift" required className="md:col-span-1">
                        <select
                            required
                            value={bulkForm.shiftId}
                            onChange={e => setBulkForm({ ...bulkForm, shiftId: e.target.value })}
                            className={sel}
                        >
                            <option value="">-- Choose Shift --</option>
                            {shifts.map(s => (
                                <option key={s.id} value={s.id}>
                                    {s.name} ({s.start_time?.slice(0, 5)} - {s.end_time?.slice(0, 5)})
                                </option>
                            ))}
                        </select>
                    </Field>
                    <div className="md:col-span-1">
                        <button
                            type="submit"
                            disabled={bulkSubmitting}
                            className="w-full bg-pink-600 hover:bg-pink-700 text-white px-4 py-2 rounded-lg font-bold shadow-sm transition-colors flex items-center justify-center gap-2 h-10 disabled:opacity-50"
                        >
                            {bulkSubmitting ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    Applying...
                                </>
                            ) : (
                                <>
                                    <Save size={16} />
                                    Apply Bulk
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>

            {/* Calendar Grid */}
            {selectedEmpId ? (
                <div>
                    <div className="flex justify-between items-center mb-3">
                        <div className="text-sm text-slate-600">
                            Viewing shifts for: <strong>{selectedEmpObj?.first_name} {selectedEmpObj?.last_name}</strong>
                            {' '}· Default roster: <span className="font-semibold text-pink-600">{defaultShift?.name || 'No Default Shift'}</span>
                        </div>
                    </div>

                    {loadingOverrides ? (
                        <div className="text-center py-16 text-slate-500 flex items-center justify-center gap-2">
                            <Loader2 size={20} className="animate-spin text-pink-500" />
                            Loading month shift schedule...
                        </div>
                    ) : (() => {
                        const [y, m] = selectedMonth.split('-').map(Number);
                        const year = y;
                        const month = m - 1;
                        const firstDay = new Date(year, month, 1).getDay();
                        const daysInMonth = new Date(year, month + 1, 0).getDate();
                        const days = Array(firstDay).fill(null).concat(
                            Array.from({ length: daysInMonth }, (_, i) => i + 1)
                        );

                        return (
                            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white p-3">
                                <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold mb-2 uppercase text-slate-500">
                                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                                        <div key={d} className="py-1">{d}</div>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7 gap-2">
                                    {days.map((d, i) => {
                                        if (!d) {
                                            return <div key={`empty-${i}`} className="h-24 bg-slate-50/60 rounded-lg border border-transparent"></div>;
                                        }

                                        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                                        const overrideShiftId = shiftOverrides[dateStr];
                                        const isOverride = !!overrideShiftId;
                                        const isSaving = savingDates.has(dateStr);

                                        return (
                                            <div
                                                key={dateStr}
                                                className={`h-24 rounded-lg p-2 flex flex-col justify-between border transition-all ${
                                                    isOverride
                                                        ? 'border-pink-300 bg-pink-50/80 shadow-xs'
                                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="flex justify-between items-start">
                                                    <span className="font-bold text-sm text-slate-700">{d}</span>
                                                    {isSaving ? (
                                                        <Loader2 size={12} className="animate-spin text-pink-600" />
                                                    ) : isOverride ? (
                                                        <span className="text-[9px] font-bold bg-pink-200 text-pink-800 px-1.5 py-0.5 rounded uppercase tracking-wider">
                                                            Override
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <div className="mt-auto">
                                                    <select
                                                        value={overrideShiftId || '__default__'}
                                                        onChange={e => handleDayOverrideChange(dateStr, e.target.value)}
                                                        disabled={isSaving}
                                                        className="w-full text-[10px] border border-slate-300 rounded px-1.5 py-1 focus:ring-1 focus:ring-pink-500 outline-none bg-white font-medium text-slate-700"
                                                    >
                                                        <option value="__default__">
                                                            {defaultShift ? `Default (${defaultShift.name})` : 'Default (None)'}
                                                        </option>
                                                        {shifts.map(s => (
                                                            <option key={s.id} value={s.id}>{s.name}</option>
                                                        ))}
                                                        {isOverride && (
                                                            <option value="__clear__">— Remove Override —</option>
                                                        )}
                                                    </select>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })()}
                </div>
            ) : (
                <div className="text-center py-14 text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
                    Select an employee above to inspect and customize their daily shift schedule.
                </div>
            )}
        </div>
    );
}
