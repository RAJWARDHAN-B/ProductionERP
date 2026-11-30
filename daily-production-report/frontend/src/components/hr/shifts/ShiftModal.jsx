import React from 'react';
import { Clock, X, Save } from 'lucide-react';
import { Field, inp } from '../hrUtils';

export default function ShiftModal({
    isOpen,
    editShift,
    shiftForm,
    setShiftForm,
    onClose,
    onSubmit,
    submitting,
}) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                <div className="bg-slate-900 px-6 py-4 flex justify-between items-center">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <Clock size={18} className="text-pink-400" />
                        {editShift ? 'Edit Shift' : 'Add New Shift'}
                    </h3>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg"
                    >
                        <X size={20} />
                    </button>
                </div>
                <form onSubmit={onSubmit} className="p-6 space-y-4">
                    <Field label="Shift Name" required>
                        <input
                            required
                            type="text"
                            value={shiftForm.name || ''}
                            onChange={e => setShiftForm({ ...shiftForm, name: e.target.value })}
                            className={inp}
                            placeholder="e.g. 1st Shift"
                        />
                    </Field>
                    <div className="grid grid-cols-2 gap-4">
                        <Field label="Start Time" required>
                            <input
                                required
                                type="time"
                                value={shiftForm.start_time ? shiftForm.start_time.slice(0, 5) : '07:00'}
                                onChange={e => setShiftForm({ ...shiftForm, start_time: e.target.value })}
                                className={inp}
                            />
                        </Field>
                        <Field label="End Time" required>
                            <input
                                required
                                type="time"
                                value={shiftForm.end_time ? shiftForm.end_time.slice(0, 5) : '19:00'}
                                onChange={e => setShiftForm({ ...shiftForm, end_time: e.target.value })}
                                className={inp}
                            />
                        </Field>
                    </div>
                    <Field label="Normal Hours (OT Threshold)">
                        <input
                            type="number"
                            step="0.5"
                            min="1"
                            max="12"
                            value={shiftForm.normal_hours ?? 8.0}
                            onChange={e => setShiftForm({ ...shiftForm, normal_hours: parseFloat(e.target.value) || 8.0 })}
                            className={inp}
                        />
                    </Field>
                    <label className="flex items-center gap-3 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={!!shiftForm.crosses_midnight}
                            onChange={e => setShiftForm({ ...shiftForm, crosses_midnight: e.target.checked })}
                            className="w-4 h-4 accent-pink-600 rounded cursor-pointer"
                        />
                        <span className="text-sm font-medium text-slate-700">
                            This shift crosses midnight <span className="text-slate-400">(e.g. 7 PM – 7 AM)</span>
                        </span>
                    </label>
                    <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 font-bold text-slate-600 hover:text-slate-900 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="bg-pink-600 hover:bg-pink-700 text-white px-6 py-2 rounded-lg font-bold shadow-sm disabled:opacity-50 flex items-center gap-2 transition-colors"
                        >
                            <Save size={15} />
                            {submitting ? 'Saving…' : (editShift ? 'Update Shift' : 'Add Shift')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
