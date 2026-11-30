import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "@prisma/client";
import { createApp } from "./app";

type TestApproval = {
  isApproved: boolean;
  role: string | null;
};

function createTestPrisma(
  approval: TestApproval = { isApproved: true, role: "production" },
): PrismaClient {
  return {
    $disconnect: async () => {},
    productionReport: { findMany: async () => [] },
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
    createTestPrisma({ isApproved: true, role: "production" }),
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
    createTestPrisma({ isApproved: false, role: "production" }),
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
    createTestPrisma({ isApproved: false, role: "production" }),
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
