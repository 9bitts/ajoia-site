import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SessionProvider } from "next-auth/react";
import { auth } from "@/auth";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = (await headers()).get("x-pathname") ?? "";
  const isPublic =
    pathname.startsWith("/admin/login") || pathname.startsWith("/admin/cadastro");
  const session = await auth();
  if (pathname.startsWith("/admin") && !isPublic) {
    if (!session?.user) redirect("/admin/login");
    if (session.user.mustChangePassword && pathname !== "/admin/senha") {
      redirect("/admin/senha");
    }
    const onBookstore =
      pathname === "/admin/livraria" || pathname.startsWith("/admin/livraria/");
    if (
      pathname &&
      session.user.role === "LIVREIRO" &&
      pathname !== "/admin/senha" &&
      !onBookstore
    ) {
      redirect("/admin/livraria");
    }
  }

  const framed = Boolean(session?.user) && !isPublic;

  return (
    <SessionProvider>
      <div className={framed ? "admin-shell desk" : "admin-shell desk desk-guest"}>
        {framed ? <AdminNav /> : null}
        <div className={framed ? "desk-main" : "desk-auth"}>
          {framed ? <div className="desk-main-inner">{children}</div> : children}
        </div>
      </div>
    </SessionProvider>
  );
}
