# eSSL Biometric Attendance — Python (pyzk) Implementation Plan

> **Stack**: React (Vite) + Supabase (DB) + Python (pyzk) Bridge  
> **Deployment**: Frontend on Vercel · Database on Supabase · Python Bridge runs on a Central Windows PC on the same LAN as the eSSL device.

---

## Architecture Overview

Instead of reading from a local MySQL database, this approach uses the **`pyzk`** library to communicate *directly* with the eSSL/ZKTeco hardware over the network via TCP/IP (usually port 4370).

```text
┌──────────────────────────────────────────────────────────┐
│                     LAN (Local Network)                  │
│                                                          │
│  ┌─────────────┐    TCP 4370      ┌────────────────────┐ │
│  │  eSSL       │ ◄──────────────► │  Central PC        │ │
│  │  Biometric  │  (pyzk library)  │  (Python Bridge)   │ │
│  │  Device     │                  │  runs as service   │ │
│  └─────────────┘                  └────────────┬───────┘ │
│                                                │         │
└────────────────────────────────────────────────┼─────────┘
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
                                    │  (Reads via Supabase) │
                                    └───────────────────────┘
```

---

## Phase 1 — eSSL Device & Network Configuration

1. **Assign a Static IP to the eSSL Device:**
   - Go to the physical eSSL device menu: `Comm. > Network` (or similar).
   - Disable DHCP.
   - Set a static IP (e.g., `192.168.1.201`).
   - Set Port (default is usually `4370`).
2. **Ping Test:**
   - From the Central PC, open Command Prompt and run `ping 192.168.1.201`. Ensure you get a reply.

---

## Phase 2 — Supabase Schema

Run this SQL in the Supabase SQL Editor to create the tables. (This is identical to the previous implementation, so your frontend code requires no changes).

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

---

## Phase 3 — Central PC Setup (Python Bridge)

### 3.1 Install Python & Libraries
1. Install [Python](https://www.python.org/downloads/) (Check "Add Python to PATH" during installation).
2. Open Command Prompt and install the required libraries:
```bash
pip install pyzk supabase python-dotenv schedule
```

### 3.2 Create the Project Folder
Create a folder on the Central PC (e.g., `C:\eSSL-Bridge`).
Inside it, create two files: `.env` and `bridge.py`.

### 3.3 `.env` File
```env
SUPABASE_URL=https://<your-project-id>.supabase.co
SUPABASE_SERVICE_KEY=<your-service-role-key>

ESSL_DEVICE_IP=192.168.1.201
ESSL_DEVICE_PORT=4370
POLL_INTERVAL_MINUTES=5
```

### 3.4 `bridge.py` Script
```python
import os
import time
from datetime import datetime, timedelta
import schedule
from dotenv import load_dotenv
from zk import ZK, const
from supabase import create_client, Client

# Load env variables
load_dotenv()

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_KEY")
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

ESSL_IP = os.environ.get("ESSL_DEVICE_IP")
ESSL_PORT = int(os.environ.get("ESSL_DEVICE_PORT", 4370))

# We store the last sync time in a local file to minimize Supabase API calls
# and prevent looping over 10,000s of old records on the device every 5 minutes.
SYNC_TRACKER_FILE = "last_sync.txt"

def get_last_synced_time():
    if os.path.exists(SYNC_TRACKER_FILE):
        with open(SYNC_TRACKER_FILE, "r") as f:
            try:
                return datetime.fromisoformat(f.read().strip())
            except ValueError:
                pass
    # Default to looking from Jan 1st initially to sync all data
    return datetime(datetime.now().year, 1, 1)

def update_last_synced_time(dt):
    with open(SYNC_TRACKER_FILE, "w") as f:
        f.write(dt.isoformat())

def compute_daily_summaries(records):
    # Extract unique (biometric_id, date) pairs that had new activity
    unique_days = set()
    for r in records:
        date_str = r['punch_time'].split('T')[0]
        unique_days.add((r['biometric_id'], date_str))
        
    for bio_id, date_str in unique_days:
        # Fetch ALL punches for this user on this day from Supabase to ensure accurate first/last times
        date_start = f"{date_str}T00:00:00Z"
        date_end = f"{date_str}T23:59:59Z"
        
        logs_res = supabase.table('attendance_logs') \
            .select('punch_time') \
            .eq('biometric_id', bio_id) \
            .gte('punch_time', date_start) \
            .lte('punch_time', date_end) \
            .execute()
            
        if not logs_res.data:
            continue
            
        all_punches = sorted([log['punch_time'] for log in logs_res.data])
        first_in = all_punches[0]
        last_out = all_punches[-1]
        
        # Calculate hours between first and last punch
        first_dt = datetime.fromisoformat(first_in.replace('Z', '+00:00'))
        last_dt = datetime.fromisoformat(last_out.replace('Z', '+00:00'))
        hours = (last_dt - first_dt).total_seconds() / 3600.0
        
        status = 'Present' if hours >= 12 else 'Half Day' if hours >= 6 else 'Absent'
        
        # Fetch employee ID
        emp_res = supabase.table('employees').select('id').eq('biometric_id', bio_id).execute()
        emp_id = emp_res.data[0]['id'] if emp_res.data else None
        
        # Upsert Daily Summary
        supabase.table('attendance_daily').upsert({
            'biometric_id': bio_id,
            'employee_id': emp_id,
            'attendance_date': date_str,
            'first_in': first_in,
            'last_out': last_out,
            'total_hours': round(hours, 2),
            'status': status
        }, on_conflict='biometric_id,attendance_date').execute()

def sync_punches():
    last_synced_at = get_last_synced_time()
    print(f"[{datetime.now().isoformat()}] Attempting sync. Looking for punches after {last_synced_at.isoformat()}...")
    
    zk = ZK(ESSL_IP, port=ESSL_PORT, timeout=5)
    conn = None
    
    try:
        conn = zk.connect()
        # Disable device briefly so no one punches while we read
        conn.disable_device()
        
        # 1. Sync employee names from the machine
        print("Syncing employees from device...")
        device_users = conn.get_users()
        user_batch = []
        for u in device_users:
            name = u.name.strip() if u.name else f"Employee #{u.user_id}"
            # We split the name into first and last for the DB
            parts = name.split(' ', 1)
            first = parts[0]
            last = parts[1] if len(parts) > 1 else ''
            user_batch.append({
                'biometric_id': str(u.user_id),
                'first_name': first,
                'last_name': last,
                'status': 'Active'
            })
            
        # Push employee names in batches to Supabase (ignore duplicates if they exist, or update them)
        if user_batch:
            for i in range(0, len(user_batch), 1000):
                supabase.table('employees').upsert(
                    user_batch[i:i+1000], 
                    on_conflict='biometric_id'
                ).execute()
        
        # 2. Get all attendance records from the device
        attendances = conn.get_attendance()
        
        records = []
        newest_punch_time = last_synced_at
        
        for att in attendances:
            if att.timestamp > last_synced_at:
                # pyzk punch type mapping: 0=IN, 1=OUT, usually. We map cleanly.
                punch_type = 'IN' if att.punch == 0 else 'OUT' if att.punch == 1 else 'OT'
                
                records.append({
                    'biometric_id': str(att.user_id),
                    'punch_time': att.timestamp.isoformat() + "+05:30",
                    'punch_type': punch_type
                })
                
                if att.timestamp > newest_punch_time:
                    newest_punch_time = att.timestamp
                    
        if not records:
            print("No new punches found on the device.")
            return
            
        print(f"Found {len(records)} new punches. Pushing to Supabase...")
        
        # We push to Supabase in batches of 1000 if the device has a massive backlog
        batch_size = 1000
        for i in range(0, len(records), batch_size):
            batch = records[i:i+batch_size]
            supabase.table('attendance_logs').upsert(
                batch, 
                on_conflict='biometric_id,punch_time'
            ).execute()
            
        # Compute daily summaries
        compute_daily_summaries(records)
        
        # Update the tracker
        update_last_synced_time(newest_punch_time)
        print(f"Successfully synced {len(records)} punches.")

    except Exception as e:
        print(f"Sync error: {e}")
    finally:
        if conn:
            conn.enable_device()
            conn.disconnect()

# Start scheduler
mins = int(os.environ.get("POLL_INTERVAL_MINUTES", 5))
schedule.every(mins).minutes.do(sync_punches)

print(f"Python pyzk Bridge started. Polling device {ESSL_IP} every {mins} min.")
sync_punches() # Run immediately on boot

while True:
    schedule.run_pending()
    time.sleep(1)
```

### 3.5 Running it as a Background Service on Windows
You don't want to leave a command prompt window open forever. The easiest way to run a Python script continuously in the background on Windows is using **NSSM (Non-Sucking Service Manager)**.

1. Download NSSM from [nssm.cc](https://nssm.cc/).
2. Extract the `win64` folder.
3. Open Command Prompt as Administrator and navigate to the extracted folder.
4. Run: `nssm install eSSLBridge`
5. A GUI will pop up:
   - **Path**: Path to your `python.exe` (e.g., `C:\Users\User\AppData\Local\Programs\Python\Python310\python.exe`).
   - **Arguments**: `C:\eSSL-Bridge\bridge.py`
   - **Details tab**: Add a description like "Syncs eSSL biometric data to Supabase".
   - Click **Install service**.
6. Press `Win + R`, type `services.msc`, find **eSSLBridge**, right-click, and select **Start**.
7. *Verification*: Check if the `last_sync.txt` file is generated in your folder, and check Supabase to see if the records appeared!

---

## Phase 4 — Frontend React Integration

Your React application (`HrLayout.jsx`) reads exclusively from Supabase, so it **does not care** if the data was pushed via Node.js or Python.

Simply ensure your Vercel deployment correctly queries the `attendance_daily` and `attendance_logs` tables using the exact implementation details provided in your previous `HrLayout.jsx` setup block. 

### Why this Python + pyzk approach is superior:
1. **No local database required:** You do not need to install MySQL or keep an eSSL application running on the Central PC.
2. **More reliable:** `pyzk` communicates via TCP straight to the hardware.
3. **Simpler setup:** Only requires a Python runtime and basic network connectivity to the biometric machine.
