import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createApp } from "./app";

function readPort(value: string | undefined): number {
  const port = Number(value ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }
  return port;
}

function requireDatabaseUrl(value: string | undefined): string {
  if (!value) {
    throw new Error("DATABASE_URL is required");
  }

  const databaseUrl = new URL(value);
  if (databaseUrl.protocol !== "postgres:" && databaseUrl.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use the postgres or postgresql protocol");
  }
  return value;
}

async function start(): Promise<void> {
  const port = readPort(process.env.PORT);
  const databaseUrl = requireDatabaseUrl(process.env.DATABASE_URL);
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const app = await createApp(prisma);

  try {
    await app.listen({ port, host: "0.0.0.0" });
  } catch (error) {
    app.log.error(error);
    await app.close();
    process.exitCode = 1;
  }
}

start().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
