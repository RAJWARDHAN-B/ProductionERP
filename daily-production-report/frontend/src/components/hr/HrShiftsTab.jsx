import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';
import { EMPTY_SHIFT } from './hrUtils';
import ShiftTable from './shifts/ShiftTable';
import ShiftModal from './shifts/ShiftModal';
import ShiftBulkAssign from './shifts/ShiftBulkAssign';
import ShiftOverrideCalendar from './shifts/ShiftOverrideCalendar';

// Re-export calculation engine functions for backwards compatibility & utility
export { computeDayJS, recomputeAndUpdateAttendance, batchRecomputeAttendance } from './shifts/shiftAttendanceEngine';

export default function HrShiftsTab({
    shifts,
    employees,
    onRefreshShifts,
    onRefreshEmployees,
}) {
    // ── Shift modal state ──────────────────────────────────────────
    const [showShiftModal, setShowShiftModal] = useState(false);
    const [editShift, setEditShift] = useState(null);
    const [shiftForm, setShiftForm] = useState(EMPTY_SHIFT);
    const [shiftSubmitting, setShiftSubmitting] = useState(false);
    const [rotateSubmitting, setRotateSubmitting] = useState(false);

    // ── Shift CRUD ─────────────────────────────────────────────────
    const openAddShift = () => {
        setShiftForm(EMPTY_SHIFT);
        setEditShift(null);
        setShowShiftModal(true);
    };

    const openEditShift = (s) => {
        setShiftForm({
            name: s.name,
            start_time: s.start_time,
            end_time: s.end_time,
            crosses_midnight: !!s.crosses_midnight,
            normal_hours: s.normal_hours ?? 8.0,
        });
        setEditShift(s);
        setShowShiftModal(true);
    };

    const handleSaveShift = async (e) => {
        e.preventDefault();
        setShiftSubmitting(true);
        try {
            const payload = {
                name: shiftForm.name?.trim(),
                start_time: shiftForm.start_time,
                end_time: shiftForm.end_time,
                crosses_midnight: !!shiftForm.crosses_midnight,
                normal_hours: parseFloat(shiftForm.normal_hours) || 8.0,
            };

            const { error } = editShift
                ? await supabase.from('shifts').update(payload).eq('id', editShift.id)
                : await supabase.from('shifts').insert([payload]);

            if (error) throw error;

            setShowShiftModal(false);
            await onRefreshShifts();
            if (onRefreshEmployees) await onRefreshEmployees();
        } catch (err) {
            console.error('Error saving shift:', err);
            alert('Error: ' + (err.message || 'Failed to save shift'));
        } finally {
            setShiftSubmitting(false);
        }
    };

    const handleDeleteShift = async (id) => {
        if (!window.confirm('Delete this shift? Employees currently assigned to it will be unlinked.')) return;
        try {
            const { error } = await supabase.from('shifts').delete().eq('id', id);
            if (error) throw error;
            await onRefreshShifts();
            if (onRefreshEmployees) await onRefreshEmployees();
        } catch (err) {
            console.error('Error deleting shift:', err);
            alert('Failed to delete shift: ' + (err.message || 'Database error'));
        }
    };

    // ── Weekly Rotation (1st Shift ↔ Evening Shift) ────────────────
    const handleRotateShifts = async () => {
        if (!window.confirm('This will swap ALL employees currently in "1st Shift" and "Evening Shift". Do you want to proceed?')) {
            return;
        }
        setRotateSubmitting(true);
        try {
            // Case-insensitive, trimmed matching to avoid silent crashes
            const shift1 = shifts.find(s => s.name?.trim().toLowerCase() === '1st shift');
            const shift2 = shifts.find(s => s.name?.trim().toLowerCase() === 'evening shift');

            if (!shift1 || !shift2) {
                throw new Error('Could not find both "1st Shift" and "Evening Shift" in the database.');
            }

            const empsInShift1 = employees.filter(e => e.shift_id === shift1.id).map(e => e.id);
            const empsInShift2 = employees.filter(e => e.shift_id === shift2.id).map(e => e.id);

            // Move employees in shift1 to shift2
            if (empsInShift1.length > 0) {
                const { error: err1 } = await supabase
                    .from('employees')
                    .update({ shift_id: shift2.id })
                    .in('id', empsInShift1);
                if (err1) throw err1;
            }

            // Move employees in shift2 to shift1
            if (empsInShift2.length > 0) {
                const { error: err2 } = await supabase
                    .from('employees')
                    .update({ shift_id: shift1.id })
                    .in('id', empsInShift2);
                if (err2) throw err2;
            }

            if (onRefreshEmployees) await onRefreshEmployees();
            alert(`Rotation successful!\n• Moved ${empsInShift1.length} employees to Evening Shift.\n• Moved ${empsInShift2.length} employees to 1st Shift.`);
        } catch (err) {
            console.error('Error rotating shifts:', err);
            alert('Error rotating shifts: ' + (err.message || 'Operation failed'));
        } finally {
            setRotateSubmitting(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Shift List & Management */}
            <ShiftTable
                shifts={shifts}
                onRotate={handleRotateShifts}
                rotateSubmitting={rotateSubmitting}
                onAddShift={openAddShift}
                onEditShift={openEditShift}
                onDeleteShift={handleDeleteShift}
            />

            {/* Bulk Shift Assignments */}
            <ShiftBulkAssign
                shifts={shifts}
                employees={employees}
                onRefreshEmployees={onRefreshEmployees}
            />

            {/* Per-Day & Bulk Overrides Calendar */}
            <ShiftOverrideCalendar
                shifts={shifts}
                employees={employees}
            />

            {/* Add / Edit Shift Modal */}
            <ShiftModal
                isOpen={showShiftModal}
                editShift={editShift}
                shiftForm={shiftForm}
                setShiftForm={setShiftForm}
                onClose={() => setShowShiftModal(false)}
                onSubmit={handleSaveShift}
                submitting={shiftSubmitting}
            />
        </div>
    );
}
