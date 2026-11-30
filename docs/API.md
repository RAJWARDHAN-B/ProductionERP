# Current API reference

Implementation: [backend/src/app.ts](../erp/backend/src/app.ts).
Local base URL: `http://localhost:5000`; frontend setting: `VITE_API_URL`.
This documents current behavior, including limitations; it is not a proposed v2 API.

## Authentication

All routes except `GET /health` require:

```http
Authorization: Bearer <Supabase access token>
```

Tokens must verify against this deployment's Supabase project. Accounts must be
approved in `user_approvals`, unless their verified email matches `ADMIN_EMAIL`.
An approved `admin` role or the configured administrator passes every role guard.
Write bodies use `Content-Type: application/json`.

| Method | Path | Allowed roles excluding admin | Success |
|--------|------|-------------------------------|---------|
| GET | `/health` | Public | 200 JSON |
| GET | `/production-reports` | production, material, purchase, accounts, store, quality, hr, dispatch, npd | 200 array |
| POST | `/production-reports` | production | 201 report |
| PUT | `/production-reports/:id` | production | 200 report |
| DELETE | `/production-reports/:id` | production | 204, no body |
| GET | `/export-excel` | production | 200 XLSX attachment |
| POST | `/notify-manual-attendance` | hr | 200 JSON |

## Health

```http
GET /health
```

Returns `{"status":"ok"}`. This is a process liveness check only; it does not probe
the database, Supabase Auth, Telegram, or database migrations.

## List production reports

```http
GET /production-reports?start_date=2026-01-01&end_date=2026-01-31&shift=1st&limit=500
```

| Parameter | Meaning |
|-----------|---------|
| `date` | One valid calendar date, `YYYY-MM-DD` |
| `start_date` | Inclusive lower date bound |
| `end_date` | Inclusive upper date bound |
| `shift` | `1st` or `2nd` |
| `limit` | Positive integer, maximum 5000 |

Do not combine `date` with either range bound. One-sided ranges are supported.
Reports are ordered by `created_at` descending. Omitting `limit` returns all matches;
there is currently no cursor, page metadata, or total count. Reversed ranges are
not explicitly rejected and can return an empty array.

Response: an array of report objects with the fields below.

## Create or replace a production report

```http
POST /production-reports
PUT /production-reports/<report UUID>
```

Both use the same body schema. `PUT` is a full form submission, **not PATCH**;
omitted optional fields are defaulted/cleared, not preserved.

| Field | Type | Required/default |
|-------|------|------------------|
| `date` | `YYYY-MM-DD` string | Required valid date |
| `shift` | `1st` or `2nd` | Required |
| `machine_no` | Nonempty string | Required; e.g. `M1` |
| `operator_name` | Nonempty string | Required |
| `part_no` | Nonempty string | Required |
| `prod_per_hr` | Integer | Required |
| `actual_production` | Integer | Required |
| `available_hours` | Number, 0-12 | Required |
| `barcode` | String/null | Null |
| `why_reason` | String/null | Null |
| `rejection` | Integer/null | 0 |
| `end_pieces` | Integer/null | 0 |
| `output_hours` | Number/null | Null |
| `utilization` | Number/null | Null |
| `machine_status` | String/null | Null |
| `remarks` | String/null | Null |
| `absent_operators` | Array of strings | Empty array |

Example:

```json
{
  "date": "2026-12-01",
  "shift": "1st",
  "machine_no": "M1",
  "operator_name": "Example Operator",
  "part_no": "PART-1",
  "prod_per_hr": 100,
  "actual_production": 800,
  "available_hours": 8,
  "why_reason": "Scheduled 8-hour run",
  "output_hours": 8,
  "utilization": 100,
  "rejection": 2,
  "end_pieces": 0,
  "absent_operators": []
}
```

The response contains the same snake_case fields plus:

- `id`: report UUID.
- `created_at`: ISO timestamp or null.
- `user_id`: verified caller's Supabase user UUID, set by the server.

Do not send `user_id`; it is not part of the accepted write contract. Updates currently
replace this field with the updating user's ID, so it is not immutable creator metadata.
Date responses use `YYYY-MM-DD`; numeric fields are JSON numbers, not decimal strings.

Create inserts primary WIP when actual production is positive. Update applies
`max(0, new production) - max(0, stored production)` to linked WIP, updates its
metadata/stage, or creates a missing entry when production is positive. Report and
WIP mutations are inside one Prisma transaction; any query failure propagates.

### Known write limitations

- Database WIP DDL and constraints have not been verified from a deployed instance.
- No request idempotency, explicit concurrency control, or negative-WIP protection.
- Part/stage changes after downstream consumption are not guarded.
- The server accepts client-calculated output hours/utilization. Several form rules
  (stock availability, production rate limits, required reasons) are not enforced here.
- Integer quantity columns conflict with fractional weight entry in the form.
  Do not assume decimal quantities are supported because the UI has unit selectors.
- A transaction alone does not establish an end-to-end stock accounting invariant.

These are tracked in the [implementation plan](./plans/ERP_REFACTOR_PLAN.md).

## Delete a production report

```http
DELETE /production-reports/<report UUID>
```

Returns 204, or 404 for a missing report. IDs are validated as lowercase UUID strings.
The handler deletes only the production-report row. Cascades, restrictions, and any
WIP cleanup depend on database constraints that have not yet been baselined. Do not
rely on deletion as a supported stock reversal for already-consumed production.

## Excel export

```http
GET /export-excel
```

Returns all reports in an XLSX attachment named `Daily_Production_Report.xlsx`.
This endpoint has no date/shift filters. `COMPANY_NAME` controls its title.
Some screens also generate exports in the browser; this does not configure all templates.

## Manual attendance notification

```http
POST /notify-manual-attendance
```

```json
{
  "employee_name": "Example Employee",
  "date": "2026-12-01",
  "start_time": "09:00",
  "end_time": "18:00",
  "duration": 8,
  "reason": "Corrected missing punch"
}
```

All fields are required; `duration` accepts number or string. Sends Telegram messages
to configured HR/admin chat IDs. Requires `TELEGRAM_BOT_TOKEN` if recipients exist.
This route sends a notification; it does **not** save an attendance entry.

Success returns `{"message":"Notifications sent","results":[{"ok":true}]}` with
one result per recipient. With no recipients, it returns 200 with
`{"message":"No Telegram Chat IDs found for HR or Admin"}`.

## Errors and frontend handling

| Status | Current meaning |
|--------|-----------------|
| 400 | Request schema or calendar-date/filter validation failed |
| 401 | Missing/invalid token or verified identity |
| 403 | Unapproved account or insufficient role |
| 404 | Report does not exist |
| 500 | Unhandled dependency/database error, or Telegram token not configured |
| 502 | One or more Telegram sends failed |

Application validation/auth errors use `{"error":"..."}`. Fastify schema/default
errors may additionally include `statusCode`, `code`, and `message`. There is not yet a
uniform domain-error envelope.

The [frontend client](../erp/frontend/src/apiClient.js) throws for non-2xx responses,
uses a JSON `error` message when available, and treats 204 as no content. It reads a
session token for each request and refuses requests without a token or API base URL.
