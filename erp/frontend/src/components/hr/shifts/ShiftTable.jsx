import React from 'react';
import { Clock, RefreshCw, Plus, Edit2, Trash2, Info } from 'lucide-react';

export default function ShiftTable({
    shifts,
    onRotate,
    rotateSubmitting,
    onAddShift,
    onEditShift,
    onDeleteShift,
}) {
    return (
        <div className="space-y-4">
            {/* Header Toolbar */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-wrap gap-3 items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                        <Clock size={20} className="text-pink-500" /> Shift Settings
                    </h2>
                    <p className="text-sm text-slate-500 mt-0.5">
                        Configure master shift timings, normal hour caps, and midnight-crossing rules.
                    </p>
                </div>
                <div className="flex gap-3 items-center flex-wrap">
                    <button
                        type="button"
                        onClick={onRotate}
                        disabled={rotateSubmitting}
                        className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2 transition-all disabled:opacity-50"
                        title="Swap active assignments between 1st Shift and Evening Shift"
                    >
                        <RefreshCw size={16} className={rotateSubmitting ? 'animate-spin' : ''} />
                        Rotate Weekly (1st ↔ Evening)
                    </button>
                    <button
                        type="button"
                        onClick={onAddShift}
                        className="bg-pink-600 hover:bg-pink-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2 transition-all"
                    >
                        <Plus size={16} /> Add Shift
                    </button>
                </div>
            </div>

            {/* Shift Table */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Shift Name
                            </th>
                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Start Time
                            </th>
                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase tracking-wider">
                                End Time
                            </th>
                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Crosses Midnight
                            </th>
                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Normal Hours (OT Floor)
                            </th>
                            <th className="px-5 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {shifts.length === 0 ? (
                            <tr>
                                <td colSpan="6" className="text-center py-12 text-slate-400 text-sm">
                                    No shifts defined yet. Click &quot;Add Shift&quot; to create your first shift schedule.
                                </td>
                            </tr>
                        ) : shifts.map(s => (
                            <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                                <td className="px-5 py-4 font-semibold text-slate-900">{s.name}</td>
                                <td className="px-5 py-4 text-center font-mono text-slate-700">
                                    {s.start_time ? s.start_time.slice(0, 5) : '—'}
                                </td>
                                <td className="px-5 py-4 text-center font-mono text-slate-700">
                                    {s.end_time ? s.end_time.slice(0, 5) : '—'}
                                </td>
                                <td className="px-5 py-4 text-center">
                                    {s.crosses_midnight ? (
                                        <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-xs font-bold">
                                            Yes
                                        </span>
                                    ) : (
                                        <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded text-xs font-bold">
                                            No
                                        </span>
                                    )}
                                </td>
                                <td className="px-5 py-4 text-center font-bold text-slate-800">
                                    {s.normal_hours ?? 8.0} h
                                </td>
                                <td className="px-5 py-4 text-right">
                                    <div className="flex justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={() => onEditShift(s)}
                                            className="p-1.5 text-slate-400 hover:text-pink-600 hover:bg-pink-50 rounded-lg transition-colors"
                                            title="Edit shift details"
                                        >
                                            <Edit2 size={15} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onDeleteShift(s.id)}
                                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            title="Delete shift"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Explanation Note */}
            <div className="bg-pink-50 border border-pink-100 rounded-xl p-4 text-sm text-slate-600 flex items-start gap-3">
                <Info size={18} className="text-pink-500 mt-0.5 shrink-0" />
                <div>
                    <strong className="text-slate-800">Operational Rule:</strong> Normal Hours threshold defines regular pay duration. Any authorized biometric punch interval worked beyond this limit spills into Overtime (OT). Assigned shifts serve as the default baseline unless overridden on specific days below.
                </div>
            </div>
        </div>
    );
}
