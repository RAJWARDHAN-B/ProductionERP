import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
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

function requireEnvironmentValue(name: string, value: string | undefined): string {
  if (!value?.trim()) {
    throw new Error(`${name} is required`);
  }
  return value;
}

async function start(): Promise<void> {
  const port = readPort(process.env.PORT);
  const databaseUrl = requireDatabaseUrl(process.env.DATABASE_URL);
  const supabaseUrl = requireEnvironmentValue("SUPABASE_URL", process.env.SUPABASE_URL);
  const supabaseAnonKey = requireEnvironmentValue(
    "SUPABASE_ANON_KEY",
    process.env.SUPABASE_ANON_KEY,
  );
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  const verifyAccessToken = async (token: string) => {
    const { data, error } = await supabase.auth.getUser(token);
    if (error) {
      if (error.status === 400 || error.status === 401 || error.status === 403) {
        return null;
      }
      throw error;
    }
    const user = data.user;
    return user?.id && user.email ? { id: user.id, email: user.email } : null;
  };

  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const app = await createApp(prisma, verifyAccessToken);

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
