import React from 'react';

// ── Shared input / select class strings ────────────────────────
export const inp = 'w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-pink-500 focus:border-pink-500 outline-none bg-white transition-colors';
export const sel = inp + ' appearance-none';

// ── Reusable field wrapper ─────────────────────────────────────
export const Field = ({ label, required, children, className = '' }) => (
    <div className={className}>
        <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
            {label}{required && <span className="text-pink-500 ml-0.5">*</span>}
        </label>
        {children}
    </div>
);

// ── Attendance status badge ────────────────────────────────────
export const StatusBadge = ({ status, manualReason }) => {
    const cls = {
        Present: 'bg-emerald-100 text-emerald-800',
        'Half Day': 'bg-amber-100 text-amber-800',
        Absent: 'bg-red-100 text-red-800',
        Late: 'bg-orange-100 text-orange-800',
        'On Leave': 'bg-blue-100 text-blue-800',
    }[status] || 'bg-slate-100 text-slate-700';
    return (
        <div className="flex flex-col items-center justify-center gap-1">
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${cls}`}>{status || '—'}</span>
            {manualReason && <span className="text-[9px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">Manual: {manualReason}</span>}
        </div>
    );
};

// ── Format helpers ─────────────────────────────────────────────
export const fmtTime = (ts) =>
    ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';

export const fmtDate = (d) =>
    d ? new Date(d + (d.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-IN') : '—';

// ── Default employee form ──────────────────────────────────────
export const EMPTY_EMP = {
    first_name: '', last_name: '', biometric_id: '',
    role: '', designation: '', department: '', category: 'Staff',
    gender: '', phone: '', email: '',
    status: 'Active',
    doj: new Date().toISOString().split('T')[0],
    joining_date: new Date().toISOString().split('T')[0],
    dob: '', aadhaar: '', pan: '', state: '',
    exit_date: '', contractor_name: '',
    shift_id: '', basic_salary: '',
    bank_account_no: '', bank_name: '', uan_no: '', esic_no: ''
};

// ── Default shift form ─────────────────────────────────────────
export const EMPTY_SHIFT = { name: '', start_time: '07:00', end_time: '19:00', crosses_midnight: false, normal_hours: 8.0 };

// ── Shared Paginator ───────────────────────────────────────────
export function Paginator({ page, total, count, perPage, setPage }) {
    return (
        <div className="flex justify-between items-center px-4 py-3 bg-white border border-slate-200 rounded-xl shadow-sm text-sm">
            <span className="text-slate-500">
                Showing <span className="font-medium">{(page - 1) * perPage + 1}</span>–
                <span className="font-medium">{Math.min(page * perPage, count)}</span> of{' '}
                <span className="font-medium">{count}</span>
            </span>
            <div className="flex gap-2 font-medium">
                <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                    className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed">
                    Previous
                </button>
                <span className="px-3 py-1.5 bg-slate-100 rounded-md text-slate-700">Page {page} of {total}</span>
                <button disabled={page === total} onClick={() => setPage(p => p + 1)}
                    className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed">
                    Next
                </button>
            </div>
        </div>
    );
}
