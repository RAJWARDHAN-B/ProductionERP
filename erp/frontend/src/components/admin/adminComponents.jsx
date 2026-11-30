import React from 'react';

export function SectionHeader({ icon: Icon, title, color = 'text-slate-600' }) {
  return (
    <div className="bg-slate-100 border-b border-slate-200 px-6 py-4 flex items-center gap-3">
      <Icon size={20} className={color} />
      <h2 className="text-base font-extrabold text-slate-800 uppercase tracking-widest">{title}</h2>
    </div>
  );
}

export function Badge({ children, variant = 'default' }) {
  const colors = {
    default: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-100 text-emerald-700',
    amber: 'bg-amber-100 text-amber-700',
    red: 'bg-red-100 text-red-700',
    blue: 'bg-blue-100 text-blue-700',
  };
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-bold ${colors[variant] || colors.default}`}>{children}</span>
  );
}

export function EmptyState({ message }) {
  return (
    <div className="py-12 text-center text-slate-400 text-sm font-medium italic">{message}</div>
  );
}
