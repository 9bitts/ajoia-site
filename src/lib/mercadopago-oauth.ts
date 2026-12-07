import { prisma } from "@/lib/db";
import { mercadoPagoApp, mercadoPagoRedirectUri } from "@/lib/mercadopago";
import { openSecret, sealSecret } from "@/lib/mp-seal";

const refreshWindowMs = 7 * 24 * 60 * 60 * 1000;

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  user_id?: string | number;
  expires_in?: number;
  live_mode?: boolean;
  message?: string;
  error?: string;
};

export function mercadoPagoAuthorizationUrl(state: string) {
  const { clientId } = mercadoPagoApp();
  const url = new URL("https://auth.mercadopago.com.br/authorization");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("platform_id", "mp");
  url.searchParams.set("state", state);
  url.searchParams.set("redirect_uri", mercadoPagoRedirectUri());
  return url.toString();
}

async function oauthToken(body: URLSearchParams): Promise<{ error: string } | { accessToken: string; refreshToken: string; userId: string; expiresAt: Date }> {
  const res = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as TokenResponse | null;
  if (!res.ok || !json?.access_token || !json.refresh_token) {
    return { error: "O Mercado Pago não entregou a autorização." as const };
  }
  if (json.live_mode === false) {
    return { error: "Essa autorização é de teste. Entre com a conta de produção." as const };
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    userId: String(json.user_id || ""),
    expiresAt: new Date(Date.now() + Math.max(60, Number(json.expires_in) || 0) * 1000),
  };
}

export async function exchangeMercadoPagoCode(code: string): Promise<{ error: string } | { accessToken: string; refreshToken: string; userId: string; expiresAt: Date }> {
  const { clientId, clientSecret, ready } = mercadoPagoApp();
  if (!ready) return { error: "Falta o Client ID e o Client Secret da aplicação Marketplace." as const };
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "authorization_code",
    code,
    redirect_uri: mercadoPagoRedirectUri(),
  });
  return oauthToken(body);
}

async function refreshMercadoPago(refreshToken: string) {
  const { clientId, clientSecret, ready } = mercadoPagoApp();
  if (!ready) return { error: "Falta o Client ID e o Client Secret da aplicação Marketplace." as const };
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  return oauthToken(body);
}

export async function sellerAccessToken(authorId: string): Promise<{ token: string } | { error: string }> {
  const author = await prisma.storeAuthor.findUnique({ where: { id: authorId } });
  if (!author) return { error: "Associado não encontrado." };
  if (!author.mpAccessToken || !author.mpRefreshToken) {
    return { error: `${author.name} ainda não ligou a conta Mercado Pago.` };
  }
  const current = openSecret(author.mpAccessToken);
  const refreshToken = openSecret(author.mpRefreshToken);
  if (!current || !refreshToken) {
    return { error: `${author.name} precisa ligar o Mercado Pago de novo.` };
  }
  const expires = author.mpTokenExpiresAt?.getTime() || 0;
  if (expires - Date.now() > refreshWindowMs) return { token: current };

  const refreshed = await refreshMercadoPago(refreshToken);
  if ("error" in refreshed) {
    if (expires > Date.now()) return { token: current };
    return { error: `${author.name} precisa ligar o Mercado Pago de novo.` };
  }
  await prisma.storeAuthor.update({
    where: { id: author.id },
    data: {
      mpAccessToken: sealSecret(refreshed.accessToken),
      mpRefreshToken: sealSecret(refreshed.refreshToken),
      mpTokenExpiresAt: refreshed.expiresAt,
      mercadoPagoCollectorId: refreshed.userId || author.mercadoPagoCollectorId,
    },
  });
  return { token: refreshed.accessToken };
}
