const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export const OVERRIDE_ENV = "ALLOW_NON_LOCAL_DB";

export function isLocalDatabaseUrl(url: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Why this environment must not run tests or db scripts, or null if it may. `.env.local`
 * can point at production, so a local DATABASE_URL has to be set on purpose.
 * ALLOW_NON_LOCAL_DB=yes is the deliberate exception, for applying a migration to production.
 */
export function localDatabaseProblem(env: Record<string, string | undefined>): string | null {
  if (env[OVERRIDE_ENV] === "yes") return null;
  const url = env.DATABASE_URL;
  if (!url) return "DATABASE_URL is not set.";
  if (!isLocalDatabaseUrl(url)) {
    return `DATABASE_URL is not local. Set it to a local database, or set ${OVERRIDE_ENV}=yes if you mean it.`;
  }
  if (env.RESEND_API_KEY) return "RESEND_API_KEY is set, so email could reach real people. Run with RESEND_API_KEY= (empty).";
  return null;
}
