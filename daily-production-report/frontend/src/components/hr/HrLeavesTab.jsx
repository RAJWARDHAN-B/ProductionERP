import React, { useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { Field, inp, sel, fmtDate } from './hrUtils';

export default function HrLeavesTab({
    employees, employeeLeaves, leavesLoading, companyHolidays, onRefreshLeaves
}) {
    const [leaveForm, setLeaveForm] = useState({
        employee_id: '',
        from_date: new Date().toISOString().split('T')[0],
        to_date: new Date().toISOString().split('T')[0]
    });
    const [leaveSubmitting, setLeaveSubmitting] = useState(false);
    const [leavesSearch, setLeavesSearch] = useState('');

    const currentYear = new Date().getFullYear();

    const activeStaff = employees.filter(e => e.category !== 'Contractual' && e.status === 'Active');
    const filtered = activeStaff.filter(e => {
        if (!leavesSearch) return true;
        return `${e.first_name} ${e.last_name}`.toLowerCase().includes(leavesSearch.toLowerCase()) ||
            String(e.biometric_id).includes(leavesSearch);
    });

    const empLeaveStats = filtered.map(emp => {
        const totalPL = 18;
        const usedLeaves = employeeLeaves.filter(l =>
            l.employee_id === emp.id &&
            new Date(l.leave_date).getFullYear() === currentYear
        );
        const usedPL = usedLeaves.filter(l => l.leave_type === 'PL').length;
        const remainingPL = Math.max(0, totalPL - usedPL);
        return { ...emp, totalPL, usedPL, remainingPL, leaveHistory: usedLeaves };
    });

    const handleAssignLeave = async (e) => {
        e.preventDefault();
        if (!leaveForm.employee_id || !leaveForm.from_date || !leaveForm.to_date) return;
        setLeaveSubmitting(true);
        try {
            const from = new Date(leaveForm.from_date);
            const to = new Date(leaveForm.to_date);
            if (to < from) throw new Error("To date cannot be before From date");

            const empStat = empLeaveStats.find(emp => emp.id === leaveForm.employee_id);
            let remaining = empStat ? empStat.remainingPL : 0;

            const inserts = [];
            for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
                const dateStr = d.toISOString().split('T')[0];
                const dayOfWeek = d.getDay();
                const isHoliday = companyHolidays.some(h => h.holiday_date === dateStr);
                if (dayOfWeek === 4 || isHoliday) continue;
                let leaveType = 'Unpaid';
                if (remaining > 0) { leaveType = 'PL'; remaining -= 1; }
                inserts.push({ employee_id: leaveForm.employee_id, leave_date: dateStr, leave_type: leaveType });
            }

            if (inserts.length > 0) {
                const { error } = await supabase.from('employee_leaves').insert(inserts);
                if (error) throw error;
            }
            onRefreshLeaves();
            setLeaveForm(prev => ({ ...prev, from_date: new Date().toISOString().split('T')[0], to_date: new Date().toISOString().split('T')[0] }));
        } catch (err) {
            alert('Error: ' + err.message);
        } finally {
            setLeaveSubmitting(false);
        }
    };

    const handleDeleteLeave = async (id) => {
        if (!window.confirm('Remove this PL entry?')) return;
        await supabase.from('employee_leaves').delete().eq('id', id);
        onRefreshLeaves();
    };

    return (
        <div className="space-y-5">
            <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
                <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-1">
                    <FileText size={20} className="text-pink-500" /> Paid Leaves Management
                </h2>
                <p className="text-sm text-slate-500 mb-5">Track and assign Paid Leaves for staff employees. PL accrues at 1.5 days/month after 6 months of service.</p>

                {/* Assign Leave Form */}
                <form onSubmit={handleAssignLeave} className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-wrap gap-4 items-end">
                    <Field label="Employee" required className="flex-1 min-w-[200px]">
                        <select required value={leaveForm.employee_id} onChange={e => setLeaveForm(prev => ({ ...prev, employee_id: e.target.value }))} className={sel}>
                            <option value="">Select employee…</option>
                            {activeStaff.map(e => <option key={e.id} value={e.id}>{e.first_name} {e.last_name} (#{e.biometric_id})</option>)}
                        </select>
                    </Field>
                    <Field label="From Date" required className="flex-1 min-w-[150px]">
                        <input required type="date" value={leaveForm.from_date} onChange={e => setLeaveForm(prev => ({ ...prev, from_date: e.target.value }))} className={inp} />
                    </Field>
                    <Field label="To Date" required className="flex-1 min-w-[150px]">
                        <input required type="date" value={leaveForm.to_date} onChange={e => setLeaveForm(prev => ({ ...prev, to_date: e.target.value }))} className={inp} />
                    </Field>
                    <button type="submit" disabled={leaveSubmitting} className="bg-pink-600 hover:bg-pink-700 text-white px-5 py-2 rounded-lg font-bold shadow-sm flex items-center gap-2 h-10 disabled:opacity-50">
                        <Plus size={16} /> {leaveSubmitting ? 'Assigning…' : 'Assign Leave'}
                    </button>
                </form>
            </div>

            {/* Search */}
            <div className="flex gap-3">
                <input type="text" placeholder="Search employee…" value={leavesSearch} onChange={e => setLeavesSearch(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none w-64" />
            </div>

            {/* Employee Leave Table */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Employee</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Department</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">DOJ</th>
                            <th className="px-4 py-3 text-center text-xs font-bold text-emerald-600 uppercase">Total PL Accrued</th>
                            <th className="px-4 py-3 text-center text-xs font-bold text-amber-600 uppercase">Used PL</th>
                            <th className="px-4 py-3 text-center text-xs font-bold text-blue-600 uppercase">Remaining PL</th>
                            <th className="px-4 py-3 text-right text-xs font-bold text-slate-500 uppercase">Leave History</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {leavesLoading ? (
                            <tr><td colSpan="7" className="px-4 py-10 text-center text-slate-500">Loading…</td></tr>
                        ) : empLeaveStats.length === 0 ? (
                            <tr><td colSpan="7" className="px-4 py-10 text-center text-slate-500">No staff employees found.</td></tr>
                        ) : empLeaveStats.map(emp => (
                            <React.Fragment key={emp.id}>
                                <tr className="hover:bg-slate-50 transition-colors">
                                    <td className="px-4 py-3">
                                        <div className="font-bold text-slate-900">{emp.first_name} {emp.last_name}</div>
                                        <div className="text-xs text-slate-400">#{emp.biometric_id}</div>
                                    </td>
                                    <td className="px-4 py-3 text-slate-600 text-xs">{emp.department || '—'}</td>
                                    <td className="px-4 py-3 text-slate-600 text-xs">{fmtDate(emp.doj || emp.joining_date)}</td>
                                    <td className="px-4 py-3 text-center font-bold text-emerald-700">{emp.totalPL}</td>
                                    <td className="px-4 py-3 text-center font-bold text-amber-600">{emp.usedPL}</td>
                                    <td className="px-4 py-3 text-center">
                                        <span className={`font-bold ${emp.remainingPL > 0 ? 'text-blue-600' : 'text-red-500'}`}>{emp.remainingPL}</span>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        {emp.leaveHistory.length > 0 ? (
                                            <div className="flex flex-wrap justify-end gap-1">
                                                {emp.leaveHistory
                                                    .sort((a, b) => new Date(b.leave_date) - new Date(a.leave_date))
                                                    .slice(0, 6)
                                                    .map(lh => (
                                                        <span key={lh.id} className={`flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded ${lh.leave_type === 'PL' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700'}`} title={lh.leave_type}>
                                                            {fmtDate(lh.leave_date)} {lh.leave_type === 'Unpaid' ? '(U)' : ''}
                                                            <button onClick={() => handleDeleteLeave(lh.id)} className="ml-0.5 text-red-500 hover:text-red-700 font-black">×</button>
                                                        </span>
                                                    ))}
                                                {emp.leaveHistory.length > 6 && <span className="text-[10px] text-slate-500">+{emp.leaveHistory.length - 6} more</span>}
                                            </div>
                                        ) : <span className="text-slate-400 text-xs">No leaves assigned</span>}
                                    </td>
                                </tr>
                            </React.Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
