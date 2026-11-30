import React from 'react';
import { Settings, Plus, Trash2, Save } from 'lucide-react';
import { SectionHeader } from './qualityUtils';

export default function QualitySetupTab({
    parts,
    setupPart, setSetupPart,
    setupSteps,
    newStepName, setNewStepName,
    editingStepIdx, setEditingStepIdx,
    newReason, setNewReason,
    setupSaving,
    handleSetupPartChange,
    addStep,
    removeStep,
    moveStep,
    addReason,
    removeReason,
    handleSaveSetup
}) {
    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-xl font-extrabold text-slate-800">Quality Setup</h2>
                <p className="text-sm text-slate-500">Configure quality check operations and defect reasons for each part.</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <SectionHeader icon={Settings} title="Setup Quality Route" />
                <div className="p-6">
                    <div className="max-w-md mb-8">
                        <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5">Select Part to Configure</label>
                        <select value={setupPart} onChange={e => handleSetupPartChange(e.target.value)}
                            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-rose-500 outline-none font-medium">
                            <option value="">— Select Part —</option>
                            {parts.map(p => <option key={p.id} value={p.part_no}>{p.part_no}</option>)}
                        </select>
                    </div>

                    {setupPart && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-6">
                            <h3 className="font-extrabold text-slate-800 mb-4">Quality Operations Route</h3>
                            {setupSteps.length === 0 ? (
                                <p className="text-sm text-slate-500 italic mb-4">No quality operations defined for this part.</p>
                            ) : (
                                <div className="space-y-4 mb-6">
                                    {setupSteps.map((step, idx) => (
                                        <div key={idx} className={`bg-white border rounded-lg p-4 shadow-sm transition-all ${editingStepIdx === idx ? 'border-rose-400 ring-1 ring-rose-400' : 'border-slate-200'}`}>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-800 text-white text-xs font-bold">{idx + 1}</span>
                                                    <span className="font-bold text-slate-800">{step.stepName}</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <button onClick={() => moveStep(idx, -1)} disabled={idx === 0} className="text-slate-400 hover:text-slate-800 disabled:opacity-30">↑</button>
                                                    <button onClick={() => moveStep(idx, 1)} disabled={idx === setupSteps.length - 1} className="text-slate-400 hover:text-slate-800 disabled:opacity-30">↓</button>
                                                    <div className="w-px h-4 bg-slate-300 mx-1"></div>
                                                    <button onClick={() => setEditingStepIdx(editingStepIdx === idx ? null : idx)} className="text-blue-600 text-xs font-bold hover:underline">Config Defect Reasons</button>
                                                    <div className="w-px h-4 bg-slate-300 mx-1"></div>
                                                    <button onClick={() => removeStep(idx)} className="text-red-500 hover:text-red-700"><Trash2 size={16} /></button>
                                                </div>
                                            </div>

                                            {editingStepIdx === idx && (
                                                <div className="mt-4 pt-4 border-t border-slate-100 bg-slate-50 -mx-4 -mb-4 p-4 rounded-b-lg">
                                                    <p className="text-xs font-bold text-slate-600 uppercase tracking-widest mb-3">Defect & Rework Reasons</p>
                                                    <div className="flex flex-wrap gap-2 mb-4">
                                                        {(step.reasons || []).map((r, rIdx) => (
                                                            <span key={rIdx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border bg-slate-100 text-slate-700 border-slate-200">
                                                                {r.name}
                                                                <button onClick={() => removeReason(idx, rIdx)} className="hover:text-black ml-1"><XCircle size={12} /></button>
                                                            </span>
                                                        ))}
                                                        {(!step.reasons || step.reasons.length === 0) && <span className="text-xs text-slate-400 italic">No reasons added yet.</span>}
                                                    </div>
                                                    <div className="flex items-center gap-2 max-w-lg">
                                                        <input type="text" placeholder="Reason name..." value={newReason} onChange={e => setNewReason(e.target.value)} className="flex-1 border border-slate-300 rounded px-3 py-1.5 text-sm" />
                                                        <button onClick={() => addReason(idx)} className="bg-slate-800 text-white px-3 py-1.5 rounded text-sm font-bold whitespace-nowrap hover:bg-slate-700">Add</button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="flex items-center gap-3 pt-4 border-t border-slate-200 max-w-md">
                                <input type="text" placeholder="e.g. Visual Inspection, Leak Test..." value={newStepName} onChange={e => setNewStepName(e.target.value)}
                                    className="flex-1 border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-rose-500 outline-none" />
                                <button onClick={addStep} className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 py-2 rounded-md font-bold text-sm flex items-center gap-1 transition-colors">
                                    <Plus size={16} /> Add Step
                                </button>
                            </div>
                        </div>
                    )}

                    {setupPart && (
                        <div className="mt-6 flex justify-end">
                            <button onClick={handleSaveSetup} disabled={setupSaving} className="bg-rose-600 hover:bg-rose-700 text-white px-6 py-2.5 rounded-lg font-bold flex items-center gap-2 shadow-md disabled:opacity-50 transition-colors">
                                <Save size={18} /> {setupSaving ? 'Saving...' : 'Save Configuration'}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

// Ensure XCircle is imported, it was missing from the lucide-react imports above
import { XCircle } from 'lucide-react';
