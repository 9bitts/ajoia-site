export const associateCategories = [
  { value: "FUNDADOR", label: "Fundador" },
  { value: "ATIVO", label: "Ativo" },
  { value: "AFILIADO", label: "Afiliado" },
  { value: "HONORARIO", label: "Honorário" },
  { value: "BENEMERITO", label: "Benemérito" },
] as const;

export const rosterFilters = [
  { value: "", label: "Todos" },
  { value: "FUNDADOR", label: "Fundadores" },
  { value: "ATIVO", label: "Ativos" },
  { value: "AFILIADO", label: "Afiliados" },
  { value: "HONORARIO", label: "Honorários" },
  { value: "BENEMERITO", label: "Benemérito" },
] as const;

export type AssociateCategoryValue = (typeof associateCategories)[number]["value"];

export const associateStatuses = ["PENDING", "RECEIVED", "REFUSED"] as const;
export type AssociateStatusValue = (typeof associateStatuses)[number];

export const maritalStatuses = [
  "Solteiro(a)",
  "Casado(a)",
  "Divorciado(a)",
  "Viúvo(a)",
  "União estável",
] as const;

export const ASSOCIATE_RECEIVED_MESSAGE =
  "Cadastro recebido. A associação confere os dados antes de concluir o registro. Este formulário não abre conta nem página no site.";

export const ASSOCIATE_CLOSED_MESSAGE =
  "Este convite não está aberto. Peça um link novo à AJOIA Brasil.";

const categorySet = new Set<string>(associateCategories.map((item) => item.value));
const maritalSet = new Set<string>(maritalStatuses);

export function associateCategoryLabel(value: string | null | undefined) {
  return associateCategories.find((item) => item.value === value)?.label || "";
}

export function associateStatusLabel(value: string) {
  if (value === "RECEIVED") return "Recebido";
  if (value === "REFUSED") return "Recusado";
  return "Aguardando aprovação";
}

export function inviteIsOpen(invite: { enabled: boolean; expiresAt: Date | null }, now = new Date()) {
  if (!invite.enabled) return false;
  if (invite.expiresAt && invite.expiresAt <= now) return false;
  return true;
}

export function cpfDigits(value: string) {
  return value.replace(/\D/g, "");
}

export function cpfValid(value: string) {
  const digits = cpfDigits(value);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const check = (length: number) => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(digits[index]) * (length + 1 - index);
    }
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

export function formatCpf(value: string) {
  const digits = cpfDigits(value);
  if (digits.length !== 11) return value;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function birthDateValue(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  const year = Number(iso.slice(0, 4));
  if (year < 1900) return null;
  const today = new Date();
  const adult = new Date(
    Date.UTC(today.getUTCFullYear() - 18, today.getUTCMonth(), today.getUTCDate(), 12),
  );
  if (date > adult) return null;
  return date;
}

function clip(value: FormDataEntryValue | null, max: number) {
  return String(value || "").trim().slice(0, max);
}

export type AssociateDraft = {
  fullName: string;
  professionalName: string;
  cpf: string;
  nationality: string;
  birthplace: string;
  maritalStatus: string;
  birthDate: Date;
  profession: string;
  professionalRegistry: string;
  registryEntity: string;
  address: string;
  parentage: string;
  email: string;
  bio: string;
  outlets: string;
  socialProfiles: string;
  activeOutlets: string;
};

export function parseAssociateFields(form: FormData): { data: AssociateDraft } | { error: string } {
  if (clip(form.get("website"), 200)) {
    return { error: "honeypot" };
  }

  const fullName = clip(form.get("fullName"), 160);
  const professionalName = clip(form.get("professionalName"), 160);
  const cpf = cpfDigits(clip(form.get("cpf"), 20));
  const nationality = clip(form.get("nationality"), 80);
  const birthplace = clip(form.get("birthplace"), 120);
  const maritalStatus = clip(form.get("maritalStatus"), 40);
  const profession = clip(form.get("profession"), 120);
  const professionalRegistry = clip(form.get("professionalRegistry"), 80);
  const registryEntity = clip(form.get("registryEntity"), 120);
  const address = clip(form.get("address"), 400);
  const parentage = clip(form.get("parentage"), 200);
  const email = clip(form.get("email"), 180).toLowerCase();
  const bioRaw = String(form.get("bio") || "");
  const bio = bioRaw.trim();
  const outlets = clip(form.get("outlets"), 1000);
  const socialProfiles = clip(form.get("socialProfiles"), 1000);
  const activeOutlets = clip(form.get("activeOutlets"), 1000);
  const birthDate = birthDateValue(clip(form.get("birthDate"), 10));

  if (fullName.length < 5) return { error: "Informe o nome completo." };
  if (professionalName.length < 2) return { error: "Informe o nome profissional." };
  if (!cpfValid(cpf)) return { error: "Informe um CPF válido." };
  if (nationality.length < 2) return { error: "Informe a nacionalidade." };
  if (birthplace.length < 2) return { error: "Informe a naturalidade." };
  if (!maritalSet.has(maritalStatus)) return { error: "Escolha o estado civil." };
  if (!birthDate) return { error: "Informe a data de nascimento. O associado precisa ter 18 anos." };
  if (profession.length < 2) return { error: "Informe a profissão." };
  if (registryEntity.length < 2) return { error: "Informe a entidade do registro." };
  if (address.length < 8) return { error: "Informe o endereço completo." };
  if (parentage.length < 5) return { error: "Informe a filiação." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Informe um e-mail válido." };
  if (bioRaw.length > 250) {
    return { error: "A minibio pode ter no máximo 250 caracteres, contando os espaços." };
  }
  if (bio.length < 10) return { error: "A minibio precisa ter pelo menos 10 caracteres." };
  if (outlets.length < 2) return { error: "Informe os veículos e as mídias. Se não houver, escreva isso." };
  if (socialProfiles.length < 2) {
    return { error: "Informe as redes sociais. Se não houver, escreva isso." };
  }

  return {
    data: {
      fullName,
      professionalName,
      cpf,
      nationality,
      birthplace,
      maritalStatus,
      birthDate,
      profession,
      professionalRegistry,
      registryEntity,
      address,
      parentage,
      email,
      bio,
      outlets,
      socialProfiles,
      activeOutlets,
    },
  };
}

export type AssociateChecklistItem = {
  label: string;
  filled: boolean;
  optional: boolean;
};

function hasText(value: string | null | undefined) {
  return Boolean(value && value.trim());
}

export function associateChecklist(input: {
  fullName: string;
  professionalName: string;
  cpf: string | null;
  nationality: string;
  birthplace: string;
  maritalStatus: string;
  birthDate: Date | null;
  profession: string;
  professionalRegistry: string;
  registryEntity: string;
  address: string;
  parentage: string;
  email: string | null;
  bio: string;
  outlets: string;
  socialProfiles: string;
  activeOutlets: string;
  identityNumber: string;
  photoCardKey: string;
  photoColumnKey: string;
  identityDocumentKey: string;
  registryDocumentKey: string;
  documentCount: number;
  columnist?: boolean;
}): AssociateChecklistItem[] {
  const hasIdentity = hasText(input.identityDocumentKey) || input.documentCount > 0;
  return [
    { label: "Nome completo", filled: hasText(input.fullName), optional: false },
    { label: "Nome profissional", filled: hasText(input.professionalName), optional: false },
    { label: "CPF", filled: hasText(input.cpf), optional: false },
    { label: "Nacionalidade", filled: hasText(input.nationality), optional: false },
    { label: "Naturalidade", filled: hasText(input.birthplace), optional: false },
    { label: "Estado civil", filled: hasText(input.maritalStatus), optional: false },
    { label: "Data de nascimento", filled: Boolean(input.birthDate), optional: false },
    { label: "Profissão", filled: hasText(input.profession), optional: false },
    { label: "Registro profissional", filled: hasText(input.professionalRegistry), optional: true },
    { label: "Entidade do registro", filled: hasText(input.registryEntity), optional: false },
    { label: "Endereço", filled: hasText(input.address), optional: false },
    { label: "Filiação", filled: hasText(input.parentage), optional: false },
    { label: "Documento de identidade", filled: hasText(input.identityNumber), optional: true },
    { label: "E-mail", filled: hasText(input.email), optional: true },
    { label: "Minibio", filled: hasText(input.bio), optional: true },
    { label: "Foto 3x4", filled: hasText(input.photoCardKey), optional: true },
    { label: "Foto de colunista", filled: hasText(input.photoColumnKey), optional: !input.columnist },
    { label: "Foto do documento", filled: hasIdentity, optional: false },
    { label: "Cópia do registro profissional", filled: hasText(input.registryDocumentKey), optional: true },
    { label: "Veículos e mídias próprias", filled: hasText(input.outlets), optional: false },
    { label: "Redes sociais", filled: hasText(input.socialProfiles), optional: false },
    { label: "Veículos em que atua", filled: hasText(input.activeOutlets), optional: true },
  ];
}

export function associateGapCount(items: AssociateChecklistItem[]) {
  return items.filter((item) => !item.optional && !item.filled).length;
}

export function parseAssociateReview(input: {
  category?: string;
  registrationNumber?: string;
  refusalNote?: string;
}) {
  const category = String(input.category || "").trim();
  const registrationNumber = String(input.registrationNumber || "").trim().slice(0, 40);
  const refusalNote = String(input.refusalNote || "").trim().slice(0, 500);
  if (category && !categorySet.has(category)) return { error: "Escolha a categoria." };
  return {
    category: (category || null) as AssociateCategoryValue | null,
    registrationNumber,
    refusalNote,
  };
}

export function registrationNumbersCollide(left: string, right: string) {
  const a = left.trim();
  const b = right.trim();
  if (!a || !b) return false;
  if (a === b) return true;
  if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return false;
  return a.replace(/^0+/, "") === b.replace(/^0+/, "");
}

function clipText(value: unknown, max: number) {
  return String(value || "").trim().slice(0, max);
}

function deskBirthDate(value: string) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
  const year = Number(value.slice(0, 4));
  if (year < 1900 || date.getTime() > Date.now()) return undefined;
  return date;
}

export type AssociateDeskInput = {
  fullName: string;
  professionalName: string;
  cpf: string | null;
  nationality: string;
  birthplace: string;
  maritalStatus: string;
  birthDate: Date | null;
  profession: string;
  professionalRegistry: string;
  registryEntity: string;
  address: string;
  parentage: string;
  email: string | null;
  bio: string;
  outlets: string;
  socialProfiles: string;
  activeOutlets: string;
  identityNumber: string;
  category: AssociateCategoryValue | null;
  registrationNumber: string;
  deceased: boolean;
  cancelled: boolean;
  licensed: boolean;
};

export function parseAssociateDesk(input: Record<string, unknown>): { data: AssociateDeskInput } | { error: string } {
  const fullName = clipText(input.fullName, 160);
  const professionalName = clipText(input.professionalName, 160);
  const cpfRaw = cpfDigits(clipText(input.cpf, 20));
  const emailRaw = clipText(input.email, 180).toLowerCase();
  const bioRaw = String(input.bio || "");
  const birth = deskBirthDate(clipText(input.birthDate, 10));
  const maritalStatus = clipText(input.maritalStatus, 40);
  const category = clipText(input.category, 40);
  if (fullName.length < 5) return { error: "Informe o nome completo." };
  if (professionalName.length < 2) return { error: "Informe o nome profissional." };
  if (cpfRaw && cpfRaw.length !== 11) return { error: "O CPF precisa ter 11 dígitos." };
  if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) return { error: "Informe um e-mail válido." };
  if (birth === undefined) return { error: "A data de nascimento não é válida." };
  if (maritalStatus && !maritalSet.has(maritalStatus)) return { error: "Escolha o estado civil." };
  if (bioRaw.length > 250) {
    return { error: "A minibio pode ter no máximo 250 caracteres, contando os espaços." };
  }
  if (category && !categorySet.has(category)) return { error: "Escolha a categoria." };
  return {
    data: {
      fullName,
      professionalName,
      cpf: cpfRaw || null,
      nationality: clipText(input.nationality, 80),
      birthplace: clipText(input.birthplace, 120),
      maritalStatus,
      birthDate: birth,
      profession: clipText(input.profession, 120),
      professionalRegistry: clipText(input.professionalRegistry, 80),
      registryEntity: clipText(input.registryEntity, 120),
      address: clipText(input.address, 400),
      parentage: clipText(input.parentage, 200),
      email: emailRaw || null,
      bio: bioRaw.trim(),
      outlets: clipText(input.outlets, 1000),
      socialProfiles: clipText(input.socialProfiles, 1000),
      activeOutlets: clipText(input.activeOutlets, 1000),
      identityNumber: clipText(input.identityNumber, 80),
      category: (category || null) as AssociateCategoryValue | null,
      registrationNumber: clipText(input.registrationNumber, 40),
      deceased: input.deceased === true,
      cancelled: input.cancelled === true,
      licensed: input.licensed === true,
    },
  };
}

export function associateNamesMatch(left: string, right: string) {
  const norm = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const a = norm(left).split(" ").filter((token) => token.length > 2);
  const b = new Set(norm(right).split(" ").filter((token) => token.length > 2));
  if (a.length < 2 || b.size < 2) return false;
  const hits = a.filter((token) => b.has(token));
  const last = a[a.length - 1];
  return hits.length >= 2 && b.has(last);
}
