import cors from "@fastify/cors";
import ExcelJS from "exceljs";
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import type { PrismaClient } from "@prisma/client";

type ManualAttendancePayload = {
  employee_name: string;
  date: string;
  start_time: string;
  end_time: string;
  duration: number | string;
  reason: string;
};

type AppConfig = {
  telegramBotToken?: string;
  companyName?: string;
  companyPortalUrl?: string;
  adminEmail?: string;
};

type VerifyAccessToken = (token: string) => Promise<string | null>;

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

    const verifiedEmail = await verifyAccessToken(token);
    const email = verifiedEmail?.trim().toLowerCase();
    if (!email) {
      return reply.code(401).send({ error: "Invalid or expired access token" });
    }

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
  app.addHook("onClose", async () => {
    await prisma.$disconnect();
  });

  app.get("/health", async () => ({ status: "ok" }));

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
