"""
eSSL eTimeTrackLite 12 -> Supabase Bridge  (pyzk, direct ZK protocol)
=====================================================================
No MySQL. Talks directly to the biometric device over LAN via ZK
protocol (TCP port 4370).

Install:
    pip install pyzk supabase python-dotenv schedule

.env keys needed:
    SUPABASE_URL, SUPABASE_SERVICE_KEY, ESSL_DEVICE_IP, ESSL_DEVICE_PORT

Scheduling:
    Runs once on startup, then every POLL_INTERVAL_HOURS hours (default 12).
    Use Windows Task Scheduler -> pythonw.exe bridge.py  (no console window).

Attendance logic (per employee per day, shift-aware):
    all punches         = every biometric punch that day, sorted
    first_in            = sorted[0]
    last_out            = sorted[-1]  (None if only 1 punch)
    gross_hours         = last_out - first_in
    lunch_hours         = sorted[1] -> sorted[2]  if >=4 punches AND
                          15 min < gap < 3 h
    work_hours          = gross_hours - lunch_hours

    Normal hours / OT split (shift-aware):
      normal_hours        = work_hours capped at 8h  (shift_start → shift_start+8h)
      ot_hours            = work_hours beyond 8h     (shift_start+8h → shift_end and beyond)

    Status (when employee has a shift assigned):
      single punch                               -> Absent
      work_hours (normal window) < 4h            -> Absent (not enough hours)
      work_hours >= 4h AND < 8h                  -> Half Day (worked first or second half)
      first_in <= shift_start AND work >= 8h     -> Present
      otherwise (late/early-out but >= 8h)       -> Late

    Status (fallback — no shift assigned):
      single punch      -> Absent
      work_hours >= 8.0 -> Present
      work_hours >= 4.0 -> Half Day
      else              -> Absent

HTTP/2 connection note:
    Supabase uses HTTP/2 which has a max-stream limit (~19999).  Making
    hundreds of rapid sequential API calls hits this limit and causes a
    RemoteProtocolError / ConnectionTerminated.  We fix this by:
      1. Fetching ALL needed punch data in 2 bulk queries (not 1 per employee).
      2. Fetching ALL employee id<->biometric_id mappings in 1 call.
      3. Adding a small sleep between upserts in the summary loop.
      4. Retrying each Supabase call up to 3 times with backoff.
"""

import os
import json
import time
import logging
# pyrefly: ignore [missing-import]
import schedule
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv
from zk import ZK
from supabase import create_client, Client

# ── Config ─────────────────────────────────────────────────────
load_dotenv()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_KEY"]
DEVICE_IP    = os.environ["ESSL_DEVICE_IP"]
DEVICE_PORT  = int(os.environ.get("ESSL_DEVICE_PORT", 4370))
POLL_HOURS   = int(os.environ.get("POLL_INTERVAL_HOURS", 12))

# IST offset — device timestamps are naive local time (IST = UTC+5:30)
IST = timezone(timedelta(hours=5, minutes=30))

# ── Logging ────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[
        logging.FileHandler(
            os.path.join(os.path.dirname(os.path.abspath(__file__)), "bridge.log"),
            encoding="utf-8"
        ),
        logging.StreamHandler(),
    ],
)
log = logging.getLogger("essl-bridge")

# ── Supabase client (module-level; recreated after connection drop) ──
_supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)


def get_supabase() -> Client:
    """Return the module-level Supabase client, recreating if needed."""
    global _supabase
    return _supabase


def sb_call(fn, retries: int = 3, delay: float = 2.0):
    """
    Execute a Supabase query with automatic retry on HTTP/2
    ConnectionTerminated or any transient network error.
    Recreates the client on persistent failure.
    """
    global _supabase
    for attempt in range(1, retries + 1):
        try:
            return fn(_supabase)
        except Exception as e:
            err = str(e)
            log.warning("Supabase call failed (attempt %d/%d): %s", attempt, retries, err)
            if attempt < retries:
                time.sleep(delay * attempt)   # exponential-ish backoff
                # Recreate the client to reset the HTTP/2 connection
                _supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
            else:
                raise


# ── Persistent last-sync tracker ──────────────────────────────
SYNC_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "last_sync.txt")


def get_last_synced_time() -> datetime:
    """Return last synced timestamp (naive, local IST)."""
    if os.path.exists(SYNC_FILE):
        try:
            with open(SYNC_FILE, "r") as f:
                return datetime.fromisoformat(f.read().strip())
        except ValueError:
            pass
    # First run: start from April 1st of current year
    return datetime(datetime.now().year, 4, 1)


def save_last_synced_time(dt: datetime) -> None:
    with open(SYNC_FILE, "w") as f:
        f.write(dt.isoformat())


# ── Parse ISO punch timestamp ──────────────────────────────────
def parse_ts(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


# ── Time string helpers ────────────────────────────────────────
def time_str_to_minutes(t: str) -> int:
    """Convert 'HH:MM' or 'HH:MM:SS' string to total minutes since midnight."""
    parts = t.split(":")
    return int(parts[0]) * 60 + int(parts[1])


# ── Compute one employee-day ────────────────────────────────────
# Shifts for which OT is PAID
_OT_SHIFTS = {"1st shift", "evening shift"}


def compute_day(punches: list[str], shift_start: str = None, shift_end: str = None,
                shift_crosses_midnight: bool = False, shift_name: str = None) -> dict:
    """
    Return attendance summary dict for sorted list of punch ISO strings.

    shift_start / shift_end: 'HH:MM' strings from the shifts table.
    When provided, status is determined by shift timing rather than raw hours.
    """
    n        = len(punches)
    first_in = punches[0]
    last_out = punches[-1] if n > 1 else None

    gross_hours = (
        (parse_ts(last_out) - parse_ts(first_in)).total_seconds() / 3600
        if last_out else 0.0
    )

    # Lunch: punches[1]=lunch-out, punches[2]=lunch-in (only if >=4 punches)
    lunch_hours = 0.0
    if n >= 4:
        raw = (parse_ts(punches[2]) - parse_ts(punches[1])).total_seconds() / 3600
        if 0.25 <= raw <= 3.0:      # sanity: 15 min to 3 hours
            lunch_hours = raw

    work_hours = max(0.0, gross_hours - lunch_hours)

    # ── Status logic ──────────────────────────────────────────────
    late_mins  = 0
    early_mins = 0

    if not last_out:
        # Only one punch — definitely absent
        status       = "Absent"
        normal_hours = 0.0
        ot_hours     = 0.0
    elif shift_start and shift_end:
        # ── Shift-aware logic ─────────────────────────────────────
        first_in_dt  = parse_ts(first_in)
        last_out_dt  = parse_ts(last_out)

        # Get local IST time-of-day in minutes
        first_in_local  = first_in_dt.astimezone(IST)
        last_out_local  = last_out_dt.astimezone(IST)

        first_in_mins  = first_in_local.hour  * 60 + first_in_local.minute
        last_out_mins  = last_out_local.hour  * 60 + last_out_local.minute
        shift_start_m  = time_str_to_minutes(shift_start)
        shift_end_m    = time_str_to_minutes(shift_end)

        # Normal window: shift_start → shift_start + shift_duration
        # OT window    : shift_start + shift_duration → shift_end (and beyond)
        is_8_5_shift = shift_name and shift_name.strip().lower() in {"general", "post general shift", "post general"}
        shift_duration_hours = 8.5 if is_8_5_shift else 8.0
        NORMAL_END_M = shift_start_m + shift_duration_hours * 60

        # ── Compute late_mins and early_mins ──────────────────────
        if first_in_mins > shift_start_m:
            late_mins = first_in_mins - shift_start_m
        if last_out_mins < shift_end_m:
            early_mins = shift_end_m - last_out_mins

        if not shift_crosses_midnight:
            # Clamp first_in to shift_start for normal-hours calculation
            effective_in  = max(first_in_mins, shift_start_m)
            # Normal hours = time worked between shift_start and shift_start+shift_duration
            normal_end_clamped = min(last_out_mins, NORMAL_END_M)
            raw_normal = max(0.0, (normal_end_clamped - effective_in) / 60.0)
            normal_hours = max(0.0, raw_normal - lunch_hours)
            normal_hours = min(normal_hours, shift_duration_hours)   # hard cap

            # OT = time worked after shift_start+shift_duration up to (and past) shift_end
            if last_out_mins > NORMAL_END_M:
                ot_hours = (last_out_mins - NORMAL_END_M) / 60.0
            else:
                ot_hours = 0.0
        else:
            # Midnight-crossing shift: use raw work_hours for split
            normal_hours = min(work_hours, shift_duration_hours)
            ot_hours     = max(0.0, work_hours - shift_duration_hours)

        # ── Late/Early deduction rules ────────────────────────────
        # Sum of late + early minutes for the day
        combined_mins = late_mins + early_mins
        if combined_mins > 50:
            # More than 50 mins total → half day
            normal_hours = min(normal_hours, 4.0)
        elif combined_mins >= 30:
            # 30–50 mins → deduct 2 hours from normal_hours
            normal_hours = max(0.0, normal_hours - 2.0)

        # ── Status based on normal_hours ──────────────────────────
        if normal_hours < 4.0:
            status = "Absent"
        elif normal_hours <= 6.0:
            status = "Half Day"
        elif first_in_mins <= shift_start_m:
            status = "Present"
        else:
            status = "Late"

        # ── OT eligibility ────────────────────────────────────────
        if not (shift_name and shift_name.strip().lower() in _OT_SHIFTS):
            ot_hours = 0.0

    else:
        # ── Fallback: hours-based (no shift assigned) ─────────────
        normal_hours = min(work_hours, 8.0)
        ot_hours     = 0.0  # OT only for specific shifts
        if work_hours >= 7.0:
            status = "Present"
        elif work_hours >= 4.0:
            status = "Half Day"
        else:
            status = "Absent"

    return {
        "first_in"    : first_in,
        "last_out"    : last_out,
        "all_punches" : json.dumps(punches),
        "total_hours" : round(gross_hours, 2),
        "lunch_hours" : round(lunch_hours, 2),
        "normal_hours": round(normal_hours, 2),
        "ot_hours"    : round(ot_hours, 2),
        "status"      : status,
        "late_mins"   : late_mins,
        "early_mins"  : early_mins,
    }


# ── Bulk daily summary computation ────────────────────────────
def compute_daily_summaries(records: list[dict]) -> None:
    """
    Two bulk Supabase reads, then one upsert per employee-day.
    Avoids making N x 3 API calls (which exhausts HTTP/2 streams).
    """
    sb = get_supabase()

    # ── Unique (bio_id, date) pairs affected by new punches ───
    unique_days: set[tuple[str, str]] = set()
    for r in records:
        date_str = r["punch_time"][:10]   # YYYY-MM-DD part of ISO string
        unique_days.add((r["biometric_id"], date_str))

    if not unique_days:
        return

    # ── 1. Bulk-fetch employee id<->biometric_id map AND their shift info ──
    bio_ids = list({bd for bd, _ in unique_days})
    log.info("Fetching employee UUIDs + shift data for %d biometric IDs ...", len(bio_ids))

    emp_map: dict[str, str]   = {}   # biometric_id -> UUID
    shift_map: dict[str, dict] = {}   # biometric_id -> {start_time, end_time, crosses_midnight}

    emp_res = sb_call(lambda client: (
        client.table("employees")
        .select("id, biometric_id, shift_id, shifts(name, start_time, end_time, crosses_midnight)")
        .in_("biometric_id", bio_ids)
        .execute()
    ))
    for row in (emp_res.data or []):
        bio = str(row["biometric_id"])
        emp_map[bio] = row["id"]
        if row.get("shifts"):
            shift_map[bio] = {
                "name"            : row["shifts"].get("name", ""),
                "start_time"      : row["shifts"]["start_time"],
                "end_time"        : row["shifts"]["end_time"],
                "crosses_midnight": row["shifts"].get("crosses_midnight", False),
            }

    log.info("Found %d employee record(s), %d with shifts.", len(emp_map), len(shift_map))

    # ── 1b. Bulk-fetch per-day shift overrides ────────────────
    # override_map: (bio_id, date_str) -> shift info dict
    override_map: dict[tuple[str, str], dict] = {}
    all_emp_ids   = list(emp_map.values())
    all_date_strs = list({d for _, d in unique_days})
    if all_emp_ids and all_date_strs:
        try:
            ov_res = sb_call(lambda client: (
                client.table("employee_shift_overrides")
                .select("employee_id, override_date, shift_id, shifts(name, start_time, end_time, crosses_midnight)")
                .in_("employee_id", all_emp_ids)
                .in_("override_date", all_date_strs)
                .execute()
            ))
            # Reverse map: employee_id -> bio_id
            rev_emp_map = {v: k for k, v in emp_map.items()}
            for row in (ov_res.data or []):
                bio  = rev_emp_map.get(row["employee_id"])
                date = row["override_date"]
                if bio and row.get("shifts"):
                    override_map[(bio, date)] = {
                        "name"            : row["shifts"].get("name", ""),
                        "start_time"      : row["shifts"]["start_time"],
                        "end_time"        : row["shifts"]["end_time"],
                        "crosses_midnight": row["shifts"].get("crosses_midnight", False),
                    }
            log.info("Found %d shift override(s) for this sync window.", len(override_map))
        except Exception as e:
            log.warning("Could not fetch shift overrides (non-fatal): %s", e)

    # ── 2. Bulk-fetch ALL punches for all affected days ───────
    # Group needed dates per bio_id for an efficient OR query
    # We fetch the full date range across all affected dates
    all_dates      = sorted({d for _, d in unique_days})
    date_range_min = all_dates[0]  + "T00:00:00+05:30"
    date_range_max = all_dates[-1] + "T23:59:59+05:30"

    log.info(
        "Bulk-fetching punches from %s to %s ...",
        all_dates[0], all_dates[-1]
    )

    # We page through in case there are many rows (Supabase default limit = 1000)
    all_punch_rows: list[dict] = []
    page_size = 1000
    offset    = 0
    while True:
        chunk = sb_call(lambda client, o=offset: (
            client.table("attendance_logs")
            .select("biometric_id, punch_time")
            .in_("biometric_id", bio_ids)
            .gte("punch_time", date_range_min)
            .lte("punch_time", date_range_max)
            .order("punch_time", desc=False)
            .range(o, o + page_size - 1)
            .execute()
        ))
        batch = chunk.data or []
        all_punch_rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size

    log.info("Fetched %d punch row(s) from Supabase.", len(all_punch_rows))

    # ── 3. Group punches by (bio_id, date) in memory ──────────
    punches_by_key: dict[tuple[str, str], list[str]] = {}
    for row in all_punch_rows:
        bio  = str(row["biometric_id"])
        date = row["punch_time"][:10]
        key  = (bio, date)
        punches_by_key.setdefault(key, []).append(row["punch_time"])

    # Sort each day's punches
    for key in punches_by_key:
        punches_by_key[key].sort()

    # ── 4. Upsert one row per employee-day ────────────────────
    log.info("Computing summaries for %d employee-day(s) ...", len(unique_days))
    success = 0
    for bio_id, date_str in sorted(unique_days):
        key     = (bio_id, date_str)
        punches = punches_by_key.get(key, [])
        if not punches:
            log.warning("  No punches found in Supabase for %s %s — skipping", bio_id, date_str)
            continue

        # Use per-day override if it exists, otherwise fall back to employee default shift
        effective_shift = override_map.get((bio_id, date_str)) or shift_map.get(bio_id, {})
        if override_map.get((bio_id, date_str)):
            log.info("  %-6s  %s  using OVERRIDE shift: %s", bio_id, date_str, effective_shift.get("name"))
        summary   = compute_day(
            punches,
            shift_start            = effective_shift.get("start_time"),
            shift_end              = effective_shift.get("end_time"),
            shift_crosses_midnight = effective_shift.get("crosses_midnight", False),
            shift_name             = effective_shift.get("name"),
        )
        emp_id    = emp_map.get(bio_id)

        try:
            sb_call(lambda client, s=summary, b=bio_id, d=date_str, e=emp_id: (
                client.table("attendance_daily")
                .upsert(
                    {
                        "biometric_id"    : b,
                        "employee_id"     : e,
                        "attendance_date" : d,
                        "first_in"        : s["first_in"],
                        "last_out"        : s["last_out"],
                        "all_punches"     : s["all_punches"],
                        "total_hours"     : s["total_hours"],
                        "lunch_hours"     : s["lunch_hours"],
                        "normal_hours"    : s["normal_hours"],
                        "ot_hours"        : s["ot_hours"],
                        "status"          : s["status"],
                        "late_mins"       : s["late_mins"],
                        "early_mins"      : s["early_mins"],
                    },
                    on_conflict="biometric_id,attendance_date",
                )
                .execute()
            ))
            log.info(
                "  %-6s  %s  -> %-8s  normal=%.2fh  lunch=%.2fh  OT=%.2fh  (%d punches)",
                bio_id, date_str, summary["status"],
                summary["normal_hours"], summary["lunch_hours"],
                summary["ot_hours"], len(punches),
            )
            success += 1
        except Exception as e:
            log.error("  Failed to upsert %s %s: %s", bio_id, date_str, e)

        # Small pause to avoid hammering HTTP/2 connection
        time.sleep(0.1)

    log.info("Daily summaries done: %d/%d succeeded.", success, len(unique_days))


# ── Main sync ──────────────────────────────────────────────────
def sync_punches() -> None:
    last_synced = get_last_synced_time()
    log.info(
        "--- Sync start | Device %s:%s | Records after %s ---",
        DEVICE_IP, DEVICE_PORT, last_synced.isoformat(),
    )

    zk   = ZK(DEVICE_IP, port=DEVICE_PORT, timeout=10, force_udp=False)
    conn = None

    try:
        conn = zk.connect()
        conn.disable_device()       # briefly pause device while reading

        attendances = conn.get_attendance()
        log.info("Device returned %d total attendance record(s).", len(attendances))

        records: list[dict]    = []
        newest_punch: datetime = last_synced

        for att in attendances:
            if att.timestamp > last_synced:
                punch_type = (
                    "IN"  if att.punch == 0 else
                    "OUT" if att.punch == 1 else
                    "OT"
                )
                # Tag naive IST timestamp
                punch_ist = att.timestamp.replace(tzinfo=IST)
                records.append({
                    "biometric_id": str(att.user_id),
                    "punch_time"  : punch_ist.isoformat(),
                    "punch_type"  : punch_type,
                })
                if att.timestamp > newest_punch:
                    newest_punch = att.timestamp

        if not records:
            log.info("No new punches since last sync.")
            save_last_synced_time(newest_punch)
            return

        log.info("Found %d new punch(es). Pushing to Supabase ...", len(records))

        # Batch upsert raw logs (500 per request)
        sb = get_supabase()
        batch_size = 500
        for i in range(0, len(records), batch_size):
            batch = records[i: i + batch_size]
            sb_call(lambda client, b=batch: (
                client.table("attendance_logs")
                .upsert(b, on_conflict="biometric_id,punch_time")
                .execute()
            ))
            log.info("  Raw logs batch %d–%d upserted.", i + 1, i + len(batch))

        # Recompute daily summaries using bulk queries
        compute_daily_summaries(records)

        save_last_synced_time(newest_punch)
        log.info("--- Sync complete. %d punch(es) processed. ---\n", len(records))

    except Exception as e:
        log.error("Sync failed: %s", e, exc_info=True)
    finally:
        if conn:
            try:
                conn.enable_device()
                conn.disconnect()
            except Exception:
                pass


# ── Entry point ────────────────────────────────────────────────
if __name__ == "__main__":
    log.info(
        "eSSL Bridge started. Device=%s:%s  Poll every %d h.",
        DEVICE_IP, DEVICE_PORT, POLL_HOURS,
    )

    sync_punches()  # run immediately on startup

    schedule.every(POLL_HOURS).hours.do(sync_punches)

    while True:
        schedule.run_pending()
        time.sleep(60)
