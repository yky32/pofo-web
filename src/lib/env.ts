export function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      !url.includes("your-project") &&
      key !== "your-anon-key" &&
      url.startsWith("http")
  );
}

export function isR2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME &&
      process.env.R2_ACCOUNT_ID !== "your-account-id"
  );
}

/**
 * Photographer product host (login, dashboard, galleries).
 * Prod: https://app.pofo.work
 */
export function getAppUrl() {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ??
    "http://localhost:3310"
  );
}

/**
 * Marketing / landing host.
 * Prod: https://www.pofo.work — falls back to app URL when unset (local).
 */
export function getMarketingUrl() {
  return (
    process.env.NEXT_PUBLIC_MARKETING_URL?.replace(/\/$/, "") ?? getAppUrl()
  );
}

/** Apex domain for optional {slug} studio subdomains, e.g. pofo.work */
export function getRootDomain() {
  return process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim() || null;
}

/** Absolute URL on the product host (safe from marketing pages). */
export function appHref(path: string) {
  const base = getAppUrl();
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base}${p}`;
}

/** Absolute URL on the marketing host. */
export function marketingHref(path: string = "/") {
  const base = getMarketingUrl();
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base}${p === "/" ? "" : p}` || base;
}
