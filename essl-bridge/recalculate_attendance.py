"""
recalculate_attendance.py
=========================
Retroactively recomputes attendance_daily rows using the new
shift-aware status logic from bridge.py.

New logic:
  - Normal hours = shift_start → shift_start + 8h  (hard 8h cap)
  - OT           = shift_start+8h → shift_end and beyond
  - Half Day     = 4h ≤ normal_hours < 8h
  - Present      = normal_hours ≥ 8h AND punched in on time
  - Late         = normal_hours ≥ 8h but punched in late

By default, rows that have a manual_reason set are SKIPPED
(manual overrides should not be blown away).  Pass --force to
recalculate everything including manual entries.

Usage:
    python recalculate_attendance.py                           # all time
    python recalculate_attendance.py 2025-04-01               # from date
    python recalculate_attendance.py 2025-04-01 2025-06-30    # date range
    python recalculate_attendance.py 2025-04-01 --force       # include manual rows

Requires the same .env as bridge.py:
    SUPABASE_URL, SUPABASE_SERVICE_KEY
"""

import os
import sys
import json
import time
import logging
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv
from supabase import create_client, Client

# ── Re-use the same logic from bridge.py ──────────────────────────
# We import compute_day and helpers directly so they stay in sync.
# If bridge.py is in the same folder this works as-is.
import importlib.util, pathlib

_bridge_path = pathlib.Path(__file__).parent / "bridge.py"
_spec = importlib.util.spec_from_file_location("bridge", _bridge_path)
_bridge = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_bridge)

compute_day = _bridge.compute_day
IST         = _bridge.IST

# ── Config ─────────────────────────────────────────────────────────
load_dotenv()
SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_KEY"]

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[logging.StreamHandler()],
)
log = logging.getLogger("recalc")


# ── Supabase helpers ───────────────────────────────────────────────
_supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

def sb_call(fn, retries=3, delay=2.0):
    global _supabase
    for attempt in range(1, retries + 1):
        try:
            return fn()
        except Exception as e:
            log.warning("Supabase call failed (attempt %d/%d): %s", attempt, retries, e)
            if attempt < retries:
                time.sleep(delay * attempt)
                _supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
            else:
                raise


def fetch_all(query_fn, page_size=1000):
    """Paginate through a Supabase query and return all rows."""
    rows, offset = [], 0
    while True:
        chunk = sb_call(lambda o=offset: query_fn(o).range(o, o + page_size - 1).execute())
        batch = chunk.data or []
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


# ── Main recalculation ─────────────────────────────────────────────
def recalculate(date_from: str = None, date_to: str = None, force: bool = False):
    sb = _supabase

    log.info("=" * 60)
    log.info("Attendance Recalculation Script")
    log.info("Date range: %s  to  %s", date_from or "beginning", date_to or "today")
    log.info("Force-overwrite manual entries: %s", force)
    log.info("=" * 60)

    # ── 1. Fetch ALL employees with their shift info ───────────────
    log.info("Fetching all employees and their shifts ...")
    emp_rows = fetch_all(
        lambda o: sb.table("employees")
            .select("id, biometric_id, shifts(name, start_time, end_time, crosses_midnight)")
            .order("biometric_id")
    )

    emp_map: dict   = {}   # bio -> UUID
    shift_map: dict = {}   # bio -> {name, start_time, end_time, crosses_midnight}

    for row in emp_rows:
        bio = str(row["biometric_id"])
        emp_map[bio] = row["id"]
        if row.get("shifts"):
            shift_map[bio] = {
                "name"             : row["shifts"].get("name", ""),
                "start_time"       : row["shifts"]["start_time"],
                "end_time"         : row["shifts"]["end_time"],
                "crosses_midnight" : row["shifts"].get("crosses_midnight", False),
            }

    log.info("Found %d employees, %d with shifts assigned.", len(emp_map), len(shift_map))

    # ── 1b. Fetch shift overrides ──────────────────────────────────
    log.info("Fetching shift overrides ...")
    def overrides_query(offset):
        q = sb.table("employee_shift_overrides").select("employee_id, override_date, shift_id, shifts(name, start_time, end_time, crosses_midnight)")
        if date_from:
            q = q.gte("override_date", date_from)
        if date_to:
            q = q.lte("override_date", date_to)
        return q.order("override_date")
    
    override_rows = fetch_all(overrides_query)
    override_map: dict = {} # (bio, date_str) -> shift_info
    rev_emp_map = {v: k for k, v in emp_map.items()}
    for row in override_rows:
        bio = rev_emp_map.get(row["employee_id"])
        date_str = row["override_date"]
        if bio and row.get("shifts"):
            override_map[(bio, date_str)] = {
                "name"             : row["shifts"].get("name", ""),
                "start_time"       : row["shifts"]["start_time"],
                "end_time"         : row["shifts"]["end_time"],
                "crosses_midnight" : row["shifts"].get("crosses_midnight", False),
            }
    
    log.info("Found %d shift override(s).", len(override_map))

    # ── 2. Fetch existing attendance_daily rows to find manual entries ─
    log.info("Fetching existing attendance_daily rows (to detect manual entries) ...")

    def existing_query(offset):
        q = sb.table("attendance_daily").select("biometric_id, attendance_date, manual_reason")
        if date_from:
            q = q.gte("attendance_date", date_from)
        if date_to:
            q = q.lte("attendance_date", date_to)
        return q.order("attendance_date")

    existing_rows = fetch_all(existing_query)
    # Build set of (bio, date) keys that have a manual_reason
    manual_keys: set = set()
    for row in existing_rows:
        if row.get("manual_reason"):
            manual_keys.add((str(row["biometric_id"]), row["attendance_date"]))
    log.info("Found %d rows with manual entries (will %s).",
             len(manual_keys), "OVERWRITE (--force)" if force else "SKIP")

    # ── 3. Fetch ALL raw punch logs in date range ──────────────────
    log.info("Fetching attendance_logs ...")

    def punch_query(offset):
        q = sb.table("attendance_logs").select("biometric_id, punch_time").order("punch_time")
        if date_from:
            q = q.gte("punch_time", date_from + "T00:00:00+05:30")
        if date_to:
            q = q.lte("punch_time", date_to + "T23:59:59+05:30")
        return q

    all_punches = fetch_all(punch_query)
    log.info("Fetched %d punch record(s).", len(all_punches))

    if not all_punches:
        log.info("No punch records found in the given range. Exiting.")
        return

    # ── 4. Group punches by (bio_id, date) ────────────────────────
    grouped = {}
    for row in all_punches:
        bio  = str(row["biometric_id"])
        date = row["punch_time"][:10]   # YYYY-MM-DD
        key  = (bio, date)
        grouped.setdefault(key, []).append(row["punch_time"])

    for key in grouped:
        grouped[key].sort()

    log.info("Found %d unique (employee, date) combinations to process.", len(grouped))

    # ── 5. Recompute and upsert each row ──────────────────────────
    success = errors = skipped = skipped_manual = 0
    total   = len(grouped)

    for i, ((bio_id, date_str), punches) in enumerate(sorted(grouped.items()), 1):
        emp_id = emp_map.get(bio_id)
        if not emp_id:
            log.warning("[%d/%d]  Bio %-6s  %s  -- no employee found, skipping.", i, total, bio_id, date_str)
            skipped += 1
            continue

        # Skip manual entries unless --force
        if not force and (bio_id, date_str) in manual_keys:
            log.info("[%d/%d]  Bio %-6s  %s  -- manual entry, SKIPPING (use --force to override).",
                     i, total, bio_id, date_str)
            skipped_manual += 1
            continue

        shift_info = override_map.get((bio_id, date_str)) or shift_map.get(bio_id, {})
        summary = compute_day(
            punches,
            shift_start            = shift_info.get("start_time"),
            shift_end              = shift_info.get("end_time"),
            shift_crosses_midnight = shift_info.get("crosses_midnight", False),
            shift_name             = shift_info.get("name"),
        )

        try:
            sb_call(lambda s=summary, b=bio_id, d=date_str, e=emp_id: (
                sb.table("attendance_daily")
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
                        # Note: manual_reason is NOT included here,
                        # so existing manual_reason values are preserved
                    },
                    on_conflict="biometric_id,attendance_date",
                )
                .execute()
            ))
            log.info(
                "[%d/%d]  Bio %-6s  %s  ->  %-8s  gross=%.2fh  normal=%.2fh  OT=%.2fh  (%d punches)",
                i, total, bio_id, date_str, summary["status"],
                summary["total_hours"], summary["normal_hours"], summary["ot_hours"], len(punches),
            )
            success += 1
        except Exception as e:
            log.error("[%d/%d]  Bio %-6s  %s  ERROR: %s", i, total, bio_id, date_str, e)
            errors += 1

        # Pace the requests to avoid HTTP/2 stream exhaustion
        time.sleep(0.08)

    log.info("=" * 60)
    log.info("Done.  Success: %d  |  Skipped (no emp): %d  |  Skipped (manual): %d  |  Errors: %d",
             success, skipped, skipped_manual, errors)
    log.info("=" * 60)


# ── Entry point ────────────────────────────────────────────────────
if __name__ == "__main__":
    args      = [a for a in sys.argv[1:] if not a.startswith("--")]
    force     = "--force" in sys.argv
    date_from = args[0] if len(args) >= 1 else None
    date_to   = args[1] if len(args) >= 2 else None

    # Validate date format
    for label, val in [("date_from", date_from), ("date_to", date_to)]:
        if val:
            try:
                datetime.strptime(val, "%Y-%m-%d")
            except ValueError:
                print(f"ERROR: {label} '{val}' is not in YYYY-MM-DD format.")
                sys.exit(1)

    recalculate(date_from, date_to)
