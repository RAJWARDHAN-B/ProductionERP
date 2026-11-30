import React, { useState, useEffect } from 'react';
import { Fingerprint, ChevronRight, ChevronDown } from 'lucide-react';
import { StatusBadge, fmtTime, fmtDate, Paginator } from './hrUtils';

const PER_PAGE = 15;

export default function HrAttendanceTab({
    employees, attendance, attLoading,
    attView, setAttView,
    attDate, setAttDate,
    attMonth, setAttMonth,
    onFetchDaily, onFetchMonthly
}) {
    const [attSearch, setAttSearch] = useState('');
    const [attPage, setAttPage] = useState(1);
    const [expandedEmp, setExpandedEmp] = useState(null);

    useEffect(() => { setAttPage(1); setExpandedEmp(null); }, [attSearch, attView, attDate, attMonth]);

    return (
        <div className="space-y-5">
            {/* Controls */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap gap-4 items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                        <Fingerprint size={20} className="text-pink-500" /> Attendance — eSSL Sync
                    </h2>
                    <p className="text-sm text-slate-500 mt-0.5">Live data from biometric device via LAN bridge.</p>
                </div>
                <div className="flex gap-3 flex-wrap items-center">
                    <div className="flex rounded-lg border border-slate-200 overflow-hidden text-sm font-bold">
                        <button
                            onClick={() => setAttView('daily')}
                            className={`px-4 py-2 transition-colors ${attView === 'daily' ? 'bg-pink-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                        >Daily</button>
                        <button
                            onClick={() => setAttView('monthly')}
                            className={`px-4 py-2 transition-colors ${attView === 'monthly' ? 'bg-pink-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                        >Monthly</button>
                    </div>
                    {attView === 'daily'
                        ? <input type="date" value={attDate} onChange={e => setAttDate(e.target.value)}
                            className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                        : <input type="month" value={attMonth} onChange={e => setAttMonth(e.target.value)}
                            className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                    }
                    <input
                        type="text" placeholder="Search employee…" value={attSearch}
                        onChange={e => setAttSearch(e.target.value)}
                        className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none w-48"
                    />
                </div>
            </div>

            {/* Daily summary cards */}
            {attView === 'daily' && !attLoading && attendance.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {[
                        { label: 'Present', value: attendance.filter(a => a.status === 'Present' || a.status === 'Late' || a.manual_reason).length, color: 'emerald' },
                        { label: 'Half Day', value: attendance.filter(a => a.status === 'Half Day').length, color: 'amber' },
                        { label: 'Absent', value: Math.max(0, employees.filter(e => e.status === 'Active').length - attendance.length), color: 'red' },
                        { label: 'With OT', value: attendance.filter(a => (a.ot_hours || 0) > 0).length, color: 'purple' },
                        { label: 'Synced', value: attendance.length, color: 'slate' },
                    ].map(({ label, value, color }) => (
                        <div key={label} className={`bg-${color}-50 border border-${color}-200 rounded-xl p-4 text-center`}>
                            <div className={`text-3xl font-black text-${color}-700`}>{value}</div>
                            <div className={`text-xs font-bold text-${color}-600 mt-1`}>{label}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* Rules info box */}
            <div className="bg-pink-50 border border-pink-100 rounded-xl p-4 text-sm text-slate-600">
                <strong className="text-slate-800">Attendance Rules (Shift-Aware):</strong>
                <ul className="list-disc pl-5 mt-1 space-y-0.5">
                    <li><span className="font-bold text-emerald-600">Present</span> — Punched in on time and completed ≥ 8 normal hours (shift_start → shift_start+8h)</li>
                    <li><span className="font-bold text-orange-500">Late</span> — Completed 8 normal hours but punched in after shift start time</li>
                    <li><span className="font-bold text-amber-600">Half Day</span> — Worked 4h–8h of normal hours (in first OR second half of the 8h window)</li>
                    <li><span className="font-bold text-red-600">Absent</span> — Only one punch, or worked less than 4 normal hours</li>
                    <li><span className="font-bold text-purple-600">OT</span> — Time worked beyond shift_start + 8h (through shift end and after)</li>
                    <li><span className="font-bold text-slate-600">No Shift Assigned</span> — Falls back to hours-based: ≥ 8.0 h = Present, ≥ 4 h = Half Day</li>
                    <li><span className="font-bold text-amber-700">Lunch</span> — Auto-deducted when 4+ punches: gap between 2nd and 3rd punch</li>
                </ul>
            </div>

            {/* Attendance table */}
            {attLoading ? (
                <div className="py-20 text-center text-slate-500">Loading attendance…</div>
            ) : attendance.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                    <Fingerprint size={48} className="mx-auto text-slate-300 mb-4" />
                    <h3 className="text-lg font-bold text-slate-700">No Records Found</h3>
                    <p className="text-slate-500 text-sm mt-1">No punches synced for the selected {attView === 'daily' ? 'date' : 'month'}.</p>
                </div>
            ) : attView === 'daily' ? (() => {
                const filtered = attendance.filter(a => {
                    const emp = a.employees;
                    if (!attSearch) return true;
                    const name = emp ? `${emp.first_name} ${emp.last_name}`.toLowerCase() : '';
                    return name.includes(attSearch.toLowerCase()) || String(a.biometric_id).includes(attSearch);
                });
                const totalPages = Math.ceil(filtered.length / PER_PAGE);
                const paginated = filtered.slice((attPage - 1) * PER_PAGE, attPage * PER_PAGE);
                return (
                    <div className="space-y-3">
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
                            <table className="min-w-full divide-y divide-slate-200 text-sm">
                                <thead className="bg-slate-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Bio ID</th>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Employee</th>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Dept</th>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">First IN</th>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Last OUT</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Gross</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Lunch</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Normal</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">OT</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                    {paginated.map(a => {
                                        const emp = a.employees || employees.find(e => String(e.biometric_id).trim() === String(a.biometric_id).trim());
                                        const isBiometricSingle = a.first_in && a.last_out && new Date(a.first_in).getTime() === new Date(a.last_out).getTime();
                                        const hasManual = !!a.manual_reason;
                                        const showLastOut = hasManual || !isBiometricSingle;
                                        return (
                                            <React.Fragment key={a.id}>
                                                <tr className="hover:bg-slate-50 transition-colors">
                                                    <td className="px-4 py-3 font-mono font-bold text-xs text-slate-700">{a.biometric_id}</td>
                                                    <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                                                        {emp ? `${emp.first_name} ${emp.last_name}` : `#${a.biometric_id}`}
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-slate-500">{emp?.department || '—'}</td>
                                                    <td className="px-4 py-3 text-slate-700">{fmtTime(a.first_in)}</td>
                                                    <td className="px-4 py-3 text-slate-700">{showLastOut ? fmtTime(a.last_out) : '—'}</td>
                                                    <td className="px-4 py-3 text-center text-slate-600 font-medium">
                                                        {a.total_hours != null && showLastOut ? `${a.total_hours}h` : '—'}
                                                    </td>
                                                    <td className="px-4 py-3 text-center text-amber-600 font-medium">
                                                        {(a.lunch_hours > 0) ? `${a.lunch_hours}h` : '—'}
                                                    </td>
                                                    <td className="px-4 py-3 text-center text-emerald-700 font-bold">
                                                        {a.normal_hours != null && showLastOut ? `${a.normal_hours}h` : '—'}
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        {(a.ot_hours > 0)
                                                            ? <span className="font-bold text-purple-700">{a.ot_hours}h</span>
                                                            : '—'}
                                                    </td>
                                                    <td className="px-4 py-3 text-center"><StatusBadge status={a.status} manualReason={a.manual_reason} /></td>
                                                </tr>
                                                {hasManual && (
                                                    <tr className="bg-blue-50/50">
                                                        <td colSpan="10" className="px-4 py-2 text-xs text-blue-700 border-b border-blue-100">
                                                            <strong>Manual Entry ({a.manual_reason}):</strong>{' '}
                                                            {a.manual_start && a.manual_end ? `Start: ${a.manual_start} → End: ${a.manual_end} · ` : ''}
                                                            {a.total_hours}h Gross ({a.normal_hours}h Normal, {a.ot_hours}h OT).
                                                            {isBiometricSingle
                                                                ? ' Biometric: single punch only (device punch preserved).'
                                                                : ` Biometric IN: ${fmtTime(a.first_in)}.`}
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {totalPages > 1 && <Paginator page={attPage} total={totalPages} count={filtered.length} perPage={PER_PAGE} setPage={setAttPage} />}
                    </div>
                );
            })() : (() => {
                // Monthly grouped view
                const grouped = {};
                attendance.forEach(a => {
                    const bio = a.biometric_id;
                    if (!grouped[bio]) {
                        const emp = a.employees || employees.find(e => String(e.biometric_id).trim() === String(bio).trim());
                        grouped[bio] = { bio, emp, records: [], present: 0, halfDay: 0, absent: 0, totalOT: 0 };
                    }
                    grouped[bio].records.push(a);
                    if (a.status === 'Present' || a.status === 'Late' || a.manual_reason) grouped[bio].present++;
                    if (a.status === 'Half Day') grouped[bio].halfDay++;
                    if (a.status === 'Absent') grouped[bio].absent++;
                    grouped[bio].totalOT += (a.ot_hours || 0);
                });
                const groupArr = Object.values(grouped).filter(g => {
                    if (!attSearch) return true;
                    const name = g.emp ? `${g.emp.first_name} ${g.emp.last_name}`.toLowerCase() : '';
                    return name.includes(attSearch.toLowerCase()) || String(g.bio).includes(attSearch);
                });
                const totalPages = Math.ceil(groupArr.length / PER_PAGE);
                const paginated = groupArr.slice((attPage - 1) * PER_PAGE, attPage * PER_PAGE);
                return (
                    <div className="space-y-3">
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            <table className="min-w-full divide-y divide-slate-200 text-sm">
                                <thead className="bg-slate-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Employee</th>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Bio ID</th>
                                        <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Dept</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-emerald-600 uppercase">Present</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-amber-600 uppercase">Half Day</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-red-600 uppercase">Absent</th>
                                        <th className="px-4 py-3 text-center text-xs font-bold text-purple-600 uppercase">Total OT</th>
                                        <th className="px-4 py-3"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                    {paginated.map(g => {
                                        const isExp = expandedEmp === g.bio;
                                        return (
                                            <React.Fragment key={g.bio}>
                                                <tr
                                                    className={`hover:bg-slate-50 cursor-pointer transition-colors ${isExp ? 'bg-pink-50/40' : ''}`}
                                                    onClick={() => setExpandedEmp(isExp ? null : g.bio)}
                                                >
                                                    <td className="px-4 py-3 font-semibold text-slate-900">
                                                        {g.emp ? `${g.emp.first_name} ${g.emp.last_name}` : `#${g.bio}`}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{g.bio}</td>
                                                    <td className="px-4 py-3 text-xs text-slate-500">{g.emp?.department || '—'}</td>
                                                    <td className="px-4 py-3 text-center font-bold text-emerald-600">{g.present}</td>
                                                    <td className="px-4 py-3 text-center font-bold text-amber-600">{g.halfDay}</td>
                                                    <td className="px-4 py-3 text-center font-bold text-red-600">{g.absent}</td>
                                                    <td className="px-4 py-3 text-center font-bold text-purple-600">
                                                        {g.totalOT > 0 ? `${g.totalOT.toFixed(1)}h` : '—'}
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-slate-400">{isExp ? <ChevronDown size={16} className="inline" /> : <ChevronRight size={16} className="inline" />}</td>
                                                </tr>
                                                {isExp && (
                                                    <tr>
                                                        <td colSpan="8" className="bg-slate-50/80 border-t border-slate-200">
                                                            <div className="px-8 py-4">
                                                                <h4 className="text-sm font-bold text-slate-700 mb-3">
                                                                    Daily Logs — {g.emp ? `${g.emp.first_name} ${g.emp.last_name}` : `#${g.bio}`}
                                                                </h4>
                                                                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
                                                                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                                                                        <thead className="bg-slate-50">
                                                                            <tr>
                                                                                <th className="px-3 py-2 text-left font-bold text-slate-500 uppercase">Date</th>
                                                                                <th className="px-3 py-2 text-left font-bold text-slate-500 uppercase">First IN</th>
                                                                                <th className="px-3 py-2 text-left font-bold text-slate-500 uppercase">Last OUT</th>
                                                                                <th className="px-3 py-2 text-center font-bold text-slate-500 uppercase">Gross</th>
                                                                                <th className="px-3 py-2 text-center font-bold text-slate-500 uppercase">Lunch</th>
                                                                                <th className="px-3 py-2 text-center font-bold text-slate-500 uppercase">Normal</th>
                                                                                <th className="px-3 py-2 text-center font-bold text-slate-500 uppercase">OT</th>
                                                                                <th className="px-3 py-2 text-center font-bold text-slate-500 uppercase">Status</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-slate-100 bg-white">
                                                                            {g.records
                                                                                .sort((a, b) => new Date(b.attendance_date) - new Date(a.attendance_date))
                                                                                .map(rec => {
                                                                                    const single = rec.first_in && rec.last_out &&
                                                                                        new Date(rec.first_in).getTime() === new Date(rec.last_out).getTime();
                                                                                    return (
                                                                                        <React.Fragment key={rec.id}>
                                                                                            <tr className="hover:bg-slate-50/50">
                                                                                                <td className="px-3 py-2 font-medium text-slate-700">{fmtDate(rec.attendance_date)}</td>
                                                                                                <td className="px-3 py-2 text-slate-600">{fmtTime(rec.first_in)}</td>
                                                                                                <td className="px-3 py-2 text-slate-600">
                                                                                                    {rec.manual_reason
                                                                                                        ? <span className="text-blue-700 font-semibold">{fmtTime(rec.last_out)} <span className="text-[10px] bg-blue-100 px-1 rounded">manual</span></span>
                                                                                                        : (single ? '—' : fmtTime(rec.last_out))}
                                                                                                </td>
                                                                                                <td className="px-3 py-2 text-center text-slate-600">
                                                                                                    {rec.total_hours != null && (rec.manual_reason || !single) ? `${rec.total_hours}h` : '—'}
                                                                                                </td>
                                                                                                <td className="px-3 py-2 text-center text-amber-600">
                                                                                                    {(rec.lunch_hours > 0) ? `${rec.lunch_hours}h` : '—'}
                                                                                                </td>
                                                                                                <td className="px-3 py-2 text-center font-bold text-emerald-700">
                                                                                                    {rec.normal_hours != null && (rec.manual_reason || !single) ? `${rec.normal_hours}h` : '—'}
                                                                                                </td>
                                                                                                <td className="px-3 py-2 text-center font-bold text-purple-700">
                                                                                                    {(rec.ot_hours > 0) ? `${rec.ot_hours}h` : '—'}
                                                                                                </td>
                                                                                                <td className="px-3 py-2 text-center"><StatusBadge status={rec.status} manualReason={rec.manual_reason} /></td>
                                                                                            </tr>
                                                                                            {rec.manual_reason && (
                                                                                                <tr className="bg-blue-50/50">
                                                                                                    <td colSpan="8" className="px-3 py-1.5 text-xs text-blue-700 border-b border-blue-100">
                                                                                                        <strong>Manual ({rec.manual_reason}):</strong>{' '}
                                                                                                        {rec.manual_start && rec.manual_end ? `${rec.manual_start} → ${rec.manual_end} · ` : ''}
                                                                                                        {rec.normal_hours}h Normal, {rec.ot_hours}h OT
                                                                                                    </td>
                                                                                                </tr>
                                                                                            )}
                                                                                        </React.Fragment>
                                                                                    );
                                                                                })}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {totalPages > 1 && <Paginator page={attPage} total={totalPages} count={groupArr.length} perPage={PER_PAGE} setPage={setAttPage} />}
                    </div>
                );
            })()}
        </div>
    );
}
