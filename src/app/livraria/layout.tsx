import type { Metadata } from "next";
import { livrariaPublic } from "@/data/site";

export const metadata: Metadata = livrariaPublic
  ? {}
  : { robots: { index: false, follow: false } };

export default function LivrariaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
