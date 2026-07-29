import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { parseHost } from "@/lib/host";

function appOrigin() {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ??
    "http://localhost:3310"
  );
}

function marketingOrigin() {
  return (
    process.env.NEXT_PUBLIC_MARKETING_URL?.replace(/\/$/, "") ?? appOrigin()
  );
}

export async function middleware(request: NextRequest) {
  const hostCtx = parseHost(request.headers.get("host"));
  const path = request.nextUrl.pathname;
  const search = request.nextUrl.search;

  // --- Photographer studio subdomain: public brand + client galleries ---
  if (hostCtx.kind === "studio") {
    if (
      path.startsWith("/dashboard") ||
      path.startsWith("/login") ||
      path.startsWith("/signup")
    ) {
      return NextResponse.redirect(new URL(`${path}${search}`, appOrigin()));
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-studio-slug", hostCtx.slug);

    if (path === "/" || path === "") {
      const url = request.nextUrl.clone();
      url.pathname = `/s/${hostCtx.slug}`;
      return NextResponse.rewrite(url, {
        request: { headers: requestHeaders },
      });
    }

    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  // --- Marketing host (www / apex): landing only ---
  if (hostCtx.kind === "marketing") {
    // Send product routes to app.pofo.work
    const productPrefixes = [
      "/dashboard",
      "/login",
      "/signup",
      "/auth",
      "/g/",
      "/s/",
      "/api/",
    ];
    const isProduct =
      productPrefixes.some(
        (p) => path === p.slice(0, -1) || path.startsWith(p)
      ) ||
      path === "/g" ||
      path === "/s";

    if (isProduct) {
      return NextResponse.redirect(new URL(`${path}${search}`, appOrigin()));
    }

    // Apex pofo.work → www when marketing URL is www
    const host = (request.headers.get("host") ?? "").toLowerCase().split(":")[0];
    const marketingHost = (() => {
      try {
        return new URL(marketingOrigin()).hostname.toLowerCase();
      } catch {
        return null;
      }
    })();
    if (
      marketingHost?.startsWith("www.") &&
      host &&
      host === marketingHost.slice(4)
    ) {
      return NextResponse.redirect(
        new URL(`${path}${search}`, marketingOrigin())
      );
    }

    // No auth gate on marketing pages
    return NextResponse.next();
  }

  // --- Product host (app / studio fixed / vercel / local) ---
  // Landing lives on www — product home goes to login or dashboard
  if (
    hostCtx.kind === "app" &&
    (path === "/" || path === "") &&
    process.env.NEXT_PUBLIC_MARKETING_URL
  ) {
    // Only redirect when marketing is a different host (prod split)
    try {
      const mHost = new URL(marketingOrigin()).hostname;
      const aHost = new URL(appOrigin()).hostname;
      if (mHost !== aHost) {
        // Prefer sending users into the product
        const url = request.nextUrl.clone();
        // Let auth middleware below refine login vs dashboard after session check
        url.pathname = "/login";
        // Continue into auth flow with path rewrite intent — check session first
      }
    } catch {
      /* ignore */
    }
  }

  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Product host root: send into app (not marketing)
  if (
    hostCtx.kind === "app" &&
    (path === "/" || path === "") &&
    process.env.NEXT_PUBLIC_MARKETING_URL
  ) {
    try {
      const mHost = new URL(marketingOrigin()).hostname;
      const aHost = new URL(appOrigin()).hostname;
      if (mHost !== aHost) {
        const dest = request.nextUrl.clone();
        dest.pathname = user ? "/dashboard" : "/login";
        return NextResponse.redirect(dest);
      }
    } catch {
      /* single-host: keep / as marketing page */
    }
  }

  const isDashboard = path.startsWith("/dashboard");
  const isAuth = path.startsWith("/login") || path.startsWith("/signup");
  const isOAuthCallback = path.startsWith("/auth/callback");

  if (isDashboard && !user) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.searchParams.set("next", path);
    return NextResponse.redirect(redirect);
  }

  if (isAuth && user && !isOAuthCallback) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/dashboard";
    return NextResponse.redirect(redirect);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
