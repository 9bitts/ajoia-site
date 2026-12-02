import { redirect } from "next/navigation";
import { CampaignDesk } from "@/components/admin/CampaignDesk";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function CampaignPage({ params }: Props) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");
  const { id } = await params;
  return <CampaignDesk campaignId={id} />;
}
