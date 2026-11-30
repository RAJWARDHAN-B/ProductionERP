/**
 * eSSL eTimeTrackLite 12.0 → Supabase Bridge
 * -------------------------------------------
 * Runs on the Windows 11 host machine (same LAN as eSSL device).
 * Reads att_log from eSSL MySQL, writes to Supabase.
 *
 * eTimeTrackLite 12 MySQL schema:
 *   Table : att_log
 *   Cols  : USERID (varchar), CHECKTIME (datetime), CHECKTYPE ('I'=In / 'O'=Out)
 *
 * Attendance logic:
 *   - Collect all punches per employee per calendar day
 *   - first_in  = earliest punch
 *   - last_out  = latest punch  (if > 1 punch; else single-punch = Absent)
 *   - IF >=4 punches: lunch = punch[1] -> punch[2]  (2nd and 3rd punch = lunch out/in)
 *   - gross_hours  = last_out - first_in  (in hours)
 *   - work_hours   = gross_hours - lunch_hours
 *   - normal_hours = min(work_hours, 8.5)
 *   - ot_hours     = max(0, work_hours - 8.5)
 *   - status: work_hours >= 8.5 -> Present | >= 4 -> Half Day | else -> Absent
 */

require('dotenv').config();
const cron    = require('node-cron');
const mysql   = require('mysql2/promise');
const fs      = require('fs');
const path    = require('path');
const { createClient } = require('@supabase/supabase-js');

// ─── Supabase ─────────────────────────────────────────────────
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
);

// ─── Persistent last-sync timestamp ──────────────────────────
const SYNC_FILE = path.join(__dirname, '.lastSync');

function getLastSync() {
    try {
        if (fs.existsSync(SYNC_FILE)) {
            const ts = fs.readFileSync(SYNC_FILE, 'utf8').trim();
            const d  = new Date(ts);
            if (!isNaN(d.getTime())) return d;
        }
    } catch (_) {}
    // First run: go back 24 hours to capture today
    const d = new Date();
    d.setHours(d.getHours() - 24);
    return d;
}

function saveLastSync(date) {
    fs.writeFileSync(SYNC_FILE, date.toISOString(), 'utf8');
}

// ─── Helpers ──────────────────────────────────────────────────
function hoursBetween(a, b) {
    return (new Date(b) - new Date(a)) / 3_600_000;
}
function roundH(h) { return parseFloat(h.toFixed(2)); }

/**
 * Given sorted punch ISO strings for one employee-day, return summary.
 */
function computeDay(sortedPunches) {
    const n = sortedPunches.length;
    if (n === 0) return null;

    const firstIn = sortedPunches[0];
    const lastOut = n === 1 ? null : sortedPunches[n - 1];

    const grossHours = lastOut ? hoursBetween(firstIn, lastOut) : 0;

    // Lunch: only if 4+ punches (punch[1] = lunch-out, punch[2] = lunch-in)
    let lunchHours = 0;
    if (n >= 4) {
        const raw = hoursBetween(sortedPunches[1], sortedPunches[2]);
        if (raw >= 0.25 && raw <= 3.0) lunchHours = raw; // sanity: 15min–3h
    }

    const workHours   = Math.max(0, grossHours - lunchHours);
    const normalHours = Math.min(workHours, 8.5);
    const otHours     = Math.max(0, workHours - 8.5);

    let status;
    if (!lastOut)            status = 'Absent';   // single punch
    else if (workHours >= 8.5) status = 'Present';
    else if (workHours >= 4)   status = 'Half Day';
    else                       status = 'Absent';

    return {
        firstIn,
        lastOut,
        allPunches  : JSON.stringify(sortedPunches),
        totalHours  : roundH(grossHours),
        lunchHours  : roundH(lunchHours),
        normalHours : roundH(normalHours),
        otHours     : roundH(otHours),
        status,
    };
}

// ─── Main sync ────────────────────────────────────────────────
async function syncPunches() {
    const since = getLastSync();
    const now   = new Date();
    console.log(`[${now.toISOString()}] Syncing since ${since.toISOString()} ...`);

    let conn;
    try {
        conn = await mysql.createConnection({
            host           : process.env.ESSL_DB_HOST,
            port           : Number(process.env.ESSL_DB_PORT) || 3306,
            database       : process.env.ESSL_DB_NAME,
            user           : process.env.ESSL_DB_USER,
            password       : process.env.ESSL_DB_PASS,
            connectTimeout : 10_000,
        });

        // eTimeTrackLite 12: att_log (USERID, CHECKTIME, CHECKTYPE)
        const [rows] = await conn.execute(
            `SELECT USERID, CHECKTIME, CHECKTYPE
             FROM   att_log
             WHERE  CHECKTIME > ?
             ORDER  BY CHECKTIME ASC`,
            [since]
        );

        if (!rows.length) {
            console.log('No new punches.');
            saveLastSync(now);
            return;
        }
        console.log(`Fetched ${rows.length} raw punch(es).`);

        // ── Upsert raw logs ────────────────────────────────────
        const logRecords = rows.map(r => ({
            biometric_id : String(r.USERID).trim(),
            punch_time   : new Date(r.CHECKTIME).toISOString(),
            punch_type   : String(r.CHECKTYPE).toUpperCase() === 'O' ? 'OUT' : 'IN',
        }));

        const { error: logErr } = await supabase
            .from('attendance_logs')
            .upsert(logRecords, { onConflict: 'biometric_id,punch_time' });

        if (logErr) throw new Error(`attendance_logs upsert: ${logErr.message}`);
        console.log(`Upserted ${logRecords.length} log record(s).`);

        // ── Re-compute daily summary for each affected (employee, date) ──
        const affectedKeys = new Set(
            logRecords.map(r => `${r.biometric_id}__${r.punch_time.split('T')[0]}`)
        );

        for (const key of affectedKeys) {
            const [bioId, dateStr] = key.split('__');
            const dayStart = `${dateStr}T00:00:00.000Z`;
            const dayEnd   = `${dateStr}T23:59:59.999Z`;

            // Fetch ALL punches for this employee-day (including earlier sync runs)
            const { data: allLogsForDay, error: fetchErr } = await supabase
                .from('attendance_logs')
                .select('punch_time')
                .eq('biometric_id', bioId)
                .gte('punch_time', dayStart)
                .lte('punch_time', dayEnd)
                .order('punch_time', { ascending: true });

            if (fetchErr) {
                console.error(`Fetch error for ${key}:`, fetchErr.message);
                continue;
            }

            const sorted  = (allLogsForDay || []).map(l => l.punch_time).sort();
            const summary = computeDay(sorted);
            if (!summary) continue;

            // Look up employee UUID
            const { data: empRow } = await supabase
                .from('employees')
                .select('id')
                .eq('biometric_id', bioId)
                .maybeSingle();

            const { error: dailyErr } = await supabase
                .from('attendance_daily')
                .upsert({
                    biometric_id    : bioId,
                    employee_id     : empRow?.id ?? null,
                    attendance_date : dateStr,
                    first_in        : summary.firstIn,
                    last_out        : summary.lastOut,
                    all_punches     : summary.allPunches,
                    total_hours     : summary.totalHours,
                    lunch_hours     : summary.lunchHours,
                    normal_hours    : summary.normalHours,
                    ot_hours        : summary.otHours,
                    status          : summary.status,
                }, { onConflict: 'biometric_id,attendance_date' });

            if (dailyErr) {
                console.error(`attendance_daily error for ${key}:`, dailyErr.message);
            } else {
                console.log(`  OK ${key} -> ${summary.status}  work=${summary.normalHours}h  OT=${summary.otHours}h`);
            }
        }

        saveLastSync(now);
        console.log('Sync complete.\n');

    } catch (err) {
        console.error('SYNC ERROR:', err.message);
    } finally {
        if (conn) { try { await conn.end(); } catch (_) {} }
    }
}

// ─── Cron schedule ────────────────────────────────────────────
const mins = Number(process.env.POLL_INTERVAL_MINUTES) || 5;
cron.schedule(`*/${mins} * * * *`, syncPunches);

syncPunches().then(() => {
    console.log(`Bridge running. Polling every ${mins} min.`);
});
