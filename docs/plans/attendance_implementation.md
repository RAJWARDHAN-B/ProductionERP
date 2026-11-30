# eSSL Biometric Attendance — Implementation Plan

> **Stack**: React (Vite) + Supabase + Node.js (Express) backend on local LAN server  
> **Deployment**: Frontend on Vercel · Database on Supabase · Bridge service on the same LAN as the eSSL device

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                     LAN (Local Network)                   │
│                                                           │
│  ┌─────────────┐    poll/read     ┌────────────────────┐ │
│  │  eSSL       │ ──────────────►  │  Bridge Service    │ │
│  │  Biometric  │  (MySQL / SDK /  │  (Node.js + cron)  │ │
│  │  Device     │   TCP socket)    │  runs on LAN PC    │ │
│  └─────────────┘                  └────────────┬───────┘ │
│                                                │          │
└────────────────────────────────────────────────┼──────────┘
                                                 │ HTTPS
                                                 ▼
                                       ┌─────────────────┐
                                       │   Supabase DB   │
                                       │  attendance_    │
                                       │  logs table     │
                                       └────────┬────────┘
                                                │
                                                ▼
                                    ┌───────────────────────┐
                                    │  Vercel — React App   │
                                    │  HrLayout.jsx reads   │
                                    │  via Supabase client  │
                                    └───────────────────────┘
```

**Key principle**: The eSSL device and the Vercel app can never talk directly (different networks). A small **Bridge Service** runs permanently on a PC on the LAN, reads punch logs from the device, and writes them to Supabase. The frontend reads from Supabase normally.

---

## Phase 1 — Supabase Schema

Run this SQL in the Supabase SQL Editor.

```sql
-- 1. Raw punch logs from eSSL
CREATE TABLE IF NOT EXISTS attendance_logs (
    id              BIGSERIAL PRIMARY KEY,
    biometric_id    VARCHAR NOT NULL,
    punch_time      TIMESTAMPTZ NOT NULL,
    punch_type      VARCHAR(3) CHECK (punch_type IN ('IN', 'OUT', 'OT')),
    device_id       VARCHAR,
    synced_at       TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (biometric_id, punch_time)
);

-- 2. Processed daily attendance
CREATE TABLE IF NOT EXISTS attendance_daily (
    id              BIGSERIAL PRIMARY KEY,
    biometric_id    VARCHAR NOT NULL,
    employee_id     UUID REFERENCES employees(id),
    attendance_date DATE NOT NULL,
    first_in        TIMESTAMPTZ,
    last_out        TIMESTAMPTZ,
    total_hours     NUMERIC(5,2),
    status          VARCHAR(20) DEFAULT 'Present'
                    CHECK (status IN ('Present','Absent','Half Day','Late','On Leave')),
    UNIQUE (biometric_id, attendance_date)
);

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_att_logs_bioid  ON attendance_logs (biometric_id);
CREATE INDEX IF NOT EXISTS idx_att_logs_punch  ON attendance_logs (punch_time DESC);
CREATE INDEX IF NOT EXISTS idx_att_daily_date  ON attendance_daily (attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_att_daily_bioid ON attendance_daily (biometric_id);

-- 4. RLS
ALTER TABLE attendance_logs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_daily ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_all_logs"  ON attendance_logs  FOR ALL USING (true);
CREATE POLICY "service_all_daily" ON attendance_daily FOR ALL USING (true);
CREATE POLICY "anon_read_logs"    ON attendance_logs  FOR SELECT USING (true);
CREATE POLICY "anon_read_daily"   ON attendance_daily FOR SELECT USING (true);
```

> **Important**: `biometric_id` in both tables must match `employees.biometric_id` exactly — this is the join key.

---

## Phase 2 — Bridge Service (LAN PC)

A Node.js service that polls the eSSL MySQL database every N minutes and upserts records to Supabase.

### 2.1 Setup

```bash
mkdir essl-bridge && cd essl-bridge
npm init -y
npm install @supabase/supabase-js dotenv node-cron mysql2
```

### 2.2 `.env`

```env
SUPABASE_URL=https://xecegywqyyezxwvodaee.supabase.co
SUPABASE_SERVICE_KEY=<your-service-role-key>

ESSL_DB_HOST=192.168.1.50
ESSL_DB_PORT=3306
ESSL_DB_NAME=att
ESSL_DB_USER=root
ESSL_DB_PASS=password
POLL_INTERVAL_MINUTES=5
```

### 2.3 `bridge.js`

```js
require('dotenv').config();
const cron     = require('node-cron');
const mysql    = require('mysql2/promise');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
);

let lastSyncedAt = new Date(Date.now() - 10 * 60 * 1000);

async function syncPunches() {
    console.log(`[${new Date().toISOString()}] Syncing since ${lastSyncedAt.toISOString()}...`);
    let conn;
    try {
        conn = await mysql.createConnection({
            host: process.env.ESSL_DB_HOST,
            port: Number(process.env.ESSL_DB_PORT),
            database: process.env.ESSL_DB_NAME,
            user: process.env.ESSL_DB_USER,
            password: process.env.ESSL_DB_PASS,
        });

        // eSSL default table: att_log (user_id, att_time, status: 0=IN, 1=OUT, 4=OT)
        const [rows] = await conn.execute(
            `SELECT user_id, att_time, status FROM att_log
             WHERE att_time > ? ORDER BY att_time ASC`,
            [lastSyncedAt]
        );

        if (!rows.length) { console.log('No new punches.'); return; }

        const records = rows.map(r => ({
            biometric_id: String(r.user_id),
            punch_time  : new Date(r.att_time).toISOString(),
            punch_type  : r.status === 0 ? 'IN' : r.status === 1 ? 'OUT' : 'OT',
        }));

        const { error } = await supabase
            .from('attendance_logs')
            .upsert(records, { onConflict: 'biometric_id,punch_time' });

        if (error) throw error;
        console.log(`Synced ${records.length} punches.`);
        lastSyncedAt = new Date();

        await computeDailySummaries(records);
    } catch (err) {
        console.error('Sync error:', err.message);
    } finally {
        if (conn) await conn.end();
    }
}

async function computeDailySummaries(records) {
    const byKey = {};
    for (const r of records) {
        const date = r.punch_time.split('T')[0];
        const key  = `${r.biometric_id}__${date}`;
        if (!byKey[key]) byKey[key] = { biometric_id: r.biometric_id, date, punches: [] };
        byKey[key].punches.push(r.punch_time);
    }

    for (const { biometric_id, date, punches } of Object.values(byKey)) {
        const sorted  = punches.sort();
        const firstIn = sorted[0];
        const lastOut = sorted[sorted.length - 1];
        const hours   = (new Date(lastOut) - new Date(firstIn)) / 36e5;
        const status  = hours >= 8 ? 'Present' : hours >= 4 ? 'Half Day' : 'Present';

        const { data: emp } = await supabase
            .from('employees').select('id')
            .eq('biometric_id', biometric_id).single();

        await supabase.from('attendance_daily').upsert({
            biometric_id,
            employee_id    : emp?.id ?? null,
            attendance_date: date,
            first_in       : firstIn,
            last_out       : lastOut,
            total_hours    : parseFloat(hours.toFixed(2)),
            status,
        }, { onConflict: 'biometric_id,attendance_date' });
    }
}

const mins = Number(process.env.POLL_INTERVAL_MINUTES) || 5;
cron.schedule(`*/${mins} * * * *`, syncPunches);
syncPunches();
console.log(`Bridge started. Polling every ${mins} min.`);
```

### 2.4 Running

```bash
# Simple
node bridge.js

# Keep alive with PM2 (recommended — survives reboots)
npm install -g pm2
pm2 start bridge.js --name essl-bridge
pm2 save && pm2 startup
```

> **Alternative**: If the device doesn't expose MySQL, use the eSSL Windows SDK (`zkemkeeper.dll`) with a Python `pyzk` script or C# service to pull logs, then POST them to a `/api/attendance/sync` endpoint on your existing Express backend.

---

## Phase 3 — Optional Express Endpoint (Webhook Mode)

Add to `backend/index.js` if using POST-based sync instead of direct MySQL:

```js
// POST /api/attendance/sync
// Body: { records: [{ biometric_id, punch_time, punch_type }] }
app.post('/api/attendance/sync', async (req, res) => {
    const secret = req.headers['x-bridge-secret'];
    if (secret !== process.env.BRIDGE_SECRET) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    const { records } = req.body;
    if (!Array.isArray(records)) {
        return res.status(400).json({ error: 'records array required' });
    }
    const { error } = await supabase
        .from('attendance_logs')
        .upsert(records, { onConflict: 'biometric_id,punch_time' });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ synced: records.length });
});
```

---

## Phase 4 — Frontend: HrLayout.jsx

### 4.1 New State Variables (add inside component)

```jsx
const [attendance, setAttendance]   = useState([]);
const [attLoading, setAttLoading]   = useState(false);
const [attDate, setAttDate]         = useState(new Date().toISOString().split('T')[0]);
const [attView, setAttView]         = useState('daily');   // 'daily' | 'monthly'
const [attMonth, setAttMonth]       = useState(new Date().toISOString().slice(0, 7));
const [searchEmp, setSearchEmp]     = useState('');
```

### 4.2 Fetch Functions

```jsx
const fetchDailyAttendance = async (date) => {
    setAttLoading(true);
    const { data, error } = await supabase
        .from('attendance_daily')
        .select('*, employees(first_name, last_name, department, designation)')
        .eq('attendance_date', date)
        .order('first_in', { ascending: true });
    if (!error) setAttendance(data || []);
    setAttLoading(false);
};

const fetchMonthlyAttendance = async (bioId, month) => {
    setAttLoading(true);
    const from = `${month}-01`;
    const to   = new Date(month + '-01');
    to.setMonth(to.getMonth() + 1);
    const { data, error } = await supabase
        .from('attendance_daily')
        .select('*')
        .eq('biometric_id', bioId)
        .gte('attendance_date', from)
        .lt('attendance_date', to.toISOString().split('T')[0])
        .order('attendance_date');
    if (!error) setAttendance(data || []);
    setAttLoading(false);
};

useEffect(() => {
    if (activeTab === 'attendance' && attView === 'daily') {
        fetchDailyAttendance(attDate);
    }
}, [activeTab, attDate, attView]);
```

### 4.3 Replace the Attendance Tab Placeholder

Replace lines **194–203** in `HrLayout.jsx`:

```jsx
{activeTab === 'attendance' && (
    <div className="space-y-6">
        {/* Controls */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap gap-4 items-center justify-between">
            <div>
                <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <Fingerprint size={22} className="text-rose-500" /> Attendance — eSSL Sync
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">Live data from biometric device via LAN bridge.</p>
            </div>
            <div className="flex gap-3 flex-wrap items-center">
                <div className="flex rounded-lg border border-slate-200 overflow-hidden text-sm font-bold">
                    <button onClick={() => setAttView('daily')}
                        className={`px-4 py-2 transition-colors ${attView==='daily' ? 'bg-rose-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>
                        Daily
                    </button>
                    <button onClick={() => setAttView('monthly')}
                        className={`px-4 py-2 transition-colors ${attView==='monthly' ? 'bg-rose-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>
                        Monthly
                    </button>
                </div>
                {attView === 'daily'
                    ? <input type="date" value={attDate} onChange={e => setAttDate(e.target.value)}
                        className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-rose-500 outline-none" />
                    : <input type="month" value={attMonth} onChange={e => setAttMonth(e.target.value)}
                        className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-rose-500 outline-none" />
                }
                <input type="text" placeholder="Search employee..." value={searchEmp}
                    onChange={e => setSearchEmp(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-rose-500 outline-none w-48" />
            </div>
        </div>

        {/* Summary Cards */}
        {attView === 'daily' && !attLoading && attendance.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: 'Present',  value: attendance.filter(a => a.status==='Present').length,  color:'emerald' },
                    { label: 'Absent',   value: employees.length - attendance.length,                 color:'red'     },
                    { label: 'Half Day', value: attendance.filter(a => a.status==='Half Day').length, color:'amber'   },
                    { label: 'Late',     value: attendance.filter(a => a.first_in && new Date(a.first_in).getHours() >= 9).length, color:'orange' },
                ].map(({ label, value, color }) => (
                    <div key={label} className={`bg-${color}-50 border border-${color}-200 rounded-xl p-4 text-center`}>
                        <div className={`text-3xl font-black text-${color}-700`}>{value}</div>
                        <div className={`text-sm font-bold text-${color}-600 mt-1`}>{label}</div>
                    </div>
                ))}
            </div>
        )}

        {/* Table */}
        {attLoading ? (
            <div className="py-20 text-center text-slate-500">Loading attendance...</div>
        ) : attendance.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                <Fingerprint size={48} className="mx-auto text-slate-300 mb-4" />
                <h3 className="text-lg font-bold text-slate-700">No Records Found</h3>
                <p className="text-slate-500 text-sm mt-1">No punches synced for the selected date.</p>
            </div>
        ) : (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Bio ID</th>
                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Employee</th>
                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Department</th>
                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">First IN</th>
                            <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase">Last OUT</th>
                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase">Hours</th>
                            <th className="px-5 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {attendance
                            .filter(a => {
                                const emp = a.employees;
                                if (!searchEmp) return true;
                                const name = emp ? `${emp.first_name} ${emp.last_name}`.toLowerCase() : '';
                                return name.includes(searchEmp.toLowerCase());
                            })
                            .map(a => {
                                const emp = a.employees;
                                const statusColor = {
                                    'Present' : 'bg-emerald-100 text-emerald-800',
                                    'Absent'  : 'bg-red-100 text-red-800',
                                    'Half Day': 'bg-amber-100 text-amber-800',
                                    'Late'    : 'bg-orange-100 text-orange-800',
                                }[a.status] || 'bg-slate-100 text-slate-700';
                                return (
                                    <tr key={a.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-5 py-3 font-mono font-bold text-slate-700">{a.biometric_id}</td>
                                        <td className="px-5 py-3 font-semibold text-slate-900">
                                            {emp ? `${emp.first_name} ${emp.last_name}` : '—'}
                                        </td>
                                        <td className="px-5 py-3 text-slate-600">{emp?.department || '—'}</td>
                                        <td className="px-5 py-3 text-slate-700">
                                            {a.first_in ? new Date(a.first_in).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '—'}
                                        </td>
                                        <td className="px-5 py-3 text-slate-700">
                                            {a.last_out ? new Date(a.last_out).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '—'}
                                        </td>
                                        <td className="px-5 py-3 text-center font-bold text-slate-800">
                                            {a.total_hours != null ? `${a.total_hours}h` : '—'}
                                        </td>
                                        <td className="px-5 py-3 text-center">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusColor}`}>
                                                {a.status}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                    </tbody>
                </table>
            </div>
        )}
    </div>
)}
```

---

## Phase 5 — eSSL Device Prerequisites

| Item | Action |
|---|---|
| **Static IP** | Assign fixed LAN IP to eSSL device PC (e.g. `192.168.1.50`) |
| **MySQL remote access** | Enable in eSSL BioTime/Standalone software settings |
| **Firewall** | Open port 3306 on the eSSL PC within LAN |
| **biometric_id match** | Ensure enrollment IDs in eSSL = `employees.biometric_id` in Supabase |
| **Table name** | Confirm table name: `att_log` (older eSSL) or `iclock_transaction` (BioTime 8+) |

> **Tip**: Connect to the eSSL MySQL and run `SHOW TABLES;` to confirm the exact punch log table name before writing the bridge query.

---

## Phase 6 — Deployment Checklist

- [ ] Run Phase 1 SQL in Supabase
- [ ] Set up `essl-bridge/` on LAN PC, fill `.env`, start with PM2
- [ ] Verify punch records appear in `attendance_logs` after first poll
- [ ] Implement Phase 4 changes in `HrLayout.jsx`
- [ ] Test: Attendance tab → today's date → punch records visible
- [ ] Cross-check absent employees: `employees` not in `attendance_daily` for the date

---

## Absent Employees (Frontend Helper)

```jsx
// Derive absent list in the component
const absentEmployees = employees.filter(
    emp => !attendance.some(a => a.biometric_id === String(emp.biometric_id))
);
// Render below the main table as a collapsible section
```

---

## Future Enhancements

| Feature | Notes |
|---|---|
| **Real-time updates** | Use `supabase.channel().on('INSERT')` to push new punches without page refresh |
| **Leave deduction** | Add `leave_requests` table; exclude from absent count when approved |
| **OT tracking** | Surface `punch_type = 'OT'` punches separately |
| **Export** | Extend `backend/index.js` with `/export-attendance` using ExcelJS |
| **Payroll auto-calc** | Join `attendance_daily` + `employees.basic_salary` for per-day salary computation |
