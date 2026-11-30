import React, { useState, useEffect, useCallback } from 'react';
import { LogOut, Users, Fingerprint, Calendar, Briefcase, Edit2, Clock, FileText, ChevronRight } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { companyBranding } from '../companyBranding';
import CompanyLogo from './CompanyLogo';

import HrEmployeesTab    from './hr/HrEmployeesTab';
import HrAttendanceTab   from './hr/HrAttendanceTab';
import HrManualEntryTab  from './hr/HrManualEntryTab';
import HrShiftsTab       from './hr/HrShiftsTab';
import HrCalendarTab     from './hr/HrCalendarTab';
import HrLeavesTab       from './hr/HrLeavesTab';
import HrPayrollTab      from './hr/HrPayrollTab';

// ── Helpers ───────────────────────────────────────────────────────────────────
const today = new Date();
const TODAY_STR  = today.toISOString().split('T')[0];
const THIS_MONTH = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

/** Paginate Supabase query with offset .range(). */
async function fetchAllPages(queryFn, pageSize = 1000) {
    let rows = [], offset = 0;
    while (true) {
        const { data, error } = await queryFn(offset, offset + pageSize - 1);
        if (error) { console.error('HrLayout fetchAllPages:', error); break; }
        rows = rows.concat(data || []);
        if (!data || data.length < pageSize) break;
        offset += pageSize;
    }
    return rows;
}

// ── Nav definition (outside component to avoid recreating each render) ────────
const NAV = [
    { key: 'employees',  label: 'Employee Master', icon: Users },
    { key: 'attendance', label: 'Attendance',       icon: Fingerprint },
    { key: 'manual',     label: 'Manual Entry',     icon: Edit2 },
    { key: 'shifts',     label: 'Shift Settings',   icon: Clock },
    { key: 'calendar',   label: 'Calendar',         icon: Calendar },
    { key: 'leaves',     label: 'Leaves & PL',      icon: FileText },
    { key: 'payroll',    label: 'Payroll',           icon: Briefcase },
];

// ── Component ─────────────────────────────────────────────────────────────────
export default function HrLayout({ session }) {
    // ── Tab persistence ───────────────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState(
        () => localStorage.getItem('hrActiveTab') || 'employees'
    );
    useEffect(() => { localStorage.setItem('hrActiveTab', activeTab); }, [activeTab]);

    // ── Global data ───────────────────────────────────────────────────────────
    const [employees,      setEmployees]      = useState([]);
    const [empLoading,     setEmpLoading]     = useState(true);
    const [shifts,         setShifts]         = useState([]);
    const [companyHolidays,setCompanyHolidays]= useState([]);
    const [employeeLeaves, setEmployeeLeaves] = useState([]);
    const [leavesLoading,  setLeavesLoading]  = useState(false);

    // ── Attendance state (owned here so Manual Entry can trigger a refresh) ───
    const [attendance, setAttendance] = useState([]);
    const [attLoading, setAttLoading] = useState(false);
    const [attView,    setAttView]    = useState('daily');
    const [attDate,    setAttDate]    = useState(TODAY_STR);
    const [attMonth,   setAttMonth]   = useState(THIS_MONTH);

    // ── Data fetchers ─────────────────────────────────────────────────────────
    const fetchEmployees = useCallback(async () => {
        setEmpLoading(true);
        const { data, error } = await supabase.from('employees').select('*, shifts(name)');
        if (error) { console.error('fetchEmployees:', error); }
        else {
            // Numeric biometric IDs sort numerically, string IDs sort lexicographically
            const sorted = (data || []).sort((a, b) => {
                const na = Number(a.biometric_id), nb = Number(b.biometric_id);
                if (!isNaN(na) && !isNaN(nb)) return na - nb;
                return String(a.biometric_id).localeCompare(String(b.biometric_id));
            });
            setEmployees(sorted);
        }
        setEmpLoading(false);
    }, []);

    const fetchShifts = useCallback(async () => {
        const { data, error } = await supabase.from('shifts').select('*').order('name');
        if (error) console.error('fetchShifts:', error);
        else setShifts(data || []);
    }, []);

    const fetchHolidays = useCallback(async () => {
        const { data, error } = await supabase.from('company_holidays').select('*').order('holiday_date');
        if (error) console.error('fetchHolidays:', error);
        else setCompanyHolidays(data || []);
    }, []);

    const fetchEmployeeLeaves = useCallback(async () => {
        setLeavesLoading(true);
        const { data, error } = await supabase.from('employee_leaves').select('*').order('leave_date');
        if (error) console.error('fetchEmployeeLeaves:', error);
        else setEmployeeLeaves(data || []);
        setLeavesLoading(false);
    }, []);

    const fetchDailyAtt = useCallback(async (date) => {
        setAttLoading(true);
        const { data, error } = await supabase
            .from('attendance_daily')
            .select('*, employees!attendance_daily_employee_id_fkey(first_name, last_name, department, role, designation)')
            .eq('attendance_date', date)
            .order('first_in', { ascending: true });
        if (error) console.error('fetchDailyAtt:', error);
        setAttendance(data || []);
        setAttLoading(false);
    }, []);

    const fetchMonthlyAtt = useCallback(async (month) => {
        setAttLoading(true);
        const [yyyy, mm] = month.split('-').map(Number);
        const from = `${month}-01`;
        const to   = `${month}-${String(new Date(yyyy, mm, 0).getDate()).padStart(2, '0')}`;
        const rows = await fetchAllPages((lo, hi) =>
            supabase
                .from('attendance_daily')
                .select('*, employees!attendance_daily_employee_id_fkey(first_name, last_name, department, role, designation)')
                .gte('attendance_date', from)
                .lte('attendance_date', to)
                .order('attendance_date', { ascending: false })
                .range(lo, hi)
        );
        setAttendance(rows);
        setAttLoading(false);
    }, []);

    // ── Initial load ──────────────────────────────────────────────────────────
    useEffect(() => {
        fetchEmployees();
        fetchShifts();
        fetchHolidays();
        fetchEmployeeLeaves();
    }, [fetchEmployees, fetchShifts, fetchHolidays, fetchEmployeeLeaves]);

    // Refresh attendance when tab, view, or date/month changes
    useEffect(() => {
        if (activeTab !== 'attendance') return;
        if (attView === 'daily') fetchDailyAtt(attDate);
        else fetchMonthlyAtt(attMonth);
    }, [activeTab, attView, attDate, attMonth, fetchDailyAtt, fetchMonthlyAtt]);

    // ── Helpers ───────────────────────────────────────────────────────────────
    const handleAttendanceUpdated = useCallback(() => {
        if (attView === 'daily') fetchDailyAtt(attDate);
        else fetchMonthlyAtt(attMonth);
    }, [attView, attDate, attMonth, fetchDailyAtt, fetchMonthlyAtt]);

    const handleSignOut = () => supabase.auth.signOut();

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
            {/* ── Header ── */}
            <header className="bg-slate-900 shadow-lg border-b-4 border-pink-600 z-20 no-print">
                <div className="max-w-full px-4 sm:px-6 py-3 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700">
                            <CompanyLogo className="h-10 object-contain" fallbackClassName="text-white font-bold" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-white tracking-wide leading-tight">HRMS Portal</h1>
                            <p className="text-xs text-pink-400 uppercase tracking-widest font-bold">{companyBranding.name}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="hidden md:flex flex-col text-right">
                            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Human Resources</span>
                            <span className="text-sm text-slate-200 font-bold">{session?.user?.email}</span>
                        </div>
                        <button
                            onClick={handleSignOut}
                            className="bg-slate-800 hover:bg-red-600 transition-colors text-slate-200 px-4 py-2 rounded border border-slate-700 hover:border-red-600 flex items-center gap-2 text-sm font-bold"
                        >
                            <LogOut size={16} /> Sign Out
                        </button>
                    </div>
                </div>
            </header>

            <div className="flex flex-1 overflow-hidden no-print">
                {/* ── Sidebar ── */}
                <aside className="w-56 bg-slate-900 text-white flex-shrink-0 flex flex-col">
                    <nav className="flex-1 py-4">
                        {NAV.map(({ key, label, icon: Icon }) => {
                            const active = activeTab === key;
                            return (
                                <button
                                    key={key}
                                    onClick={() => setActiveTab(key)}
                                    className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-semibold transition-all text-left
                                        ${active ? 'bg-pink-600 text-white border-r-4 border-pink-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                                >
                                    <Icon size={17} />
                                    <span>{label}</span>
                                    {active && <ChevronRight size={14} className="ml-auto" />}
                                </button>
                            );
                        })}
                    </nav>
                    <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">v2.1 · HRMS Portal</div>
                </aside>

                {/* ── Main Content ── */}
                <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
                    {activeTab === 'employees' && (
                        <HrEmployeesTab
                            employees={employees}
                            shifts={shifts}
                            empLoading={empLoading}
                            onRefresh={fetchEmployees}
                        />
                    )}

                    {activeTab === 'attendance' && (
                        <HrAttendanceTab
                            employees={employees}
                            attendance={attendance}
                            attLoading={attLoading}
                            attView={attView}    setAttView={setAttView}
                            attDate={attDate}    setAttDate={setAttDate}
                            attMonth={attMonth}  setAttMonth={setAttMonth}
                        />
                    )}

                    {activeTab === 'manual' && (
                        <HrManualEntryTab
                            employees={employees}
                            shifts={shifts}
                            onAttendanceUpdated={handleAttendanceUpdated}
                        />
                    )}

                    {activeTab === 'shifts' && (
                        <HrShiftsTab
                            shifts={shifts}
                            employees={employees}
                            onRefreshShifts={fetchShifts}
                            onRefreshEmployees={fetchEmployees}
                        />
                    )}

                    {activeTab === 'calendar' && (
                        <HrCalendarTab
                            companyHolidays={companyHolidays}
                            onRefreshHolidays={fetchHolidays}
                        />
                    )}

                    {activeTab === 'leaves' && (
                        <HrLeavesTab
                            employees={employees}
                            employeeLeaves={employeeLeaves}
                            leavesLoading={leavesLoading}
                            companyHolidays={companyHolidays}
                            onRefreshLeaves={fetchEmployeeLeaves}
                        />
                    )}

                    {activeTab === 'payroll' && (
                        <HrPayrollTab
                            employees={employees}
                            companyHolidays={companyHolidays}
                            employeeLeaves={employeeLeaves}
                        />
                    )}
                </main>
            </div>
        </div>
    );
}
