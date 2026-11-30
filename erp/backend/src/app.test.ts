import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "@prisma/client";
import { createApp } from "./app";

function createTestPrisma(): PrismaClient {
  return {
    $disconnect: async () => {},
    productionReport: { findMany: async () => [] },
    userApproval: { findMany: async () => [] },
  } as unknown as PrismaClient;
}

test("health endpoint reports the API as available", async () => {
  const app = await createApp(createTestPrisma());
  const response = await app.inject({ method: "GET", url: "/health" });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
  await app.close();
});

test("Excel export returns an XLSX attachment", async () => {
  const app = await createApp(createTestPrisma());
  const response = await app.inject({ method: "GET", url: "/export-excel" });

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
  const app = await createApp(createTestPrisma());
  const response = await app.inject({
    method: "POST",
    url: "/notify-manual-attendance",
    payload: { employee_name: "Test Employee" },
  });

  assert.equal(response.statusCode, 400);
  await app.close();
});
