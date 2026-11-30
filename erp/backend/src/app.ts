import cors from "@fastify/cors";
import ExcelJS from "exceljs";
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import { Prisma, type PrismaClient } from "@prisma/client";

type ManualAttendancePayload = {
  employee_name: string;
  date: string;
  start_time: string;
  end_time: string;
  duration: number | string;
  reason: string;
};

type VerifiedUser = {
  id: string;
  email: string;
};

type ProductionReportPayload = {
  date: string;
  shift: "1st" | "2nd";
  machine_no: string;
  operator_name: string;
  part_no: string;
  barcode?: string | null;
  prod_per_hr: number;
  actual_production: number;
  available_hours: number;
  why_reason?: string | null;
  rejection?: number | null;
  end_pieces?: number | null;
  output_hours?: number | null;
  utilization?: number | null;
  machine_status?: string | null;
  remarks?: string | null;
  absent_operators?: string[];
};

type AppConfig = {
  telegramBotToken?: string;
  companyName?: string;
  companyPortalUrl?: string;
  adminEmail?: string;
};

type VerifyAccessToken = (token: string) => Promise<VerifiedUser | null>;

declare module "fastify" {
  interface FastifyRequest {
    authenticatedUser: VerifiedUser | null;
  }
}

type ProductionReportQuery = {
  date?: string;
  start_date?: string;
  end_date?: string;
  shift?: "1st" | "2nd";
  limit?: string;
};

const productionReportRoles = [
  "production",
  "material",
  "purchase",
  "accounts",
  "store",
  "quality",
  "hr",
  "dispatch",
  "npd",
] as const;

const productionReportQuerySchema = {
  type: "object",
  properties: {
    date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    start_date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    end_date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    shift: { type: "string", enum: ["1st", "2nd"] },
    limit: { type: "string", pattern: "^[1-9]\\d{0,3}$" },
  },
  additionalProperties: false,
} as const;

const productionReportBodySchema = {
  type: "object",
  required: [
    "date",
    "shift",
    "machine_no",
    "operator_name",
    "part_no",
    "prod_per_hr",
    "actual_production",
    "available_hours",
  ],
  properties: {
    date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    shift: { type: "string", enum: ["1st", "2nd"] },
    machine_no: { type: "string", minLength: 1 },
    operator_name: { type: "string", minLength: 1 },
    part_no: { type: "string", minLength: 1 },
    barcode: { anyOf: [{ type: "string" }, { type: "null" }] },
    prod_per_hr: { type: "integer" },
    actual_production: { type: "integer" },
    available_hours: { type: "number", minimum: 0, maximum: 12 },
    why_reason: { anyOf: [{ type: "string" }, { type: "null" }] },
    rejection: { anyOf: [{ type: "integer" }, { type: "null" }] },
    end_pieces: { anyOf: [{ type: "integer" }, { type: "null" }] },
    output_hours: { anyOf: [{ type: "number" }, { type: "null" }] },
    utilization: { anyOf: [{ type: "number" }, { type: "null" }] },
    machine_status: { anyOf: [{ type: "string" }, { type: "null" }] },
    remarks: { anyOf: [{ type: "string" }, { type: "null" }] },
    absent_operators: { type: "array", items: { type: "string" } },
  },
  additionalProperties: false,
} as const;

const productionReportIdSchema = {
  type: "object",
  required: ["id"],
  properties: {
    id: {
      type: "string",
      pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
    },
  },
} as const;

const manualAttendanceSchema = {
  type: "object",
  required: ["employee_name", "date", "start_time", "end_time", "duration", "reason"],
  properties: {
    employee_name: { type: "string", minLength: 1 },
    date: { type: "string", minLength: 1 },
    start_time: { type: "string", minLength: 1 },
    end_time: { type: "string", minLength: 1 },
    duration: { anyOf: [{ type: "number" }, { type: "string" }] },
    reason: { type: "string" },
  },
} as const;

function isTelegramSuccess(result: unknown): boolean {
  return (
    typeof result === "object" &&
    result !== null &&
    "ok" in result &&
    result.ok === true
  );
}

function requireRoles(
  prisma: PrismaClient,
  verifyAccessToken: VerifyAccessToken,
  adminEmail: string | undefined,
  allowedRoles: readonly string[],
) {
  const normalizedAdminEmail = adminEmail?.trim().toLowerCase();

  return async (request: FastifyRequest, reply: FastifyReply) => {
    const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.authorization ?? "");
    const token = bearer?.[1]?.trim();
    if (!token) {
      return reply.code(401).send({ error: "Authentication required" });
    }

    const verifiedUser = await verifyAccessToken(token);
    const email = verifiedUser?.email.trim().toLowerCase();
    if (!verifiedUser || !email || !verifiedUser.id) {
      return reply.code(401).send({ error: "Invalid or expired access token" });
    }
    request.authenticatedUser = verifiedUser;

    let role: string | null;
    if (normalizedAdminEmail && email === normalizedAdminEmail) {
      role = "admin";
    } else {
      const approval = await prisma.userApproval.findUnique({
        where: { email },
        select: { isApproved: true, role: true },
      });
      if (!approval?.isApproved) {
        return reply.code(403).send({ error: "Account is not approved" });
      }
      role = approval.role ?? "production";
    }

    if (role !== "admin" && !allowedRoles.includes(role)) {
      return reply.code(403).send({ error: "Insufficient role" });
    }
  };
}

function parseDatabaseDate(value: string): Date | null {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
    ? null
    : date;
}

function serializeProductionReport(
  report: Prisma.ProductionReportGetPayload<Record<string, never>>,
) {
  return {
    id: report.id,
    date: report.date.toISOString().slice(0, 10),
    shift: report.shift,
    machine_no: report.machineNo,
    operator_name: report.operatorName,
    part_no: report.partNo,
    barcode: report.barcode,
    prod_per_hr: report.prodPerHr,
    actual_production: report.actualProduction,
    available_hours: Number(report.availableHours),
    why_reason: report.whyReason,
    rejection: report.rejection,
    end_pieces: report.endPieces,
    output_hours: report.outputHours === null ? null : Number(report.outputHours),
    utilization: report.utilization === null ? null : Number(report.utilization),
    machine_status: report.machineStatus,
    remarks: report.remarks,
    absent_operators: report.absentOperators,
    created_at: report.createdAt?.toISOString() ?? null,
    user_id: report.userId,
  };
}

function toProductionReportData(
  payload: ProductionReportPayload,
  userId: string,
  date: Date,
): Prisma.ProductionReportUncheckedCreateInput {
  return {
    date,
    shift: payload.shift,
    machineNo: payload.machine_no,
    operatorName: payload.operator_name,
    partNo: payload.part_no,
    barcode: payload.barcode ?? null,
    prodPerHr: payload.prod_per_hr,
    actualProduction: payload.actual_production,
    availableHours: payload.available_hours,
    whyReason: payload.why_reason ?? null,
    rejection: payload.rejection ?? 0,
    endPieces: payload.end_pieces ?? 0,
    outputHours: payload.output_hours ?? null,
    utilization: payload.utilization ?? null,
    machineStatus: payload.machine_status ?? null,
    remarks: payload.remarks ?? null,
    absentOperators: payload.absent_operators ?? [],
    userId,
  };
}

async function insertPrimaryWip(
  transaction: Prisma.TransactionClient,
  reportId: string,
  data: Prisma.ProductionReportUncheckedCreateInput,
  availableQty: number,
): Promise<void> {
  if (availableQty <= 0) return;

  await transaction.$executeRaw`
    INSERT INTO public.wip_production_queue
      (source_production_report_id, date, shift, part_no, barcode, available_qty, stage)
    VALUES
      (${reportId}::uuid, ${data.date}::date, ${data.shift}, ${data.partNo},
       ${data.barcode}, ${availableQty}, 'Primary')
  `;
}

async function syncPrimaryWip(
  transaction: Prisma.TransactionClient,
  reportId: string,
  data: Prisma.ProductionReportUncheckedCreateInput,
  quantityDelta: number,
  newAvailableQty: number,
): Promise<void> {
  const updatedRows = await transaction.$executeRaw`
    UPDATE public.wip_production_queue
    SET available_qty = available_qty + ${quantityDelta},
        date = ${data.date}::date,
        shift = ${data.shift},
        part_no = ${data.partNo},
        barcode = ${data.barcode},
        stage = 'Primary'
    WHERE source_production_report_id = ${reportId}::uuid
  `;

  if (updatedRows === 0) {
    await insertPrimaryWip(transaction, reportId, data, newAvailableQty);
  }
}

export async function createApp(
  prisma: PrismaClient,
  verifyAccessToken: VerifyAccessToken,
  config: AppConfig = {},
): Promise<FastifyInstance> {
  const app = Fastify({ logger: true });
  const telegramBotToken = config.telegramBotToken ?? process.env.TELEGRAM_BOT_TOKEN;
  const companyName = config.companyName ?? process.env.COMPANY_NAME ?? "COMPANY NAME";
  const companyPortalUrl = config.companyPortalUrl ?? process.env.COMPANY_PORTAL_URL;
  const adminEmail = (config.adminEmail ?? process.env.ADMIN_EMAIL)?.trim().toLowerCase();

  await app.register(cors, { origin: true });
  app.decorateRequest("authenticatedUser", null);
  app.addHook("onClose", async () => {
    await prisma.$disconnect();
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.get<{ Querystring: ProductionReportQuery }>(
    "/production-reports",
    {
      schema: { querystring: productionReportQuerySchema },
      preHandler: requireRoles(
        prisma,
        verifyAccessToken,
        adminEmail,
        productionReportRoles,
      ),
    },
    async (request, reply) => {
      const { date, start_date: startDate, end_date: endDate, shift, limit } = request.query;
      if (date && (startDate || endDate)) {
        return reply.code(400).send({ error: "Use date or a date range, not both" });
      }

      const from = date ?? startDate;
      const to = date ?? endDate;
      const fromDate = from ? parseDatabaseDate(from) : undefined;
      const toDate = to ? parseDatabaseDate(to) : undefined;
      if ((from && !fromDate) || (to && !toDate)) {
        return reply.code(400).send({ error: "Date must be a valid calendar date" });
      }

      const take = limit ? Number(limit) : undefined;
      if (take !== undefined && take > 5000) {
        return reply.code(400).send({ error: "Limit cannot exceed 5000" });
      }

      const where: Prisma.ProductionReportWhereInput = {};
      if (fromDate || toDate) {
        where.date = {
          ...(fromDate ? { gte: fromDate } : {}),
          ...(toDate ? { lte: toDate } : {}),
        };
      }
      if (shift) where.shift = shift;

      const reports = await prisma.productionReport.findMany({
        where,
        orderBy: { createdAt: "desc" },
        ...(take ? { take } : {}),
      });
      return reports.map(serializeProductionReport);
    },
  );

  app.post<{ Body: ProductionReportPayload }>(
    "/production-reports",
    {
      schema: { body: productionReportBodySchema },
      preHandler: requireRoles(prisma, verifyAccessToken, adminEmail, ["production"]),
    },
    async (request, reply) => {
      const userId = request.authenticatedUser?.id;
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }

      const reportDate = parseDatabaseDate(request.body.date);
      if (!reportDate) {
        return reply.code(400).send({ error: "Date must be a valid calendar date" });
      }

      const data = toProductionReportData(request.body, userId, reportDate);
      const report = await prisma.$transaction(async (transaction) => {
        const created = await transaction.productionReport.create({ data });
        await insertPrimaryWip(
          transaction,
          created.id,
          data,
          Math.max(0, created.actualProduction),
        );
        return created;
      });

      return reply.code(201).send(serializeProductionReport(report));
    },
  );

  app.put<{ Params: { id: string }; Body: ProductionReportPayload }>(
    "/production-reports/:id",
    {
      schema: { params: productionReportIdSchema, body: productionReportBodySchema },
      preHandler: requireRoles(prisma, verifyAccessToken, adminEmail, ["production"]),
    },
    async (request, reply) => {
      const userId = request.authenticatedUser?.id;
      if (!userId) {
        return reply.code(401).send({ error: "Authentication required" });
      }

      const reportDate = parseDatabaseDate(request.body.date);
      if (!reportDate) {
        return reply.code(400).send({ error: "Date must be a valid calendar date" });
      }

      const data = toProductionReportData(request.body, userId, reportDate);
      try {
        const updated = await prisma.$transaction(async (transaction) => {
          const current = await transaction.productionReport.findUnique({
            where: { id: request.params.id },
            select: { actualProduction: true },
          });
          if (!current) return null;

          const report = await transaction.productionReport.update({
            where: { id: request.params.id },
            data,
          });
          const oldAvailableQty = Math.max(0, current.actualProduction);
          const newAvailableQty = Math.max(0, report.actualProduction);
          await syncPrimaryWip(
            transaction,
            report.id,
            data,
            newAvailableQty - oldAvailableQty,
            newAvailableQty,
          );
          return report;
        });

        if (!updated) {
          return reply.code(404).send({ error: "Production report not found" });
        }
        return serializeProductionReport(updated);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
          return reply.code(404).send({ error: "Production report not found" });
        }
        throw error;
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/production-reports/:id",
    {
      schema: { params: productionReportIdSchema },
      preHandler: requireRoles(prisma, verifyAccessToken, adminEmail, ["production"]),
    },
    async (request, reply) => {
      try {
        await prisma.productionReport.delete({ where: { id: request.params.id } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
          return reply.code(404).send({ error: "Production report not found" });
        }
        throw error;
      }
      return reply.code(204).send();
    },
  );

  app.get(
    "/export-excel",
    { preHandler: requireRoles(prisma, verifyAccessToken, adminEmail, ["production"]) },
    async (_request, reply) => {
      const data = await prisma.productionReport.findMany({
        orderBy: { createdAt: "desc" },
      });

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Daily Production Report");
      const headerStyle: Partial<ExcelJS.Style> = {
        font: { bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F81BD" } },
        alignment: { horizontal: "center" },
      };

      worksheet.mergeCells("A1:O2");
      const titleCell = worksheet.getCell("A1");
      titleCell.value = `${companyName} - DAILY PRODUCTION REPORT`;
      titleCell.font = { size: 16, bold: true };
      titleCell.alignment = { horizontal: "center", vertical: "middle" };

      worksheet.columns = [
        { header: "Date", key: "date", width: 12 },
        { header: "Shift", key: "shift", width: 8 },
        { header: "Machine", key: "machine_no", width: 10 },
        { header: "Operator", key: "operator_name", width: 20 },
        { header: "Part No", key: "part_no", width: 15 },
        { header: "Barcode", key: "barcode", width: 20 },
        { header: "Prod/Hr", key: "prod_per_hr", width: 10 },
        { header: "Actual Prod", key: "actual_production", width: 12 },
        { header: "Avail Hrs", key: "available_hours", width: 10 },
        { header: "Rec. Rej", key: "rejection", width: 10 },
        { header: "End Pcs", key: "end_pieces", width: 10 },
        { header: "Output Hrs", key: "output_hours", width: 12 },
        { header: "Util %", key: "utilization", width: 10 },
        { header: "Why Reason", key: "why_reason", width: 18 },
        { header: "Remarks", key: "remarks", width: 25 },
      ];

      worksheet.getRow(3).eachCell((cell) => {
        cell.style = headerStyle;
      });

      let totalProdHr = 0;
      let totalActual = 0;
      let totalOutputHrs = 0;
      let totalUtil = 0;

      for (const item of data) {
        worksheet.addRow({
          date: item.date,
          shift: item.shift,
          machine_no: item.machineNo,
          operator_name: item.operatorName,
          part_no: item.partNo,
          barcode: item.barcode,
          prod_per_hr: item.prodPerHr,
          actual_production: item.actualProduction,
          available_hours: Number(item.availableHours),
          rejection: item.rejection,
          end_pieces: item.endPieces,
          output_hours: item.outputHours === null ? null : Number(item.outputHours),
          utilization: item.utilization === null ? null : Number(item.utilization),
          why_reason: item.whyReason ?? "",
          remarks: item.remarks ?? "",
        });

        totalProdHr += item.prodPerHr;
        totalActual += item.actualProduction;
        totalOutputHrs += item.outputHours === null ? 0 : Number(item.outputHours);
        totalUtil += item.utilization === null ? 0 : Number(item.utilization);
      }

      const totalRows = data.length > 0 ? data.length : 1;
      const summaryRow = worksheet.addRow({
        operator_name: "TOTALS / AVG",
        prod_per_hr: totalProdHr,
        actual_production: totalActual,
        output_hours: (totalOutputHrs / totalRows).toFixed(2),
        utilization: (totalUtil / totalRows).toFixed(2),
      });
      summaryRow.font = { bold: true };
      summaryRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFD9D9D9" },
      };

      worksheet.addRow([]);
      worksheet.addRow(["Absent Operators:"]);
      if (data[0]?.absentOperators.length) {
        worksheet.addRow([data[0].absentOperators.join(", ")]);
      }

      const buffer = await workbook.xlsx.writeBuffer();
      return reply
        .header(
          "Content-Type",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        .header("Content-Disposition", "attachment; filename=Daily_Production_Report.xlsx")
        .send(buffer);
    },
  );

  app.post<{ Body: ManualAttendancePayload }>(
    "/notify-manual-attendance",
    {
      schema: { body: manualAttendanceSchema },
      preHandler: requireRoles(prisma, verifyAccessToken, adminEmail, ["hr"]),
    },
    async (request, reply) => {
      const { employee_name, date, start_time, end_time, duration, reason } = request.body;
      const users = await prisma.userApproval.findMany({
        where: {
          telegramChatId: { not: null },
          OR: [
            { role: { in: ["hr", "admin"] } },
            ...(adminEmail ? [{ email: adminEmail }] : []),
          ],
        },
        select: { telegramChatId: true },
      });
      const chatIds = users
        .map(({ telegramChatId }) => telegramChatId)
        .filter((chatId): chatId is string => Boolean(chatId?.trim()));

      if (chatIds.length === 0) {
        return { message: "No Telegram Chat IDs found for HR or Admin" };
      }

      if (!telegramBotToken) {
        return reply
          .code(500)
          .send({ error: "Telegram Bot Token not configured on server" });
      }

      const message = `
⚠️ *Manual Attendance Update* ⚠️
*Employee:* ${employee_name}
*Date:* ${date}
*Time:* ${start_time} to ${end_time}
*Duration:* ${duration} hours
*Reason:* ${reason}
${companyPortalUrl ? `\n🔗 [View in HR Portal](${companyPortalUrl})` : ""}
        `.trim();

      const results = await Promise.all(
        chatIds.map(async (chatId) => {
          const response = await fetch(
            `https://api.telegram.org/bot${telegramBotToken}/sendMessage`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: chatId,
                text: message,
                parse_mode: "Markdown",
              }),
            },
          );
          const result: unknown = await response.json();
          return { ok: response.ok && isTelegramSuccess(result) };
        }),
      );

      if (results.some(({ ok }) => !ok)) {
        request.log.error("One or more Telegram notifications failed");
        return reply.code(502).send({ error: "One or more notifications failed" });
      }

      return { message: "Notifications sent", results };
    },
  );

  return app;
}
