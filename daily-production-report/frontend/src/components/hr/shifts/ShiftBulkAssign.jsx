import React, { useState, useEffect, useMemo } from 'react';
import { Save, Search, Users, CheckSquare, Square, Filter } from 'lucide-react';
import { supabase } from '../../../supabaseClient';

export default function ShiftBulkAssign({
    shifts,
    employees,
    onRefreshEmployees,
}) {
    const [selectedShiftId, setSelectedShiftId] = useState('');
    const [checkedEmployees, setCheckedEmployees] = useState(new Set());
    const [assignSubmitting, setAssignSubmitting] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeOnly, setActiveOnly] = useState(true);

    // Sync checkedEmployees when selectedShiftId changes
    useEffect(() => {
        if (selectedShiftId) {
            const inShiftIds = employees
                .filter(e => e.shift_id === selectedShiftId)
                .map(e => e.id);
            setCheckedEmployees(new Set(inShiftIds));
        } else {
            setCheckedEmployees(new Set());
        }
    }, [selectedShiftId, employees]);

    const handleToggleEmployee = (empId) => {
        setCheckedEmployees(prev => {
            const next = new Set(prev);
            if (next.has(empId)) next.delete(empId);
            else next.add(empId);
            return next;
        });
    };

    // Filter employees based on activeOnly and searchQuery
    const visibleEmployees = useMemo(() => {
        return employees.filter(e => {
            if (activeOnly && e.status !== 'Active') return false;
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase().trim();
            const fullName = `${e.first_name || ''} ${e.last_name || ''}`.toLowerCase();
            const bio = String(e.biometric_id || '').toLowerCase();
            const dept = String(e.department || '').toLowerCase();
            const role = String(e.role || e.designation || '').toLowerCase();
            return fullName.includes(q) || bio.includes(q) || dept.includes(q) || role.includes(q);
        });
    }, [employees, activeOnly, searchQuery]);

    const handleToggleAllVisible = () => {
        const visibleIds = visibleEmployees.map(e => e.id);
        const allChecked = visibleIds.length > 0 && visibleIds.every(id => checkedEmployees.has(id));

        setCheckedEmployees(prev => {
            const next = new Set(prev);
            if (allChecked) {
                visibleIds.forEach(id => next.delete(id));
            } else {
                visibleIds.forEach(id => next.add(id));
            }
            return next;
        });
    };

    const handleSaveBulkAssignments = async () => {
        if (!selectedShiftId) return;
        setAssignSubmitting(true);
        try {
            const currentEmpsInShift = employees
                .filter(e => e.shift_id === selectedShiftId)
                .map(e => e.id);

            // Determine removals and additions
            const toRemove = currentEmpsInShift.filter(id => !checkedEmployees.has(id));
            const toAdd = Array.from(checkedEmployees).filter(id => !currentEmpsInShift.includes(id));

            if (toRemove.length > 0) {
                const { error: removeErr } = await supabase
                    .from('employees')
                    .update({ shift_id: null })
                    .in('id', toRemove);
                if (removeErr) throw removeErr;
            }

            if (toAdd.length > 0) {
                const { error: addErr } = await supabase
                    .from('employees')
                    .update({ shift_id: selectedShiftId })
                    .in('id', toAdd);
                if (addErr) throw addErr;
            }

            await onRefreshEmployees();
            alert(`Shift assignments successfully saved!\n• Removed: ${toRemove.length}\n• Added: ${toAdd.length}`);
        } catch (err) {
            console.error('Error updating shift assignments:', err);
            alert('Error updating assignments: ' + (err.message || 'Unknown database error'));
        } finally {
            setAssignSubmitting(false);
        }
    };

    // Grouping
    const empsInThisShift = visibleEmployees.filter(e => e.shift_id === selectedShiftId);
    const empsNoShift = visibleEmployees.filter(e => !e.shift_id);
    const empsOtherShift = visibleEmployees.filter(e => e.shift_id && e.shift_id !== selectedShiftId);

    const renderGroup = (list, groupType, label) => {
        if (list.length === 0) return null;

        const headerColorClass =
            groupType === 'pink' ? 'text-pink-600' :
            groupType === 'amber' ? 'text-amber-600' : 'text-slate-600';

        const dotColorClass =
            groupType === 'pink' ? 'bg-pink-500' :
            groupType === 'amber' ? 'bg-amber-500' : 'bg-slate-400';

        return (
            <div>
                <div className={`text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2 ${headerColorClass}`}>
                    <span className={`w-2 h-2 rounded-full inline-block ${dotColorClass}`}></span>
                    {label} ({list.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {list.map(emp => {
                        const isChecked = checkedEmployees.has(emp.id);
                        const otherShift = groupType === 'amber' ? shifts.find(s => s.id === emp.shift_id) : null;

                        let cardStyle = 'bg-white border-slate-200 hover:border-pink-200 opacity-80';
                        if (isChecked) {
                            cardStyle = groupType === 'amber'
                                ? 'bg-amber-50 border-amber-300'
                                : 'bg-pink-50 border-pink-300';
                        }

                        return (
                            <label
                                key={emp.id}
                                className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${cardStyle}`}
                            >
                                <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => handleToggleEmployee(emp.id)}
                                    className="rounded border-slate-300 text-pink-600 focus:ring-pink-500 w-4 h-4 cursor-pointer"
                                />
                                <div className="flex-1 min-w-0">
                                    <div className="font-bold text-sm text-slate-800 truncate">
                                        {emp.first_name} {emp.last_name}
                                    </div>
                                    <div className="text-xs text-slate-500 flex items-center gap-1">
                                        <span className="font-mono">ID: {emp.biometric_id || '—'}</span>
                                        <span>·</span>
                                        <span className={`truncate ${otherShift ? 'text-amber-600 font-semibold' : ''}`}>
                                            {otherShift?.name || emp.department || emp.role || 'Unassigned'}
                                        </span>
                                    </div>
                                </div>
                            </label>
                        );
                    })}
                </div>
            </div>
        );
    };

    const isAllVisibleChecked = visibleEmployees.length > 0 && visibleEmployees.every(e => checkedEmployees.has(e.id));

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
            {/* Header & Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <Users size={18} className="text-pink-600" /> Assign Employees to Shifts
                    </h3>
                    <p className="text-sm text-slate-500">
                        Select a target shift to bulk-assign or reassign employees.
                    </p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    <select
                        value={selectedShiftId}
                        onChange={e => setSelectedShiftId(e.target.value)}
                        className="border border-slate-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none min-w-[220px] font-medium text-slate-700 bg-white"
                    >
                        <option value="">-- Choose Target Shift --</option>
                        {shifts.map(s => (
                            <option key={s.id} value={s.id}>{s.name} ({s.start_time?.slice(0, 5)} - {s.end_time?.slice(0, 5)})</option>
                        ))}
                    </select>
                </div>
            </div>

            {selectedShiftId ? (
                <div className="border border-slate-200 rounded-xl bg-slate-50 overflow-hidden flex flex-col" style={{ minHeight: '440px' }}>
                    {/* Filter and Select Bar */}
                    <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0">
                        <div className="flex items-center gap-3 flex-wrap">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Filter by name, ID, dept..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-pink-500 outline-none w-56"
                                />
                            </div>
                            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={activeOnly}
                                    onChange={e => setActiveOnly(e.target.checked)}
                                    className="rounded border-slate-300 text-pink-600 focus:ring-pink-500 w-3.5 h-3.5"
                                />
                                Active Only
                            </label>
                            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                                {checkedEmployees.size} selected
                            </span>
                            <span className="text-xs text-pink-700 bg-pink-50 border border-pink-200 px-2.5 py-1 rounded-md font-bold">
                                {empsInThisShift.length} currently in shift
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={handleToggleAllVisible}
                            className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-pink-600 transition-colors"
                        >
                            {isAllVisibleChecked ? <CheckSquare size={16} className="text-pink-600" /> : <Square size={16} />}
                            Select All Visible ({visibleEmployees.length})
                        </button>
                    </div>

                    {/* Employee Groups */}
                    <div className="overflow-y-auto p-4 flex-1 space-y-5 max-h-[500px]">
                        {visibleEmployees.length === 0 ? (
                            <div className="text-center py-16 text-slate-400 text-sm">
                                No employees match the current filter or search criteria.
                            </div>
                        ) : (
                            <>
                                {renderGroup(empsInThisShift, 'pink', 'In This Shift')}
                                {renderGroup(empsNoShift, 'slate', 'No Shift Assigned')}
                                {renderGroup(empsOtherShift, 'amber', 'In Other Shifts — check to transfer here')}
                            </>
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="p-4 border-t border-slate-200 bg-white shrink-0 flex justify-between items-center">
                        <div className="text-xs text-slate-500">
                            Checking an employee assigns them to this shift. Unchecking removes them from this shift.
                        </div>
                        <button
                            type="button"
                            onClick={handleSaveBulkAssignments}
                            disabled={assignSubmitting}
                            className="bg-pink-600 hover:bg-pink-700 text-white px-6 py-2 rounded-lg font-bold shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50"
                        >
                            <Save size={16} />
                            {assignSubmitting ? 'Saving Changes...' : 'Save Assignments'}
                        </button>
                    </div>
                </div>
            ) : (
                <div className="p-8 border border-dashed border-slate-300 rounded-xl text-center text-slate-400 text-sm">
                    Select a shift from the dropdown above to view current assignments and batch assign employees.
                </div>
            )}
        </div>
    );
}
