import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SocialAccounts } from "@/components/admin/SocialAccounts";
import { aiConfig, metaConfig, xConfig } from "@/lib/social/config";
import { publicConnections, publicHandoff } from "@/lib/social/accounts";
import { PAGES_COOKIE } from "@/lib/social/http";

export const dynamic = "force-dynamic";

const OK: Record<string, string> = {
  meta: "Facebook conectado. Essa Página não tem Instagram profissional vinculado. Vincule a conta à Página e autorize de novo.",
  meta_ig: "Facebook e Instagram conectados.",
  x: "X conectado. A sessão X do admin já pode enviar a arte junto com o texto.",
};

const ERRO: Record<string, string> = {
  meta_state: "A autorização da Meta expirou. Clique em conectar de novo.",
  meta_denied: "A autorização na Meta foi cancelada.",
  meta_scope:
    "O aplicativo não tem as permissões pedidas. Confira as permissões do app na Meta e conecte de novo.",
  meta_token:
    "A Meta não entregou o acesso. Confira o URI de redirecionamento, o ID e a chave secreta.",
  meta_pages: "Nenhuma Página apareceu. Entre com o perfil que administra a Página da Ajoia.",
  x_state: "A autorização do X expirou. Clique em conectar de novo.",
  x_denied: "A autorização no X foi cancelada.",
  x_token: "O X não entregou o acesso. Confira o callback, o ID e a chave do aplicativo.",
};

type Props = {
  searchParams: Promise<{ ok?: string; erro?: string; escolher?: string; detalhe?: string }>;
};

export default async function SocialAdminPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const params = await searchParams;
  const [connections, jar] = await Promise.all([publicConnections(), cookies()]);
  const handoffId = jar.get(PAGES_COOKIE)?.value || "";
  const pages = handoffId ? await publicHandoff(handoffId) : null;
  const notice = params.erro
    ? ERRO[params.erro] || "Não foi possível concluir a conexão."
    : params.ok
      ? OK[params.ok] || ""
      : params.escolher === "1" && !pages
        ? "A escolha da Página expirou. Conecte de novo."
        : "";
  const noticeOk = Boolean(params.ok) && !params.erro;
  const detail =
    params.detalhe &&
    params.detalhe.length < 200 &&
    !/secret|bearer|eyJ/i.test(params.detalhe)
      ? params.detalhe
      : "";

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Administração</p>
      <h1 className="mt-2 font-display text-4xl text-white">Redes</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Conecte uma vez. Em cada matéria publicada, o botão envia o texto daquela rede. A pessoa lê o texto e publica. A IA só entra se alguém clicar em ajustar.
      </p>
      {notice && (
        <p className={`mt-4 text-sm ${noticeOk ? "text-emerald-300" : "text-amber-100"}`}>{notice}</p>
      )}
      {detail && <p className="mt-2 text-sm text-mist-muted">{detail}</p>}
      <div className="mt-8">
        <SocialAccounts
          facebook={connections.FACEBOOK}
          instagram={connections.INSTAGRAM}
          x={connections.X}
          metaReady={Boolean(metaConfig())}
          xReady={Boolean(xConfig())}
          ai={Boolean(aiConfig())}
          pages={pages || []}
        />
      </div>
    </div>
  );
}
