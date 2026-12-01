import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { accountId } from "@/lib/account-id";
import { BrandLogo } from "@/components/BrandLogo";
import { LoginForm } from "@/components/admin/LoginForm";
import { ThemeToggle } from "@/components/ThemeToggle";

export default async function AdminLoginPage() {
  const session = await auth();
  if (accountId(session)) redirect("/admin");

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <BrandLogo href="/" size="lg" priority />
        <ThemeToggle className="inline-flex min-h-11 items-center text-[11px] tracking-[0.14em] text-mist-dim" />
      </div>
      <p className="kicker mt-6">Redação</p>
      <h1 className="desk-title">Entrar</h1>
      <p className="mt-3 text-sm text-mist-muted">
        Área restrita para colunistas e editores da AJOIA Brasil.
      </p>
      <div className="desk-card mt-8">
        <Suspense fallback={<p className="text-mist-dim">Carregando…</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
