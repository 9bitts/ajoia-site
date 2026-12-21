import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { legacyAuthorPath, legacyAuthorPaths, stripLegacyQuery } from "@/lib/legacy-authors";
import {
  STORE_PREVIEW_COOKIE,
  STORE_PREVIEW_QUERY,
  isStorefrontApi,
  isStorefrontPath,
  samePreviewSecret,
  storePreviewToken,
  storeStaffRole,
  storefrontIsPublic,
} from "@/lib/store-preview";

const { auth } = NextAuth(authConfig);

const sections = new Set([
  "politica",
  "editorial",
  "nacional",
  "internacional",
  "cultura",
  "saude",
  "colunistas",
  "tema-livre",
  "ultimas",
  "opiniao",
  "economia",
  "estado",
  "cidade",
  "mundo",
]);

/** Páginas do WordPress que mudaram de caminho no portal novo. */
const legacyPaths: Record<string, string> = {
  "/midia-kit-publicidade": "/midia-kit",
  "/politica-de-privacidade": "/privacidade",
  "/termos-de-uso": "/artigo/termos-de-uso",
  "/diretoria-executiva": "/artigo/diretoria-executiva",
  "/conselhos": "/artigo/conselhos",
  "/fundadores": "/artigo/fundadores",
  "/redacao": "/expediente",
  "/1a-conferencia-ajoia-brasil-sao-paulo-2026":
    "/artigo/1a-conferencia-ajoia-brasil-sao-paulo-2026",
};

function barePath(pathname: string) {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

function requestHostname(req: { headers: Headers }) {
  const raw = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  return raw.split(",")[0].trim().split(":")[0].toLowerCase();
}

function contentSecurityPolicy(nonce: string) {
  const analytics = [
    "https://www.googletagmanager.com",
    "https://www.google-analytics.com",
    "https://*.google-analytics.com",
  ].join(" ");
  const turnstile = "https://challenges.cloudflare.com";
  const upgrade =
    process.env.NODE_ENV === "production" ? "; upgrade-insecure-requests" : "";
  const devEval = process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${devEval} ${analytics} ${turnstile}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src 'self' ${analytics} ${turnstile}`,
    `frame-src https://www.youtube.com https://www.youtube-nocookie.com ${turnstile}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ") + upgrade;
}

function withSecurity(response: NextResponse, csp: string) {
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), notifications=(self)"
  );
  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains"
    );
  }
  return response;
}

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);

  const path = barePath(pathname);
  const slash = pathname.length > 1 && pathname.endsWith("/");
  let target: string | null = null;

  if (
    path === "/wp-login.php" ||
    path === "/xmlrpc.php" ||
    path === "/wp-cron.php" ||
    path === "/wlwmanifest.xml" ||
    path.startsWith("/wp-admin") ||
    path.startsWith("/wp-json") ||
    path.startsWith("/wp-includes")
  ) {
    return withSecurity(new NextResponse(null, { status: 410 }), csp);
  }

  const dated = path.match(
    /^\/(\d{4})\/(\d{2})\/(\d{2})\/([^/]+?)(?:\/(?:feed|amp|embed|trackback))?$/
  );
  if (dated) target = `/artigo/${dated[4]}`;
  else if (/^\/\d{4}(?:\/\d{2}){0,2}$/.test(path)) target = "/ultimas";
  else if (path === "/comments/feed" || path === "/comments") target = "/feed.xml";
  else if (path.startsWith("/wp-content/uploads/")) {
    const rest = path.slice("/wp-content/uploads/".length);
    if (rest) target = `/media/wp/${rest}`;
  } else if (legacyPaths[path]) target = legacyPaths[path];
  else if (path === "/feed") target = "/feed.xml";
  else if (path.startsWith("/author/")) {
    const slug = path.split("/")[2] || "";
    target = legacyAuthorPath(slug);
  } else if (path.startsWith("/colunistas/")) {
    const slug = path.split("/")[2] || "";
    const mapped = legacyAuthorPaths[slug];
    if (mapped) target = mapped;
    else if (slash) target = path;
  } else if (path.startsWith("/categorias/") || path.startsWith("/category/")) {
    const slug = path.split("/")[2] || "";
    if (slug === "ultimas") target = "/ultimas";
    else if (slug === "colunistas") target = "/colunistas";
    else target = sections.has(slug) ? `/secao/${slug}` : "/colunistas";
  } else if (path.startsWith("/tag/")) {
    const slug = path.split("/")[2] || "";
    if (slug === "ultimas") target = "/ultimas";
    else if (slug === "colunistas") target = "/colunistas";
    else target = sections.has(slug) ? `/secao/${slug}` : "/ultimas";
  } else if (path === "/secao/ultimas") target = "/ultimas";
  else if (path === "/secao/colunistas") target = "/colunistas";
  else if (slash) target = path;

  const search = stripLegacyQuery(req.nextUrl.search);
  const queryChanged = search !== req.nextUrl.search;
  const www = requestHostname(req) === "www.ajoiabrasil.com.br";
  if (www || target || queryChanged) {
    const dest = new URL(
      `${target || path}${search}`,
      www ? "https://ajoiabrasil.com.br" : req.nextUrl.origin
    );
    return withSecurity(NextResponse.redirect(dest, 308), csp);
  }

  const publicAdmin =
    pathname.startsWith("/admin/login") || pathname.startsWith("/admin/cadastro");
  if (pathname.startsWith("/admin") && !publicAdmin && !req.auth?.user) {
    const url = new URL("/admin/login", req.nextUrl);
    url.searchParams.set("callbackUrl", pathname);
    return withSecurity(NextResponse.redirect(url), csp);
  }
  if (
    pathname.startsWith("/admin") &&
    req.auth?.user?.mustChangePassword &&
    pathname !== "/admin/senha"
  ) {
    return withSecurity(NextResponse.redirect(new URL("/admin/senha", req.nextUrl)), csp);
  }

  if (req.auth?.user?.role === "LIVREIRO") {
    const livreiroPath = barePath(pathname);
    if (livreiroPath.startsWith("/api/")) {
      const allowedApi =
        livreiroPath.startsWith("/api/livraria") ||
        livreiroPath.startsWith("/api/upload") ||
        livreiroPath.startsWith("/api/auth") ||
        livreiroPath === "/api/account/password" ||
        livreiroPath === "/api/me";
      if (!allowedApi) {
        return withSecurity(
          NextResponse.json({ error: "Sem permissão" }, { status: 403 }),
          csp,
        );
      }
    }
    if (livreiroPath.startsWith("/admin")) {
      const allowedPage =
        livreiroPath.startsWith("/admin/livraria") ||
        livreiroPath === "/admin/senha" ||
        livreiroPath.startsWith("/admin/login") ||
        livreiroPath.startsWith("/admin/cadastro");
      if (!allowedPage) {
        return withSecurity(
          NextResponse.redirect(new URL("/admin/livraria", req.nextUrl)),
          csp,
        );
      }
    }
  }

  if (!storefrontIsPublic()) {
    const previewPage = isStorefrontPath(path);
    const previewApi = isStorefrontApi(path, req.method);
    if (previewPage || previewApi) {
      const expected = storePreviewToken();
      const queryToken = req.nextUrl.searchParams.get(STORE_PREVIEW_QUERY) || "";
      const cookieToken = req.cookies.get(STORE_PREVIEW_COOKIE)?.value || "";
      const staff = storeStaffRole(req.auth?.user?.role);
      if (previewPage && expected && samePreviewSecret(queryToken, expected)) {
        const dest = req.nextUrl.clone();
        dest.searchParams.delete(STORE_PREVIEW_QUERY);
        const opened = NextResponse.redirect(dest);
        opened.cookies.set(STORE_PREVIEW_COOKIE, expected, {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure: process.env.NODE_ENV === "production",
          maxAge: 60 * 60 * 24 * 30,
        });
        return withSecurity(opened, csp);
      }
      const allowed = staff || (expected && samePreviewSecret(cookieToken, expected));
      if (!allowed) {
        if (previewApi) {
          return withSecurity(NextResponse.json({ error: "Não encontrado." }, { status: 404 }), csp);
        }
        return withSecurity(new NextResponse("Não encontrado.", { status: 404 }), csp);
      }
    }
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("Content-Security-Policy", csp);

  return withSecurity(NextResponse.next({ request: { headers: requestHeaders } }), csp);
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|img$|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?)$).*)",
  ],
};
