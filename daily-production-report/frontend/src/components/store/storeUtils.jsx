import React from 'react';

export const statusBadge = (s) => {
    const map = { 
        Pending: 'bg-amber-100 text-amber-800', 
        Approved: 'bg-emerald-100 text-emerald-800', 
        Rejected: 'bg-red-100 text-red-800' 
    };
    return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${map[s] || 'bg-slate-100 text-slate-700'}`}>{s}</span>;
};
