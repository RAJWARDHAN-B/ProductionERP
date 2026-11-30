// Shared utilities for Quality module

export function parseQualityOps(raw) {
    if (!Array.isArray(raw) || raw.length === 0) return [];
    if (typeof raw[0] === 'string') return raw.map(s => ({ stepName: s, reasons: [] }));
    return raw;
}

export function stepNames(ops) {
    return ops.map(o => o.stepName);
}

// ─── Reusable UI Components ──────────────────────────────────────────────────

import React from 'react';

export function SectionHeader({ icon: Icon, title }) {
    return (
        <div className="bg-slate-100 border-b border-slate-200 px-6 py-4 flex items-center gap-3">
            {Icon && <Icon size={20} className="text-rose-600" />}
            <h2 className="text-base font-extrabold text-slate-800 uppercase tracking-widest">{title}</h2>
        </div>
    );
}
