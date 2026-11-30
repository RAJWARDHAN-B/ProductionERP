import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma, PrismaClient } from "@prisma/client";
import { createApp } from "./app";

type TestApproval = {
  isApproved: boolean;
  role: string | null;
};

type TestPrismaOptions = {
  approval?: TestApproval;
  reports?: unknown[];
  onReportQuery?: (query: Prisma.ProductionReportFindManyArgs) => void;
  onDelete?: (id: string | undefined) => void;
};

function createTestPrisma(options: TestPrismaOptions = {}): PrismaClient {
  const approval = options.approval ?? { isApproved: true, role: "production" };
  return {
    $disconnect: async () => {},
    productionReport: {
      findMany: async (query: Prisma.ProductionReportFindManyArgs) => {
        options.onReportQuery?.(query);
        return options.reports ?? [];
      },
      delete: async ({ where }: Prisma.ProductionReportDeleteArgs) => {
        options.onDelete?.(where.id);
        return { id: where.id };
      },
    },
    userApproval: {
      findMany: async () => [],
      findUnique: async () => approval,
    },
  } as unknown as PrismaClient;
}

const verifyTestAccessToken = async (token: string): Promise<string | null> =>
  token === "valid-token" ? "operator@example.com" : null;

test("health endpoint reports the API as available", async () => {
  const app = await createApp(createTestPrisma(), verifyTestAccessToken);
  const response = await app.inject({ method: "GET", url: "/health" });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
  await app.close();
});

test("CORS preflight permits the authorization header", async () => {
  const app = await createApp(createTestPrisma(), verifyTestAccessToken);
  const response = await app.inject({
    method: "OPTIONS",
    url: "/notify-manual-attendance",
    headers: {
      origin: "http://localhost:5173",
      "access-control-request-method": "POST",
      "access-control-request-headers": "authorization,content-type",
    },
  });

  assert.equal(response.statusCode, 204);
  assert.match(response.headers["access-control-allow-headers"] ?? "", /authorization/i);
  await app.close();
});

test("Excel export returns an XLSX attachment", async () => {
  const app = await createApp(createTestPrisma(), verifyTestAccessToken);
  const unauthorized = await app.inject({ method: "GET", url: "/export-excel" });
  assert.equal(unauthorized.statusCode, 401);

  const invalidToken = await app.inject({
    method: "GET",
    url: "/export-excel",
    headers: { authorization: "Bearer expired-token" },
  });
  assert.equal(invalidToken.statusCode, 401);

  const response = await app.inject({
    method: "GET",
    url: "/export-excel",
    headers: { authorization: "Bearer valid-token" },
  });

  assert.equal(response.statusCode, 200);
  assert.match(
    response.headers["content-type"] ?? "",
    /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/,
  );
  assert.match(response.headers["content-disposition"] ?? "", /Daily_Production_Report\.xlsx/);
  assert.ok(response.rawPayload.length > 0);
  await app.close();
});

test("production report list applies date, shift, and limit filters", async () => {
  let capturedQuery: Prisma.ProductionReportFindManyArgs | undefined;
  const app = await createApp(
    createTestPrisma({ onReportQuery: (query) => { capturedQuery = query; } }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "GET",
    url: "/production-reports?start_date=2026-01-01&end_date=2026-01-31&shift=1st&limit=1500",
    headers: { authorization: "Bearer valid-token" },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(capturedQuery?.where, {
    date: {
      gte: new Date("2026-01-01T00:00:00.000Z"),
      lte: new Date("2026-01-31T00:00:00.000Z"),
    },
    shift: "1st",
  });
  assert.equal(capturedQuery?.take, 1500);
  await app.close();
});

test("production report list serializes database columns for existing clients", async () => {
  const report = {
    id: "2f1d8f78-c66f-4e31-a8f1-0f65b7cc8e37",
    date: new Date("2026-12-01T00:00:00.000Z"),
    shift: "1st",
    machineNo: 7,
    operatorName: "Operator",
    partNo: "PART-1",
    barcode: null,
    prodPerHr: 100,
    actualProduction: 800,
    availableHours: 8,
    whyReason: null,
    rejection: 2,
    endPieces: 0,
    outputHours: 8,
    utilization: 100,
    machineStatus: "Running",
    remarks: "Example",
    absentOperators: [],
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    userId: "5ee49c68-4f96-48a5-b591-7ccf13020b60",
  };
  const app = await createApp(
    createTestPrisma({ reports: [report] }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "GET",
    url: "/production-reports?date=2026-12-01",
    headers: { authorization: "Bearer valid-token" },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), [{
    id: report.id,
    date: "2026-12-01",
    shift: "1st",
    machine_no: 7,
    operator_name: "Operator",
    part_no: "PART-1",
    barcode: null,
    prod_per_hr: 100,
    actual_production: 800,
    available_hours: 8,
    why_reason: null,
    rejection: 2,
    end_pieces: 0,
    output_hours: 8,
    utilization: 100,
    machine_status: "Running",
    remarks: "Example",
    absent_operators: [],
    created_at: "2026-12-01T10:00:00.000Z",
    user_id: report.userId,
  }]);
  await app.close();
});

test("production report list rejects invalid dates and excessive limits", async () => {
  const app = await createApp(createTestPrisma(), verifyTestAccessToken);
  const headers = { authorization: "Bearer valid-token" };
  const invalidDate = await app.inject({
    method: "GET",
    url: "/production-reports?date=2026-02-31",
    headers,
  });
  const excessiveLimit = await app.inject({
    method: "GET",
    url: "/production-reports?limit=6000",
    headers,
  });

  assert.equal(invalidDate.statusCode, 400);
  assert.equal(excessiveLimit.statusCode, 400);
  await app.close();
});

test("production report deletion requires a production or admin role", async () => {
  let deletedId;
  const reportId = "2f1d8f78-c66f-4e31-a8f1-0f65b7cc8e37";
  const app = await createApp(
    createTestPrisma({ onDelete: (id) => { deletedId = id; } }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "DELETE",
    url: `/production-reports/${reportId}`,
    headers: { authorization: "Bearer valid-token" },
  });

  assert.equal(response.statusCode, 204);
  assert.equal(deletedId, reportId);
  await app.close();
});

test("manual attendance notifications reject incomplete payloads", async () => {
  const app = await createApp(createTestPrisma(), verifyTestAccessToken);
  const response = await app.inject({
    method: "POST",
    url: "/notify-manual-attendance",
    payload: { employee_name: "Test Employee" },
  });

  assert.equal(response.statusCode, 400);
  await app.close();
});

test("manual attendance notifications require an HR or admin role", async () => {
  const app = await createApp(
    createTestPrisma({ approval: { isApproved: true, role: "production" } }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "POST",
    url: "/notify-manual-attendance",
    headers: { authorization: "Bearer valid-token" },
    payload: {
      employee_name: "Test Employee",
      date: "2026-12-01",
      start_time: "09:00",
      end_time: "18:00",
      duration: 8,
      reason: "Mispunch",
    },
  });

  assert.equal(response.statusCode, 403);
  await app.close();
});

test("configured administrator can access protected API routes", async () => {
  const app = await createApp(
    createTestPrisma({ approval: { isApproved: false, role: "production" } }),
    verifyTestAccessToken,
    { adminEmail: "operator@example.com" },
  );
  const response = await app.inject({
    method: "GET",
    url: "/export-excel",
    headers: { authorization: "Bearer valid-token" },
  });

  assert.equal(response.statusCode, 200);
  await app.close();
});

test("unapproved users cannot access protected API routes", async () => {
  const app = await createApp(
    createTestPrisma({ approval: { isApproved: false, role: "production" } }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "GET",
    url: "/export-excel",
    headers: { authorization: "Bearer valid-token" },
  });

  assert.equal(response.statusCode, 403);
  await app.close();
});
