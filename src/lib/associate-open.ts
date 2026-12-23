import { existsSync } from "node:fs";
import path from "node:path";
import { cardGaps, type CardGap } from "@/lib/associate-card";
import { associateCategoryLabel, formatCpf } from "@/lib/associate";
import { prisma } from "@/lib/db";
import { absoluteUrl } from "@/lib/site-url";

export type OpenAssociate = {
  id: string;
  registrationNumber: string;
  journalistName: string;
  fullName: string;
  category: string;
  profession: string;
  professionalRegistry: string;
  registryEntity: string;
  cpf: string;
  nationality: string;
  birthplace: string;
  birthDate: string;
  parentage: string;
  email: string;
  bio: string;
  photoCard: boolean;
  photoColumn: boolean;
  columnPhotoUrl: string;
  qrPath: string;
  qrUrl: string;
  deceased: boolean;
  cardGaps: CardGap[];
};

function columnPortrait(slug: string | undefined, avatarUrl: string | null | undefined) {
  if (avatarUrl) return avatarUrl;
  if (!slug || slug.includes("/") || slug.includes("\\") || slug.includes("..")) return "";
  const file = path.join(process.cwd(), "public", "images", "colunistas", `${slug}.jpg`);
  return existsSync(file) ? `/images/colunistas/${slug}.jpg` : "";
}

function day(date: Date | null) {
  if (!date) return "";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(date);
}

export function associateQrPath(registrationNumber: string, id: string) {
  const key = registrationNumber.trim() || id;
  return `/associado/${encodeURIComponent(key)}`;
}

export async function loadOpenAssociates(): Promise<OpenAssociate[]> {
  const rows = await prisma.associateApplication.findMany({
    where: { status: "RECEIVED", cancelled: false },
    select: {
      id: true,
      registrationNumber: true,
      professionalName: true,
      fullName: true,
      category: true,
      profession: true,
      cpf: true,
      nationality: true,
      birthplace: true,
      birthDate: true,
      parentage: true,
      email: true,
      bio: true,
      photoCardKey: true,
      photoColumnKey: true,
      professionalRegistry: true,
      registryEntity: true,
      deceased: true,
      user: { select: { avatarUrl: true, slug: true } },
    },
  });

  return rows
    .map((row) => {
      const qrPath = associateQrPath(row.registrationNumber, row.id);
      const columnPhotoUrl = row.photoColumnKey
        ? `/api/admin/associados/${row.id}/retrato?tipo=coluna`
        : columnPortrait(row.user?.slug, row.user?.avatarUrl);
      return {
        id: row.id,
        registrationNumber: row.registrationNumber,
        journalistName: row.professionalName,
        fullName: row.fullName,
        category: associateCategoryLabel(row.category) || "Sem categoria",
        profession: row.profession,
        professionalRegistry: row.professionalRegistry,
        registryEntity: row.registryEntity,
        cpf: row.cpf ? formatCpf(row.cpf) : "",
        nationality: row.nationality,
        birthplace: row.birthplace,
        birthDate: day(row.birthDate),
        parentage: row.parentage,
        email: row.email || "",
        bio: row.bio,
        photoCard: Boolean(row.photoCardKey),
        photoColumn: Boolean(columnPhotoUrl),
        columnPhotoUrl,
        qrPath,
        qrUrl: absoluteUrl(qrPath),
        deceased: row.deceased,
        cardGaps: cardGaps(row),
      };
    })
    .sort((left, right) => {
      const a = Number(left.registrationNumber);
      const b = Number(right.registrationNumber);
      if (a && b && a !== b) return a - b;
      if (a && !b) return -1;
      if (!a && b) return 1;
      return left.journalistName.localeCompare(right.journalistName, "pt-BR");
    });
}
