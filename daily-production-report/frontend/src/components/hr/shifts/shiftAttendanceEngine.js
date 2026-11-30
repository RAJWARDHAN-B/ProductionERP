import { supabase } from '../../../supabaseClient';

const OT_SHIFTS = ['1st shift', 'evening shift'];

/**
 * Computes attendance metrics for a list of raw punch timestamps for a given shift.
 * Adheres to standard business rules:
 * - normalHours capped by shift.normal_hours (or 8.5h for General Shift, default 8.0h)
 * - late / early infraction tracking
 * - OT only enabled for eligible shifts ('1st shift', 'evening shift')
 */
export function computeDayJS(punches, shift) {
    const n = punches.length;
    if (n === 0) return null;

    const firstIn = punches[0];
    const lastOut = n > 1 ? punches[n - 1] : null;
    const parseTS = ts => new Date(ts);

    // Convert UTC Date to IST minutes-since-midnight (IST = UTC + 5:30 = +330 mins)
    const toISTMins = dt => {
        const total = dt.getUTCHours() * 60 + dt.getUTCMinutes() + 330;
        return ((total % 1440) + 1440) % 1440;
    };
    const timeToMins = t => {
        if (!t) return 0;
        const [h, m] = t.split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
    };

    const grossHours = lastOut ? (parseTS(lastOut) - parseTS(firstIn)) / 3600000 : 0;

    let lunchHours = 0;
    if (n >= 4) {
        const raw = (parseTS(punches[2]) - parseTS(punches[1])) / 3600000;
        if (raw >= 0.25 && raw <= 3.0) lunchHours = raw;
    }
    const workHours = Math.max(0, grossHours - lunchHours);

    let status = 'Absent';
    let normalHours = 0;
    let otHours = 0;
    let lateMins = 0;
    let earlyMins = 0;

    if (!lastOut) {
        status = 'Absent';
        normalHours = 0;
        otHours = 0;
    } else if (shift?.start_time && shift?.end_time) {
        const firstInMins = toISTMins(parseTS(firstIn));
        const lastOutMins = toISTMins(parseTS(lastOut));
        const shiftStartM = timeToMins(shift.start_time);
        const shiftEndM = timeToMins(shift.end_time);
        const shiftNameLower = shift.name?.trim().toLowerCase() || '';
        const is85Shift = ['general', 'post general shift', 'post general'].includes(shiftNameLower);
        const shiftDuration = Number(shift.normal_hours) || (is85Shift ? 8.5 : 8.0);
        const NORMAL_END_M = shiftStartM + Math.round(shiftDuration * 60);

        if (firstInMins > shiftStartM) lateMins = firstInMins - shiftStartM;
        if (lastOutMins < shiftEndM) earlyMins = shiftEndM - lastOutMins;

        if (!shift.crosses_midnight) {
            const effectiveIn = Math.max(firstInMins, shiftStartM);
            const normalEndClamped = Math.min(lastOutMins, NORMAL_END_M);
            normalHours = Math.max(0, Math.max(0, (normalEndClamped - effectiveIn) / 60) - lunchHours);
            normalHours = Math.min(normalHours, shiftDuration);
            otHours = lastOutMins > NORMAL_END_M ? (lastOutMins - NORMAL_END_M) / 60 : 0;
        } else {
            normalHours = Math.min(workHours, shiftDuration);
            otHours = Math.max(0, workHours - shiftDuration);
        }

        const combined = lateMins + earlyMins;
        if (combined > 50) normalHours = Math.min(normalHours, 4);
        else if (combined >= 30) normalHours = Math.max(0, normalHours - 2);

        if (normalHours < 4) status = 'Absent';
        else if (normalHours <= 6) status = 'Half Day';
        else if (firstInMins <= shiftStartM) status = 'Present';
        else status = 'Late';

        if (!OT_SHIFTS.includes(shiftNameLower)) otHours = 0;
    } else {
        normalHours = Math.min(workHours, 8);
        otHours = 0;
        if (workHours >= 7) status = 'Present';
        else if (workHours >= 4) status = 'Half Day';
        else status = 'Absent';
    }

    return {
        first_in: firstIn,
        last_out: lastOut,
        all_punches: JSON.stringify(punches),
        total_hours: +grossHours.toFixed(2),
        lunch_hours: +lunchHours.toFixed(2),
        normal_hours: +normalHours.toFixed(2),
        ot_hours: +otHours.toFixed(2),
        status,
        late_mins: lateMins,
        early_mins: earlyMins,
    };
}

/**
 * Recomputes and updates a single attendance_daily record for a given employee and date.
 * Skips records with manual overrides (manual_reason).
 */
export async function recomputeAndUpdateAttendance(empId, biometricId, dateStr, shift) {
    if (!biometricId || !dateStr) return { success: false, reason: 'Missing biometricId or dateStr' };
    try {
        // Don't overwrite manual entries
        const { data: existing, error: existErr } = await supabase
            .from('attendance_daily')
            .select('manual_reason')
            .eq('biometric_id', biometricId)
            .eq('attendance_date', dateStr)
            .maybeSingle();

        if (existErr) throw existErr;
        if (existing?.manual_reason) return { success: true, skipped: true, reason: 'Manual entry preserved' };

        // Fetch raw punches for this day (IST midnight boundaries)
        const { data: punchData, error: punchErr } = await supabase
            .from('attendance_logs')
            .select('punch_time')
            .eq('biometric_id', biometricId)
            .gte('punch_time', `${dateStr}T00:00:00+05:30`)
            .lte('punch_time', `${dateStr}T23:59:59+05:30`)
            .order('punch_time', { ascending: true });

        if (punchErr) throw punchErr;
        if (!punchData || punchData.length === 0) return { success: true, skipped: true, reason: 'No punches' };

        const punches = punchData.map(p => p.punch_time);
        const summary = computeDayJS(punches, shift);
        if (!summary) return { success: true, skipped: true };

        const { error: upsertErr } = await supabase.from('attendance_daily').upsert({
            biometric_id: biometricId,
            employee_id: empId,
            attendance_date: dateStr,
            ...summary,
        }, { onConflict: 'biometric_id,attendance_date' });

        if (upsertErr) throw upsertErr;
        return { success: true, summary };
    } catch (err) {
        console.error('recomputeAndUpdateAttendance failed for', dateStr, err);
        return { success: false, error: err };
    }
}

/**
 * Recomputes attendance in concurrent batches to prevent UI freezing during bulk operations.
 */
export async function batchRecomputeAttendance(empId, biometricId, dateList, shift, concurrency = 4) {
    const results = [];
    for (let i = 0; i < dateList.length; i += concurrency) {
        const slice = dateList.slice(i, i + concurrency);
        const chunkResults = await Promise.all(
            slice.map(d => recomputeAndUpdateAttendance(empId, biometricId, d, shift))
        );
        results.push(...chunkResults);
    }
    return results;
}
