import { RESERVED_SLUGS } from "@/lib/slug";

export type HostContext =
  | { kind: "marketing" }
  | { kind: "app" }
  | { kind: "studio"; slug: string }
  | { kind: "unknown" };

/** Product hosts that are not per-photographer studio slugs. */
const PRODUCT_SUBDOMAINS = new Set(["app", "studio"]);

function hostnameFromUrl(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    return new URL(raw.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Apex for studio subdomains, e.g. pofo.work (no protocol). */
function rootDomain(): string | null {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase();
  if (root) return root.replace(/^\.+|\.+$/g, "");
  // Infer from marketing/app URL when possible (www.pofo.work → pofo.work)
  for (const key of [
    process.env.NEXT_PUBLIC_MARKETING_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  ]) {
    const host = hostnameFromUrl(key);
    if (!host || host === "localhost" || host.endsWith(".vercel.app")) continue;
    if (host.startsWith("www.")) return host.slice(4);
    if (host.startsWith("app.") || host.startsWith("studio.")) {
      return host.split(".").slice(1).join(".");
    }
    // apex like pofo.work
    if (host.split(".").length >= 2) return host;
  }
  return null;
}

/**
 * Parse request Host into marketing / app / photographer-studio-subdomain.
 *
 * Production layout (pofo.work):
 * - www.pofo.work, pofo.work     → marketing landing
 * - app.pofo.work, studio.pofo.work → product (auth + dashboard + /g /s)
 * - {slug}.pofo.work             → public studio brand (optional wildcard)
 *
 * Local / Vercel preview: everything is "app" (single host).
 */
export function parseHost(hostHeader: string | null | undefined): HostContext {
  if (!hostHeader) return { kind: "unknown" };

  const host = hostHeader.toLowerCase().split(":")[0] ?? "";

  // Local: wy-studio.localhost → studio; localhost → app (landing + product)
  if (host === "localhost" || host === "127.0.0.1") {
    return { kind: "app" };
  }
  if (host.endsWith(".localhost")) {
    const slug = host.slice(0, -".localhost".length);
    if (slug && !slug.includes(".") && !RESERVED_SLUGS.has(slug)) {
      return { kind: "studio", slug };
    }
    return { kind: "unknown" };
  }

  // Explicit marketing host
  const marketingHost = hostnameFromUrl(process.env.NEXT_PUBLIC_MARKETING_URL);
  if (marketingHost && (host === marketingHost || host === `www.${marketingHost}`)) {
    return { kind: "marketing" };
  }

  // Explicit product host (APP_URL)
  const appHost = hostnameFromUrl(process.env.NEXT_PUBLIC_APP_URL);
  if (appHost && (host === appHost || host === `www.${appHost}`)) {
    // If someone set APP_URL to www by mistake, still treat www as marketing when MARKETING is set
    if (
      marketingHost &&
      (host === marketingHost || host.startsWith("www."))
    ) {
      return { kind: "marketing" };
    }
    return { kind: "app" };
  }

  const root = rootDomain();
  if (root) {
    // Apex → marketing (product lives on app./studio.)
    if (host === root) return { kind: "marketing" };
    if (host === `www.${root}`) return { kind: "marketing" };

    // Fixed product hosts
    if (host === `app.${root}` || host === `studio.${root}`) {
      return { kind: "app" };
    }

    // Per-photographer studio subdomain
    if (host.endsWith(`.${root}`)) {
      const slug = host.slice(0, -(root.length + 1));
      if (
        slug &&
        !slug.includes(".") &&
        !PRODUCT_SUBDOMAINS.has(slug) &&
        !RESERVED_SLUGS.has(slug)
      ) {
        return { kind: "studio", slug };
      }
      return { kind: "unknown" };
    }
  }

  // Hardcoded pofo.work layout (works even if env incomplete after deploy)
  if (host === "pofo.work" || host === "www.pofo.work") {
    return { kind: "marketing" };
  }
  if (host === "app.pofo.work" || host === "studio.pofo.work") {
    return { kind: "app" };
  }
  if (host.endsWith(".pofo.work")) {
    const slug = host.slice(0, -".pofo.work".length);
    if (
      slug &&
      !slug.includes(".") &&
      !PRODUCT_SUBDOMAINS.has(slug) &&
      !RESERVED_SLUGS.has(slug)
    ) {
      return { kind: "studio", slug };
    }
  }

  // Legacy pofo.app
  if (host === "app.pofo.app" || host === "studio.pofo.app") return { kind: "app" };
  if (host === "pofo.app" || host === "www.pofo.app") return { kind: "marketing" };
  if (host.endsWith(".pofo.app")) {
    const slug = host.slice(0, -".pofo.app".length);
    if (
      slug &&
      !slug.includes(".") &&
      !PRODUCT_SUBDOMAINS.has(slug) &&
      !RESERVED_SLUGS.has(slug)
    ) {
      return { kind: "studio", slug };
    }
  }

  // Vercel preview / default project alias — full app (landing + product)
  if (host.endsWith(".vercel.app") || host === "pofo-web.vercel.app") {
    return { kind: "app" };
  }

  return { kind: "unknown" };
}

export function studioSlugFromHeaders(headers: Headers): string | null {
  const h = headers.get("x-studio-slug");
  if (!h) return null;
  const slug = h.trim().toLowerCase();
  if (!slug || RESERVED_SLUGS.has(slug) || PRODUCT_SUBDOMAINS.has(slug)) {
    return null;
  }
  return slug;
}

/**
 * Public portfolio URL for a studio slug.
 * Prefer subdomain when STUDIO_SUBDOMAINS=1 + ROOT_DOMAIN; else path on app host.
 */
export function studioPublicBaseUrl(slug: string, appUrl?: string) {
  const clean = slug.trim().toLowerCase();
  const appBase = (
    appUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3310"
  ).replace(/\/$/, "");

  if (!clean) return appBase;

  if (hasStudioSubdomainRouting(appUrl)) {
    const root = rootDomain();
    if (root) return `https://${clean}.${root}`;
  }

  try {
    const u = new URL(appBase);
    const host = u.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      const port = u.port ? `:${u.port}` : "";
      return `${u.protocol}//${clean}.localhost${port}`;
    }
  } catch {
    /* fall through */
  }

  return `${appBase}/s/${clean}`;
}

/**
 * Photographer-branded subdomains {slug}.root — opt-in (needs wildcard DNS).
 * Local always supports {slug}.localhost.
 */
export function hasStudioSubdomainRouting(appUrl?: string): boolean {
  const base = (
    appUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3310"
  ).replace(/\/$/, "");
  try {
    const host = new URL(base).hostname;
    if (host === "localhost" || host === "127.0.0.1") return true;
  } catch {
    /* ignore */
  }
  return (
    process.env.NEXT_PUBLIC_STUDIO_SUBDOMAINS === "1" && Boolean(rootDomain())
  );
}

/**
 * Client proofing gallery URL on product host (or photographer studio host).
 */
export function clientGalleryPublicUrl(
  token: string,
  studioSlug?: string | null,
  appUrl?: string
) {
  const tok = token.trim();
  const appBase = (
    appUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3310"
  ).replace(/\/$/, "");

  if (!tok) return appBase;

  const slug = studioSlug?.trim().toLowerCase();
  if (slug && hasStudioSubdomainRouting(appUrl)) {
    return `${studioPublicBaseUrl(slug, appUrl).replace(/\/$/, "")}/g/${tok}`;
  }

  return `${appBase}/g/${tok}`;
}
