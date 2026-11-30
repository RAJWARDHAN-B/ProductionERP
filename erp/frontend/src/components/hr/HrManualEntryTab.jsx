import React, { useState, useEffect } from 'react';
import { Edit2, Save } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { Field, inp, sel, fmtTime } from './hrUtils';

export default function HrManualEntryTab({ employees, shifts, onAttendanceUpdated }) {
    const [manualForm, setManualForm] = useState({
        employee_id: '',
        date: new Date().toISOString().split('T')[0],
        start_time: '09:00',
        end_time: '18:00',
        reason: 'Mispunch'
    });
    const [manualSubmitting, setManualSubmitting] = useState(false);
    const [manualExistingPunch, setManualExistingPunch] = useState(null);

    // Fetch existing punch for prefill
    useEffect(() => {
        const fetchExistingPunch = async () => {
            setManualExistingPunch(null);
            if (!manualForm.employee_id || !manualForm.date) return;
            const emp = employees.find(e => String(e.id) === String(manualForm.employee_id));
            if (!emp) return;
            const { data } = await supabase
                .from('attendance_daily')
                .select('first_in, last_out, manual_reason')
                .eq('biometric_id', emp.biometric_id)
                .eq('attendance_date', manualForm.date)
                .maybeSingle();
            if (data) {
                setManualExistingPunch(data);
                if (data.first_in && data.last_out &&
                    new Date(data.first_in).getTime() === new Date(data.last_out).getTime()) {
                    const t = new Date(data.first_in).toLocaleTimeString('en-IN', {
                        hour: '2-digit', minute: '2-digit', hour12: false,
                        timeZone: 'Asia/Kolkata'
                    });
                    setManualForm(prev => ({ ...prev, start_time: t, end_time: t }));
                }
            }
        };
        fetchExistingPunch();
    }, [manualForm.employee_id, manualForm.date, employees]);

    const handleSaveManualAttendance = async (e) => {
        e.preventDefault();
        setManualSubmitting(true);
        try {
            const emp = employees.find(e => String(e.id) === String(manualForm.employee_id));
            if (!emp) throw new Error("Employee not found");

            const shiftInfo = shifts.find(s => s.id === emp.shift_id);
            const startStr = `${manualForm.date}T${manualForm.start_time}:00`;
            const endStr = `${manualForm.date}T${manualForm.end_time}:00`;
            const start = new Date(startStr);
            const end = new Date(endStr);
            let diff = (end - start) / (1000 * 60 * 60);
            if (diff < 0) diff += 24;
            const totalHours = parseFloat(diff.toFixed(2));

            let normalHours, otHours;
            if (shiftInfo) {
                const shiftNameLower = (shiftInfo.name || '').trim().toLowerCase();
                const is85Shift = ['general', 'post general shift', 'post general'].includes(shiftNameLower);
                const shiftDuration = is85Shift ? 8.5 : 8.0;

                const [sh, sm] = shiftInfo.start_time.split(':').map(Number);
                const shiftStartMs = (sh * 60 + sm) * 60 * 1000;
                const startMs = start.getHours() * 3600000 + start.getMinutes() * 60000;
                const endMs = end.getHours() * 3600000 + end.getMinutes() * 60000;
                const normalEndMs = shiftStartMs + shiftDuration * 3600000;
                const effectiveIn = Math.max(startMs, shiftStartMs);
                const normalEndClamped = Math.min(endMs, normalEndMs);
                normalHours = Math.max(0, (normalEndClamped - effectiveIn) / 3600000);
                normalHours = Math.min(normalHours, shiftDuration);
                otHours = endMs > normalEndMs ? (endMs - normalEndMs) / 3600000 : 0;

                if (!['1st shift', 'evening shift'].includes(shiftNameLower)) {
                    otHours = 0;
                }
            } else {
                normalHours = Math.min(8, totalHours);
                otHours = 0;
            }

            let status = 'Absent';
            if (normalHours > 6) status = 'Present';
            else if (normalHours >= 4) status = 'Half Day';

            const existingRecord = manualExistingPunch;
            let payload;

            if (existingRecord && !existingRecord.manual_reason) {
                payload = {
                    biometric_id: emp.biometric_id,
                    attendance_date: manualForm.date,
                    total_hours: totalHours,
                    normal_hours: parseFloat(normalHours.toFixed(2)),
                    ot_hours: parseFloat(otHours.toFixed(2)),
                    status,
                    manual_reason: manualForm.reason,
                    manual_start: manualForm.start_time,
                    manual_end: manualForm.end_time,
                };
            } else {
                payload = {
                    biometric_id: emp.biometric_id,
                    employee_id: emp.id,
                    attendance_date: manualForm.date,
                    first_in: start.toISOString(),
                    last_out: end.toISOString(),
                    total_hours: totalHours,
                    lunch_hours: 0,
                    normal_hours: parseFloat(normalHours.toFixed(2)),
                    ot_hours: parseFloat(otHours.toFixed(2)),
                    status,
                    manual_reason: manualForm.reason,
                    manual_start: manualForm.start_time,
                    manual_end: manualForm.end_time,
                };
            }

            const { error } = await supabase.from('attendance_daily')
                .upsert([payload], { onConflict: 'biometric_id,attendance_date' });
            if (error) throw error;

            alert('Manual attendance saved successfully!');

            try {
                const { data: { session: currentSession }, error: sessionError } =
                    await supabase.auth.getSession();
                if (sessionError) throw sessionError;
                if (!currentSession?.access_token) {
                    throw new Error('You must be signed in to send the attendance notification.');
                }
                const apiUrl = import.meta.env.VITE_API_URL;
                if (!apiUrl) {
                    throw new Error('Backend API URL is not configured.');
                }

                const response = await fetch(`${apiUrl.replace(/\/$/, '')}/notify-manual-attendance`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${currentSession.access_token}`
                    },
                    body: JSON.stringify({
                        employee_name: `${emp.first_name} ${emp.last_name}`,
                        date: manualForm.date,
                        start_time: manualForm.start_time,
                        end_time: manualForm.end_time,
                        duration: totalHours,
                        reason: manualForm.reason
                    })
                });
                if (!response.ok) {
                    throw new Error(`Attendance notification failed (${response.status}).`);
                }
            } catch (notifyErr) {
                console.error('Failed to notify:', notifyErr);
            }

            onAttendanceUpdated?.();
            setManualForm(prev => ({ ...prev, start_time: '09:00', end_time: '18:00' }));
            setManualExistingPunch(null);
        } catch (err) {
            alert('Error: ' + err.message);
        } finally {
            setManualSubmitting(false);
        }
    };

    return (
        <div className="max-w-2xl mx-auto mt-8">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-slate-900 px-6 py-4 border-b border-slate-800">
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <Edit2 size={18} className="text-pink-400" /> Manual Attendance Entry
                    </h2>
                    <p className="text-sm text-slate-400 mt-1">Override or add missing punches manually. Biometric punches are preserved.</p>
                </div>
                <form onSubmit={handleSaveManualAttendance} className="p-6 space-y-6">
                    <Field label="Select Employee" required>
                        <select required value={manualForm.employee_id} onChange={e => setManualForm({ ...manualForm, employee_id: e.target.value })} className={sel}>
                            <option value="">-- Choose Employee --</option>
                            {employees.filter(e => e.status === 'Active').map(e => (
                                <option key={e.id} value={e.id}>{e.first_name} {e.last_name} (Bio: {e.biometric_id})</option>
                            ))}
                        </select>
                    </Field>

                    <div className="grid grid-cols-2 gap-4">
                        <Field label="Date" required>
                            <input required type="date" value={manualForm.date} onChange={e => setManualForm({ ...manualForm, date: e.target.value })} className={inp} />
                        </Field>
                        <Field label="Reason" required>
                            <select required value={manualForm.reason} onChange={e => setManualForm({ ...manualForm, reason: e.target.value })} className={sel}>
                                <option>Mispunch</option>
                                <option>Outpass</option>
                                <option>Visit</option>
                                <option>Leave</option>
                            </select>
                        </Field>
                    </div>

                    {/* Existing punch info */}
                    {manualExistingPunch && (
                        <div className={`rounded-lg p-3 text-sm border ${manualExistingPunch.manual_reason
                            ? 'bg-blue-50 border-blue-200 text-blue-800'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                            }`}>
                            {manualExistingPunch.manual_reason ? (
                                <><strong>Existing manual entry ({manualExistingPunch.manual_reason}).</strong> This will update the manual override.</>
                            ) : (
                                new Date(manualExistingPunch.first_in).getTime() === new Date(manualExistingPunch.last_out).getTime() ? (
                                    <><strong>Single biometric punch detected</strong> at {fmtTime(manualExistingPunch.first_in)}. Both start &amp; end prefilled — please correct the end time. Biometric punch will be preserved in the record.</>
                                ) : (
                                    <><strong>Biometric record exists:</strong> IN {fmtTime(manualExistingPunch.first_in)} → OUT {fmtTime(manualExistingPunch.last_out)}. Manual times will override hours calculation while preserving device punches.</>
                                )
                            )}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                        <Field label="Start Time" required>
                            <input required type="time" value={manualForm.start_time} onChange={e => setManualForm({ ...manualForm, start_time: e.target.value })} className={inp} />
                        </Field>
                        <Field label="End Time" required>
                            <input required type="time" value={manualForm.end_time} onChange={e => setManualForm({ ...manualForm, end_time: e.target.value })} className={inp} />
                        </Field>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex justify-end">
                        <button type="submit" disabled={manualSubmitting} className="bg-pink-600 hover:bg-pink-700 text-white px-6 py-2 rounded-lg font-bold shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50">
                            <Save size={16} /> {manualSubmitting ? 'Saving...' : 'Save Manual Entry'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
