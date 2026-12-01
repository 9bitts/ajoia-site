import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ArticleForm } from "@/components/admin/ArticleForm";
import { accountId } from "@/lib/account-id";
import { listAssignableColumnists } from "@/lib/article-author";
import { prisma } from "@/lib/db";

export default async function NewArticlePage() {
  const session = await auth();
  const id = accountId(session);
  if (!session?.user || !id) redirect("/admin/login");

  const isAdmin = session.user.role === "ADMIN";
  const [me, columnists] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      select: { approved: true },
    }),
    isAdmin ? listAssignableColumnists() : Promise.resolve([]),
  ]);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">
        Artigos
      </p>
      <h1 className="mt-2 font-display text-4xl text-white">Novo artigo</h1>
      <div className="mt-8">
        <ArticleForm
          mode="create"
          isAdmin={isAdmin}
          accountApproved={isAdmin || Boolean(me?.approved)}
          columnists={columnists}
          initial={{
            title: "",
            dek: "",
            showDek: false,
            body: "",
            section: "politica",
            status: "DRAFT",
            featured: false,
            principal: false,
            breaking: false,
            imageUrl: null,
            imageAlt: "",
            seoTitle: "",
            seoDescription: "",
            noindex: false,
            isOpinion: false,
            slug: "",
            secondarySections: [],
            gallery: [],
            authorId: "",
          }}
        />
      </div>
    </div>
  );
}
