import { livrariaPublic } from "@/data/site";

export const STORE_PREVIEW_COOKIE = "ajoia-livraria-acesso";
export const STORE_PREVIEW_QUERY = "acesso";

export function storefrontIsPublic() {
  return livrariaPublic;
}

export function storePreviewToken() {
  return process.env.LIVRARIA_ACESSO?.trim() || "";
}

export function samePreviewSecret(left: string, right: string) {
  if (!left || !right || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

export function isStorefrontPath(path: string) {
  if (path === "/livraria") return true;
  if (!path.startsWith("/livraria/")) return false;
  return !path.startsWith("/livraria/pedido");
}

export function isStorefrontApi(path: string, method: string) {
  if (path === "/api/livraria/sacola" || path === "/api/livraria/checkout") return true;
  return path === "/api/livraria/frete" && method === "POST";
}

export function storeStaffRole(role: string | undefined) {
  return role === "ADMIN" || role === "LIVREIRO";
}
