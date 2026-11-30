# eSSL Biometric Attendance Bridge

**Directory:** [`essl-bridge/`](../essl-bridge/)  
**Primary Script:** [`bridge.py`](../essl-bridge/bridge.py)  
**Legacy Script:** [`bridge.js`](../essl-bridge/bridge.js)  
**Language:** Python 3.10+  
**Runs on:** Factory LAN Windows PC (same network as biometric device)  

---

## Purpose

The eSSL bridge is a background service that:
1. Connects to the **eSSL eTimeTrackLite biometric attendance device** over LAN using the ZK protocol (port 4370)
2. Reads all punch-in/out records since the last sync
3. Pushes raw punch logs to Supabase (`attendance_logs` table)
4. Computes daily attendance summaries with shift-awareness
5. Upserts summaries to Supabase (`attendance_daily` table)

---

## Two Bridge Implementations

| File | Protocol | When to use |
|------|---------|-------------|
| `bridge.py` ✅ **Primary** | ZK (direct TCP to device) | Current setup — no MySQL needed |
| `bridge.js` ⚠️ Legacy | MySQL (reads eSSL database) | Fallback if ZK protocol fails |

---

## Setup

### Prerequisites
```bash
pip install pyzk supabase python-dotenv schedule
```

### Environment Variables (`.env`)
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
ESSL_DEVICE_IP=192.168.1.xxx       # LAN IP of biometric device
ESSL_DEVICE_PORT=4370              # ZK protocol default port
POLL_INTERVAL_HOURS=12             # How often to sync (default: twice/day)
```

### Running
```bash
python bridge.py
# Runs immediately, then every POLL_INTERVAL_HOURS hours
```

### Windows Task Scheduler (silent, no console window)
```
Program: C:\path\to\venv\Scripts\pythonw.exe
Arguments: bridge.py
Start in: C:\path\to\essl-bridge\
```

Use `run_silent.vbs` as an alternative wrapper to suppress the console window.

---

## Attendance Computation Logic

### Input
- All biometric punch records for one employee on one calendar day, sorted chronologically

### Core Algorithm

```python
def compute_day(punches, shift_start, shift_end, crosses_midnight, shift_name):
    n         = len(punches)
    first_in  = punches[0]
    last_out  = punches[-1] if n > 1 else None

    # 1. Gross hours
    gross_hours = (last_out - first_in) if last_out else 0.0

    # 2. Lunch deduction (only if 4+ punches)
    # punches[1] = lunch-out, punches[2] = lunch-in
    # Only counted if gap is 15 min ≤ lunch ≤ 3 hours
    lunch_hours = compute_lunch(punches) if n >= 4 else 0.0

    # 3. Work hours
    work_hours = gross_hours - lunch_hours

    # 4. Status & normal/OT split
    if not last_out:
        status = "Absent"           # only 1 punch

    elif shift assigned:
        # Shift-aware: compare first_in and last_out against shift window
        late_mins  = max(0, first_in_minutes - shift_start_minutes)
        early_mins = max(0, shift_end_minutes - last_out_minutes)

        # Normal window cap
        shift_duration = 8.5 if "general" in shift_name.lower() else 8.0
        normal_hours   = time_in_normal_window(first_in, last_out, shift_start, shift_duration)
        ot_hours       = time_beyond_normal_end(last_out, shift_start, shift_duration)

        # Late/early deduction
        combined = late_mins + early_mins
        if combined > 50:   normal_hours = min(normal_hours, 4.0)   # half day
        elif combined >= 30: normal_hours = max(0, normal_hours - 2)  # 2h deduction

        # Status classification
        if normal_hours < 4:    status = "Absent"
        elif normal_hours <= 6: status = "Half Day"
        elif first_in_on_time:  status = "Present"
        else:                   status = "Late"

        # OT only for OT-eligible shifts
        if shift_name not in {"1st shift", "evening shift"}:
            ot_hours = 0.0

    else:
        # Fallback (no shift assigned)
        normal_hours = min(work_hours, 8.0)
        if work_hours >= 7:   status = "Present"
        elif work_hours >= 4: status = "Half Day"
        else:                 status = "Absent"
```

### Shift Duration Rules

| Shift Name | Normal Hours Cap |
|-----------|-----------------|
| `general` | 8.5 hours |
| `post general shift` | 8.5 hours |
| `post general` | 8.5 hours |
| Any other shift | 8.0 hours |

### OT Eligibility

| Shift | OT Paid? |
|-------|---------|
| `1st shift` | ✅ Yes |
| `evening shift` | ✅ Yes |
| `general` | ❌ No |
| `2nd shift`, `night shift` | ❌ No |

---

## Database Write Strategy

### Why Bulk Queries?
Supabase uses HTTP/2 with a max-stream limit (~19,999 concurrent streams). Making hundreds of sequential API calls exhausts this limit and causes `RemoteProtocolError`. The bridge avoids this by:

1. **Bulk-fetching** employee/shift data in a single query
2. **Bulk-fetching** all affected day's punches in one range query (paginated, 1000/page)
3. Computing all summaries **in-memory** from bulk data
4. **Sleeping 100ms** between individual upserts

### Auto-Retry with Backoff
Every Supabase call is wrapped in `sb_call()`:
```python
def sb_call(fn, retries=3, delay=2.0):
    for attempt in range(1, retries + 1):
        try:
            return fn(_supabase)
        except Exception:
            if attempt < retries:
                time.sleep(delay * attempt)
                _supabase = create_client(...)  # recreate client
            else:
                raise
```

---

## Data Tables Written

### `attendance_logs` (raw punch events)
```
biometric_id | punch_time (ISO)         | punch_type
-------------|--------------------------|------------
101          | 2026-11-10T08:03:00+05:30| IN
101          | 2026-11-10T13:02:00+05:30| OUT
101          | 2026-11-10T14:01:00+05:30| IN
101          | 2026-11-10T17:35:00+05:30| OUT
```
Unique constraint: `(biometric_id, punch_time)` — safe to upsert repeatedly.

### `attendance_daily` (computed summary)
```
biometric_id | date       | first_in              | last_out              | normal_hrs | ot_hrs | status
-------------|------------|-----------------------|-----------------------|------------|--------|--------
101          | 2026-11-10 | 2026-11-10T08:03+05:30| 2026-11-10T17:35+05:30| 8.0        | 1.53   | Present
```
Unique constraint: `(biometric_id, attendance_date)` — upserted on every sync run.

---

## Shift Override Support

Employees can be assigned a **different shift for a specific date** via the HR module's Shift Overrides feature. The bridge respects this:

```python
# Check for per-day override first
effective_shift = override_map.get((bio_id, date_str)) or shift_map.get(bio_id, {})
```

---

## Logging

The bridge writes detailed logs to `essl-bridge/bridge.log`:
```
2026-11-10 08:00:01  INFO      --- Sync start | Device 192.168.1.5:4370 | Records after 2026-11-09 20:00:00 ---
2026-11-10 08:00:02  INFO      Device returned 47 total attendance record(s).
2026-11-10 08:00:02  INFO      Found 12 new punch(es). Pushing to Supabase ...
2026-11-10 08:00:03  INFO      101    2026-11-10  -> Present   normal=8.00h  lunch=1.02h  OT=1.53h  (4 punches)
2026-11-10 08:00:03  INFO      --- Sync complete. 12 punch(es) processed. ---
```

---

## Recalculation Utility

**Script:** [`recalculate_attendance.py`](../essl-bridge/recalculate_attendance.py)

Used to **recompute** `attendance_daily` for a specific date range from existing `attendance_logs` data (without re-reading the device). Useful after:
- Fixing a bug in the attendance logic
- Changing shift times retroactively
- Correcting shift assignments

```bash
python recalculate_attendance.py --from 2026-11-01 --to 2026-11-10
```

---

## Legacy: `bridge.js` (Node.js MySQL)

The original bridge reads from the eSSL **MySQL database** directly:
```
eSSL eTimeTrackLite 12 MySQL → att_log table
       │
       ▼
   bridge.js reads USERID, CHECKTIME, CHECKTYPE
       │
       ▼
   Supabase attendance_logs + attendance_daily
```

This was replaced by `bridge.py` (ZK protocol) to eliminate the MySQL dependency. Keep `bridge.js` as a fallback if the ZK library is unavailable.

