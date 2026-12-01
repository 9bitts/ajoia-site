import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { BrandLogo } from "@/components/BrandLogo";
import { RegisterForm } from "@/components/admin/RegisterForm";
import { ThemeToggle } from "@/components/ThemeToggle";

export default async function RegisterPage() {
  const session = await auth();
  if (session?.user) redirect("/admin");

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <BrandLogo href="/" size="lg" priority />
        <ThemeToggle className="inline-flex min-h-11 items-center text-[11px] tracking-[0.14em] text-mist-dim" />
      </div>
      <p className="kicker mt-6">Redação</p>
      <h1 className="desk-title">Criar conta</h1>
      <p className="mt-3 text-sm leading-relaxed text-mist-muted">
        O pedido fica parado até os editores liberarem a conta. Sem essa
        liberação, o login não abre. A matéria só vai ao ar depois da
        publicação pelos editores.
      </p>
      <div className="desk-card mt-8">
        <RegisterForm />
      </div>
      <p className="mt-6 text-sm text-mist-muted">
        Já tem conta?{" "}
        <Link href="/admin/login" className="text-mist hover:text-white">
          Entrar
        </Link>
      </p>
    </div>
  );
}
