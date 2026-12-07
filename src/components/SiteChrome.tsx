"use client";

import { usePathname } from "next/navigation";
import { Analytics } from "@/components/Analytics";
import { IntroSplash } from "@/components/IntroSplash";
import { NewsAlertPrompt } from "@/components/NewsAlertPrompt";

export function SiteChrome({
  header,
  footer,
  children,
}: {
  header: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const bare =
    pathname.startsWith("/admin") || pathname.startsWith("/midiakit");

  if (bare) {
    return <>{children}</>;
  }

  return (
    <>
      <IntroSplash />
      {header}
      <main>{children}</main>
      {footer}
      <Analytics />
      <NewsAlertPrompt />
    </>
  );
}
