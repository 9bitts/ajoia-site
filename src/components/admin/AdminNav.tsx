import Link from "next/link";
import { auth, signOut } from "@/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DeskNav, type DeskGroup } from "@/components/admin/DeskNav";
import { passwordChangeLocked } from "@/lib/password-lock";

export async function AdminNav() {
  const session = await auth();
  if (!session?.user) return null;

  const role = session.user.role;
  const groups: DeskGroup[] = [];

  if (role === "LIVREIRO") {
    groups.push({
      label: "Casa",
      links: [{ href: "/admin/livraria", label: "Livraria", match: "prefix" }],
    });
  } else if (role === "ADMIN") {
    groups.push({
      label: "Redação",
      links: [
        { href: "/admin", label: "Mesa", match: "exact" },
        { href: "/admin/materias", label: "Matérias", match: "prefix" },
        { href: "/admin/pendencias", label: "Pendências", match: "prefix" },
        { href: "/admin/coletas", label: "Coletas", match: "prefix" },
        { href: "/admin/google", label: "Google", match: "prefix" },
        { href: "/admin/artigos/novo", label: "Nova matéria", match: "exact" },
      ],
    });
    groups.push({
      label: "Acervo",
      links: [
        { href: "/admin/midia", label: "Imagens", match: "prefix" },
        { href: "/admin/instagram", label: "Instagram", match: "prefix" },
        { href: "/admin/x", label: "X", match: "prefix" },
        { href: "/admin/redes", label: "Redes", match: "prefix" },
      ],
    });
    groups.push({
      label: "Casa",
      links: [{ href: "/admin/livraria", label: "Livraria", match: "prefix" }],
    });
    groups.push({
      label: "Administração",
      links: [
        { href: "/admin/associados", label: "Associados", match: "prefix" },
        { href: "/admin/carteira", label: "Para Carteira", match: "prefix" },
        { href: "/admin/coluna", label: "Para Coluna", match: "prefix" },
        { href: "/admin/qr", label: "Para QR Code", match: "prefix" },
        { href: "/admin/usuarios", label: "Contas", match: "prefix" },
        { href: "/admin/mensagens", label: "Caixa", match: "prefix" },
        { href: "/admin/newsletter", label: "Newsletter", match: "prefix" },
        { href: "/admin/campanhas", label: "Campanhas", match: "prefix" },
        { href: "/admin/seguranca", label: "Segurança", match: "prefix" },
        { href: "/admin/auditoria", label: "Auditoria", match: "prefix" },
      ],
    });
  } else {
    groups.push({
      label: "Redação",
      links: [
        { href: "/admin", label: "Minhas matérias", match: "exact" },
        { href: "/admin/artigos/novo", label: "Nova matéria", match: "exact" },
        { href: "/admin#perfil", label: "Meu perfil", match: "exact" },
      ],
    });
  }

  if (!passwordChangeLocked(session.user.email)) {
    groups.push({
      label: "Conta",
      links: [{ href: "/admin/senha", label: "Senha", match: "exact" }],
    });
  }

  return (
    <DeskNav
      groups={groups}
      userName={session.user.name || "Conta"}
      footer={
        <>
          <Link href="/" className="desk-nav-link">
            Ver site
          </Link>
          <ThemeToggle className="desk-nav-link" compact />
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/admin/login" });
            }}
          >
            <button type="submit" className="desk-nav-link">
              Sair
            </button>
          </form>
        </>
      }
    />
  );
}
