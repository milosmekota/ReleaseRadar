import { z } from "zod";

const LOCAL_DEV_APP_URL = "http://localhost:3000";
const LOCAL_DEV_APP_SECRET = "release_radar_local_dev_secret_please_replace_in_production";

const appEnvSchema = z.object({
  APP_URL: z.string().url(),
  APP_SECRET: z.string().min(32, "APP_SECRET musi mit aspon 32 znaku.")
});

const googleEnvSchema = appEnvSchema.extend({
  GOOGLE_CLIENT_ID: z.string().min(1, "GOOGLE_CLIENT_ID chybi."),
  GOOGLE_CLIENT_SECRET: z.string().min(1, "GOOGLE_CLIENT_SECRET chybi.")
});

let cachedAppEnv: z.infer<typeof appEnvSchema> | null = null;
let cachedGoogleEnv: z.infer<typeof googleEnvSchema> | null = null;

function getDefaultAppUrl(appUrl?: string) {
  if (process.env.APP_URL) {
    return process.env.APP_URL;
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  return appUrl ?? (process.env.NODE_ENV === "production" ? undefined : LOCAL_DEV_APP_URL);
}

function getDefaultAppSecret() {
  return process.env.APP_SECRET ?? (process.env.NODE_ENV === "production" ? undefined : LOCAL_DEV_APP_SECRET);
}

export function formatEnvError(error: unknown) {
  if (error instanceof z.ZodError) {
    return error.issues
      .map((issue) => {
        const key = issue.path.join(".") || "ENV";
        const message =
          issue.code === "invalid_type" && "expected" in issue && issue.expected === "string"
            ? "chybi"
            : issue.message;

        return `${key}: ${message}`;
      })
      .join(" ");
  }

  return error instanceof Error ? error.message : "Konfigurace aplikace neni spravne nastavena.";
}

export function getAppEnv(options?: { appUrl?: string }) {
  if (cachedAppEnv && !options?.appUrl) {
    return cachedAppEnv;
  }

  const parsed = appEnvSchema.parse({
    APP_URL: getDefaultAppUrl(options?.appUrl),
    APP_SECRET: getDefaultAppSecret()
  });

  if (!options?.appUrl) {
    cachedAppEnv = parsed;
  }

  return parsed;
}

export function getGoogleEnv() {
  if (cachedGoogleEnv) {
    return cachedGoogleEnv;
  }

  cachedGoogleEnv = googleEnvSchema.parse({
    ...getAppEnv(),
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET
  });

  return cachedGoogleEnv;
}

export function getGoogleConfigStatus() {
  const missing = [];

  if (!process.env.GOOGLE_CLIENT_ID) {
    missing.push("GOOGLE_CLIENT_ID");
  }

  if (!process.env.GOOGLE_CLIENT_SECRET) {
    missing.push("GOOGLE_CLIENT_SECRET");
  }

  const appUrl = getAppEnv().APP_URL;

  return {
    configured: missing.length === 0,
    missing,
    appUrl,
    redirectUri: `${appUrl}/api/auth/google/callback`
  };
}
