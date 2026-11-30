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
  onReportCreate?: (data: Prisma.ProductionReportUncheckedCreateInput) => void;
  onReportUpdate?: (args: Prisma.ProductionReportUpdateArgs) => void;
  existingActualProduction?: number;
  wipRowsUpdated?: number;
  onWipMutation?: (query: string, values: unknown[]) => void;
  onDelete?: (id: string | undefined) => void;
};

function createTestPrisma(options: TestPrismaOptions = {}): PrismaClient {
  const approval = options.approval ?? { isApproved: true, role: "production" };
  const transaction = {
    productionReport: {
      create: async ({ data }: Prisma.ProductionReportCreateArgs) => {
        options.onReportCreate?.(data as Prisma.ProductionReportUncheckedCreateInput);
        return options.reports?.[0];
      },
      findUnique: async () => options.existingActualProduction === undefined
        ? null
        : { actualProduction: options.existingActualProduction },
      update: async (args: Prisma.ProductionReportUpdateArgs) => {
        options.onReportUpdate?.(args);
        return options.reports?.[0];
      },
    },
    $executeRaw: async (query: TemplateStringsArray, ...values: unknown[]) => {
      options.onWipMutation?.(query.join("?"), values);
      return options.wipRowsUpdated ?? 0;
    },
  };
  return {
    $disconnect: async () => {},
    $transaction: async (
      callback: (transaction: Prisma.TransactionClient) => Promise<unknown>,
    ) => callback(transaction as unknown as Prisma.TransactionClient),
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

const verifyTestAccessToken = async (token: string) =>
  token === "valid-token"
    ? { id: "5ee49c68-4f96-48a5-b591-7ccf13020b60", email: "operator@example.com" }
    : null;

function makeReport(overrides: Record<string, unknown> = {}) {
  return {
    id: "2f1d8f78-c66f-4e31-a8f1-0f65b7cc8e37",
    date: new Date("2026-12-01T00:00:00.000Z"),
    shift: "1st",
    machineNo: "M1",
    operatorName: "Operator",
    partNo: "PART-1",
    barcode: "BARCODE-1",
    prodPerHr: 100,
    actualProduction: 120,
    availableHours: 8,
    whyReason: null,
    rejection: 0,
    endPieces: 0,
    outputHours: 1.2,
    utilization: 15,
    machineStatus: null,
    remarks: "Example",
    absentOperators: [],
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    userId: "5ee49c68-4f96-48a5-b591-7ccf13020b60",
    ...overrides,
  };
}

const productionReportPayload = {
  date: "2026-12-01",
  shift: "1st",
  machine_no: "M1",
  operator_name: "Operator",
  part_no: "PART-1",
  barcode: "BARCODE-1",
  prod_per_hr: 100,
  actual_production: 120,
  available_hours: 8,
  why_reason: null,
  rejection: 0,
  end_pieces: 0,
  output_hours: 1.2,
  utilization: 15,
  machine_status: null,
  remarks: "Example",
  absent_operators: [],
};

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
    machineNo: "M7",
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
    machine_no: "M7",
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

test("production report creation saves the report and primary WIP in one transaction", async () => {
  let createdData: Prisma.ProductionReportUncheckedCreateInput | undefined;
  const wipMutations: Array<{ query: string; values: unknown[] }> = [];
  const report = makeReport();
  const app = await createApp(
    createTestPrisma({
      reports: [report],
      onReportCreate: (data) => { createdData = data; },
      onWipMutation: (query, values) => wipMutations.push({ query, values }),
    }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "POST",
    url: "/production-reports",
    headers: { authorization: "Bearer valid-token" },
    payload: productionReportPayload,
  });

  assert.equal(response.statusCode, 201);
  assert.equal(createdData?.machineNo, "M1");
  assert.equal(createdData?.userId, "5ee49c68-4f96-48a5-b591-7ccf13020b60");
  assert.equal(wipMutations.length, 1);
  assert.match(wipMutations[0].query, /INSERT INTO public\.wip_production_queue/);
  assert.ok(wipMutations[0].values.includes(120));
  assert.equal(response.json().user_id, createdData?.userId);
  await app.close();
});

test("production report update adjusts primary WIP using the stored production quantity", async () => {
  let updatedData: Prisma.ProductionReportUpdateArgs["data"] | undefined;
  const wipMutations: Array<{ query: string; values: unknown[] }> = [];
  const report = makeReport({ actualProduction: 125 });
  const app = await createApp(
    createTestPrisma({
      reports: [report],
      existingActualProduction: 100,
      wipRowsUpdated: 1,
      onReportUpdate: (args) => { updatedData = args.data; },
      onWipMutation: (query, values) => wipMutations.push({ query, values }),
    }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "PUT",
    url: `/production-reports/${report.id}`,
    headers: { authorization: "Bearer valid-token" },
    payload: { ...productionReportPayload, actual_production: 125 },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(updatedData?.actualProduction, 125);
  assert.equal(wipMutations.length, 1);
  assert.match(wipMutations[0].query, /UPDATE public\.wip_production_queue/);
  assert.ok(wipMutations[0].values.includes(25));
  await app.close();
});

test("production report update recreates a missing primary WIP entry", async () => {
  const wipMutations: Array<{ query: string; values: unknown[] }> = [];
  const report = makeReport({ actualProduction: 125 });
  const app = await createApp(
    createTestPrisma({
      reports: [report],
      existingActualProduction: 100,
      onWipMutation: (query, values) => wipMutations.push({ query, values }),
    }),
    verifyTestAccessToken,
  );
  const response = await app.inject({
    method: "PUT",
    url: `/production-reports/${report.id}`,
    headers: { authorization: "Bearer valid-token" },
    payload: { ...productionReportPayload, actual_production: 125 },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(wipMutations.length, 2);
  assert.match(wipMutations[0].query, /UPDATE public\.wip_production_queue/);
  assert.match(wipMutations[1].query, /INSERT INTO public\.wip_production_queue/);
  assert.ok(wipMutations[1].values.includes(125));
  await app.close();
});

test("production report update returns not found without mutating WIP", async () => {
  const app = await createApp(createTestPrisma(), verifyTestAccessToken);
  const response = await app.inject({
    method: "PUT",
    url: "/production-reports/2f1d8f78-c66f-4e31-a8f1-0f65b7cc8e37",
    headers: { authorization: "Bearer valid-token" },
    payload: productionReportPayload,
  });

  assert.equal(response.statusCode, 404);
  await app.close();
});

test("production report write rejects invalid calendar dates", async () => {
  const app = await createApp(createTestPrisma(), verifyTestAccessToken);
  const response = await app.inject({
    method: "POST",
    url: "/production-reports",
    headers: { authorization: "Bearer valid-token" },
    payload: { ...productionReportPayload, date: "2026-02-31" },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error, "Date must be a valid calendar date");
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
