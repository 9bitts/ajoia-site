import { associateCategoryLabel, formatCpf } from "@/lib/associate";

export const CARD_VALIDITY = "31/12/2027";
export const CARD_PRESIDENT = "José Aparecido Ribeiro";
export const CARD_YEAR = "2025";

export type CardRecord = {
  id: string;
  registrationNumber: string;
  professionalName: string;
  fullName: string;
  category: string | null;
  profession: string;
  cpf: string | null;
  nationality: string;
  birthDate: Date | null;
  parentage: string;
  professionalRegistry: string;
  registryEntity: string;
  photoCardKey: string;
};

export type CardGap = { key: string; label: string };

const categoryLines: Record<string, [string, string]> = {
  FUNDADOR: ["Associado Fundador", "Founding Member"],
  ATIVO: ["Associado Ativo", "Active Member"],
  AFILIADO: ["Associado Afiliado", "Affiliate Member"],
  HONORARIO: ["Associado Honorário", "Honorary Member"],
  BENEMERITO: ["Associado Benemérito", "Meritorious Member"],
};

function filled(value: string | null | undefined) {
  return Boolean(value && value.trim());
}

export function cardGaps(row: CardRecord): CardGap[] {
  const gaps: CardGap[] = [];
  if (!filled(row.registrationNumber)) gaps.push({ key: "registrationNumber", label: "Nº do registro" });
  if (!filled(row.professionalName)) gaps.push({ key: "professionalName", label: "Nome de jornalista" });
  if (!row.category || !associateCategoryLabel(row.category)) {
    gaps.push({ key: "category", label: "Categoria de associado" });
  }
  if (!filled(row.profession)) gaps.push({ key: "profession", label: "Profissão" });
  if (!filled(row.professionalRegistry)) gaps.push({ key: "professionalRegistry", label: "Registro profissional (DRT)" });
  if (!filled(row.registryEntity)) gaps.push({ key: "registryEntity", label: "Entidade do registro" });
  if (!filled(row.photoCardKey)) gaps.push({ key: "photoCard", label: "Foto 3x4" });
  if (!filled(row.fullName)) gaps.push({ key: "fullName", label: "Nome completo" });
  if (!filled(row.cpf)) gaps.push({ key: "cpf", label: "CPF" });
  if (!row.birthDate) gaps.push({ key: "birthDate", label: "Data de nascimento" });
  if (!filled(row.nationality)) gaps.push({ key: "nationality", label: "Nacionalidade" });
  if (!filled(row.parentage)) gaps.push({ key: "parentage", label: "Filiação" });
  return gaps;
}

export function cardRegistrationLabel(value: string) {
  const raw = value.trim();
  if (!raw) return "";
  if (raw.includes("/")) return raw;
  if (/^\d+$/.test(raw)) return `${raw.replace(/^0+/, "").padStart(4, "0")}/${CARD_YEAR}`;
  return raw;
}

export function cardBirthLabel(date: Date | null) {
  if (!date) return "";
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getUTCFullYear()}`;
}

export function cardCategoryLines(category: string | null) {
  if (!category) return ["", ""] as [string, string];
  return categoryLines[category] || [associateCategoryLabel(category), ""];
}

export function cardProfessionLine(value: string) {
  const text = value.trim();
  if (/^jornalista$/i.test(text)) return "JORNALISTA - JOURNALIST";
  return text.toUpperCase();
}

export function cardDrtLine(registry: string, entity: string) {
  const number = registry.trim();
  const uf = entity.match(/\/\s*([A-Za-z]{2})\b/)?.[1] || entity.match(/\b([A-Za-z]{2})\s*$/)?.[1] || "";
  return uf ? `DRT Nº ${number}/${uf.toUpperCase()}` : `DRT Nº ${number}`;
}

export function cardNationalityLine(value: string) {
  const text = value.trim();
  const key = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (key === "brasileira" || key === "brasil") return "Brasileira / Brazilian";
  if (key === "brasileiro") return "Brasileiro / Brazilian";
  return text;
}

export function cardParentageLine(value: string) {
  const text = value.trim().replace(/\s+/g, " ");
  if (/e\/and/i.test(text)) return text;
  return text.replace(/\s+e\s+/i, " e/and ");
}

export function cardCpfLabel(value: string | null) {
  return value ? formatCpf(value) : "";
}

export function cardFileStem(registrationNumber: string, professionalName: string) {
  const number = cardRegistrationLabel(registrationNumber).replace(/[^\dA-Za-z]+/g, "-") || "sem-numero";
  const name = professionalName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `carteirinha-${number}${name ? `-${name}` : ""}`;
}
