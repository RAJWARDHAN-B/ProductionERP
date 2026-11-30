import React, { useState } from 'react';
import { Calendar, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { Field, inp, fmtDate } from './hrUtils';

export default function HrCalendarTab({ companyHolidays, onRefreshHolidays }) {
    const [holidayForm, setHolidayForm] = useState({ date: '', name: '' });
    const [holidaySubmitting, setHolidaySubmitting] = useState(false);
    const [calMonth, setCalMonth] = useState(
        `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    );

    const handleSaveHoliday = async (e) => {
        e.preventDefault();
        setHolidaySubmitting(true);
        try {
            const { error } = await supabase.from('company_holidays').insert([{
                holiday_date: holidayForm.date,
                holiday_name: holidayForm.name
            }]);
            if (error) {
                if (error.code === '23505') throw new Error("A holiday on this date already exists.");
                throw error;
            }
            setHolidayForm({ date: '', name: '' });
            onRefreshHolidays();
        } catch (err) {
            alert('Error: ' + err.message);
        } finally {
            setHolidaySubmitting(false);
        }
    };

    const handleDeleteHoliday = async (id) => {
        if (!window.confirm('Delete this holiday?')) return;
        await supabase.from('company_holidays').delete().eq('id', id);
        onRefreshHolidays();
    };

    const [y, m] = calMonth.split('-');
    const year = parseInt(y);
    const month = parseInt(m) - 1;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let i = 1; i <= daysInMonth; i++) days.push(i);

    return (
        <div className="space-y-6 max-w-5xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Left: form + list */}
                <div className="md:col-span-1 space-y-6">
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-4">
                            <Calendar size={20} className="text-pink-500" /> Holidays
                        </h2>
                        <p className="text-sm text-slate-500 mb-6">Define public holidays. Payroll automatically counts holidays falling in a selected month.</p>

                        <form onSubmit={handleSaveHoliday} className="flex flex-col gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
                            <Field label="Date" required>
                                <input required type="date" value={holidayForm.date} onChange={e => setHolidayForm({ ...holidayForm, date: e.target.value })} className={inp} />
                            </Field>
                            <Field label="Holiday Name" required>
                                <input required type="text" placeholder="e.g. Independence Day" value={holidayForm.name} onChange={e => setHolidayForm({ ...holidayForm, name: e.target.value })} className={inp} />
                            </Field>
                            <button type="submit" disabled={holidaySubmitting}
                                className="bg-pink-600 hover:bg-pink-700 text-white px-6 py-2 rounded-lg font-bold shadow-sm transition-colors flex items-center justify-center gap-2 h-10 disabled:opacity-50 mt-2">
                                <Plus size={16} /> {holidaySubmitting ? 'Adding...' : 'Add Holiday'}
                            </button>
                        </form>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Date</th>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Holiday</th>
                                    <th className="px-5 py-3 text-right font-bold text-slate-500 uppercase"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {companyHolidays.length === 0 ? (
                                    <tr><td colSpan="3" className="px-5 py-8 text-center text-slate-500">No holidays defined yet.</td></tr>
                                ) : companyHolidays.map(h => (
                                    <tr key={h.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-5 py-3 font-semibold text-slate-700">{fmtDate(h.holiday_date)}</td>
                                        <td className="px-5 py-3 text-slate-600 font-medium">{h.holiday_name}</td>
                                        <td className="px-5 py-3 text-right">
                                            <button onClick={() => handleDeleteHoliday(h.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                                                <Trash2 size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Right: Visual calendar */}
                <div className="md:col-span-2">
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 h-full">
                        <div className="flex flex-wrap items-center justify-between mb-6 gap-4">
                            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">Visual Calendar</h3>
                            <input type="month" value={calMonth} onChange={e => setCalMonth(e.target.value)} className={inp + ' w-48'} />
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold mb-2">
                            <div className="text-slate-500">Sun</div>
                            <div className="text-slate-500">Mon</div>
                            <div className="text-slate-500">Tue</div>
                            <div className="text-slate-500">Wed</div>
                            <div className="text-emerald-600">Thu ★</div>
                            <div className="text-slate-500">Fri</div>
                            <div className="text-slate-500">Sat</div>
                        </div>
                        <div className="grid grid-cols-7 gap-2">
                            {days.map((d, i) => {
                                if (!d) return <div key={i} className="h-24 bg-slate-50/50 rounded-lg border border-transparent"></div>;
                                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                                const hol = companyHolidays.find(h => h.holiday_date === dateStr);
                                const isToday = dateStr === new Date().toISOString().split('T')[0];
                                const isThursday = new Date(year, month, d).getDay() === 4;

                                let borderCls, bgCls;
                                if (isToday) { borderCls = 'border-pink-500'; bgCls = 'bg-pink-50 shadow-sm'; }
                                else if (hol) { borderCls = 'border-amber-300'; bgCls = 'bg-amber-50 shadow-sm'; }
                                else if (isThursday) { borderCls = 'border-emerald-300'; bgCls = 'bg-emerald-50'; }
                                else { borderCls = 'border-slate-200'; bgCls = 'bg-white hover:bg-slate-50 transition-colors'; }

                                return (
                                    <div key={i} className={`h-24 rounded-lg p-2 flex flex-col justify-between border ${borderCls} ${bgCls}`}>
                                        <span className={`self-end font-bold text-sm ${isToday ? 'text-pink-600' : isThursday && !hol ? 'text-emerald-600' : 'text-slate-700'}`}>{d}</span>
                                        {hol && (
                                            <div className="text-[10px] font-bold text-amber-800 leading-tight bg-amber-200/60 px-1.5 py-1 rounded line-clamp-2" title={hol.holiday_name}>
                                                {hol.holiday_name}
                                            </div>
                                        )}
                                        {isThursday && !hol && (
                                            <div className="text-[10px] font-bold text-emerald-700 leading-tight bg-emerald-100 px-1.5 py-1 rounded">
                                                Weekly Off
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                        <div className="flex flex-wrap gap-3 mt-4 text-xs">
                            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block"></span> Thursday (Weekly Off)</span>
                            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-100 border border-amber-300 inline-block"></span> Company Holiday</span>
                            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-pink-100 border border-pink-500 inline-block"></span> Today</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
