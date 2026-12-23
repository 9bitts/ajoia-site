import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { cardGaps } from "@/lib/associate-card";
import { associateCategories, cpfDigits, cpfValid } from "@/lib/associate";
import { removeAssociateFile, saveAssociateSlot } from "@/lib/associate-files";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

function registrationStem(value: string) {
  const head = value.trim().split("/")[0] || "";
  if (/^\d+$/.test(head)) return head.replace(/^0+/, "") || "0";
  return value.trim().toLowerCase();
}

function birthDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  const year = Number(value.slice(0, 4));
  if (year < 1900 || date.getTime() > Date.now()) return null;
  return date;
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  const { id } = await context.params;
  const existing = await prisma.associateApplication.findUnique({ where: { id } });
  if (!existing || existing.status !== "RECEIVED" || existing.cancelled) {
    return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });
  }

  const gaps = new Set(cardGaps(existing).map((gap) => gap.key));
  const form = await req.formData();
  const data: {
    registrationNumber?: string;
    professionalName?: string;
    fullName?: string;
    profession?: string;
    professionalRegistry?: string;
    registryEntity?: string;
    cpf?: string;
    nationality?: string;
    parentage?: string;
    birthDate?: Date;
    category?: "FUNDADOR" | "ATIVO" | "AFILIADO" | "HONORARIO" | "BENEMERITO";
    photoCardKey?: string;
  } = {};

  const take = (key: string, max: number) => String(form.get(key) || "").trim().slice(0, max);

  if (gaps.has("registrationNumber")) {
    const registrationNumber = take("registrationNumber", 40);
    if (registrationNumber) {
      const others = await prisma.associateApplication.findMany({
        where: { id: { not: id }, registrationNumber: { not: "" } },
        select: { registrationNumber: true },
      });
      if (others.some((item) => registrationStem(item.registrationNumber) === registrationStem(registrationNumber))) {
        return NextResponse.json({ error: "Este número de registro já está em outra ficha." }, { status: 400 });
      }
      data.registrationNumber = registrationNumber;
    }
  }
  if (gaps.has("category")) {
    const category = take("category", 40);
    if (category) {
      if (!associateCategories.some((item) => item.value === category)) {
        return NextResponse.json({ error: "Escolha a categoria." }, { status: 400 });
      }
      data.category = category as typeof data.category;
    }
  }
  if (gaps.has("professionalName")) {
    const professionalName = take("professionalName", 120);
    if (professionalName) data.professionalName = professionalName;
  }
  if (gaps.has("fullName")) {
    const fullName = take("fullName", 160);
    if (fullName) data.fullName = fullName;
  }
  if (gaps.has("profession")) {
    const profession = take("profession", 120);
    if (profession) data.profession = profession;
  }
  if (gaps.has("professionalRegistry")) {
    const professionalRegistry = take("professionalRegistry", 80);
    if (professionalRegistry) data.professionalRegistry = professionalRegistry;
  }
  if (gaps.has("registryEntity")) {
    const registryEntity = take("registryEntity", 120);
    if (registryEntity) data.registryEntity = registryEntity;
  }
  if (gaps.has("nationality")) {
    const nationality = take("nationality", 80);
    if (nationality) data.nationality = nationality;
  }
  if (gaps.has("parentage")) {
    const parentage = take("parentage", 200);
    if (parentage.length >= 5) data.parentage = parentage;
    else if (parentage) return NextResponse.json({ error: "Informe a filiação." }, { status: 400 });
  }
  if (gaps.has("cpf")) {
    const cpf = take("cpf", 20);
    if (cpf) {
      if (!cpfValid(cpf)) return NextResponse.json({ error: "CPF inválido." }, { status: 400 });
      const digits = cpfDigits(cpf);
      const clash = await prisma.associateApplication.findFirst({
        where: { cpf: digits, id: { not: id } },
        select: { id: true },
      });
      if (clash) return NextResponse.json({ error: "Este CPF já está em outra ficha." }, { status: 400 });
      data.cpf = digits;
    }
  }
  if (gaps.has("birthDate")) {
    const raw = take("birthDate", 10);
    if (raw) {
      const date = birthDate(raw);
      if (!date) return NextResponse.json({ error: "Data de nascimento inválida." }, { status: 400 });
      data.birthDate = date;
    }
  }

  const upload = form.get("photoCard");
  let previousPhoto = "";
  if (upload instanceof File && upload.size > 0) {
    const saved = await saveAssociateSlot("carteira", upload);
    if ("error" in saved && saved.error) return NextResponse.json({ error: saved.error }, { status: 400 });
    if (!("key" in saved) || !saved.key) {
      return NextResponse.json({ error: "Não foi possível guardar a foto 3x4." }, { status: 400 });
    }
    data.photoCardKey = saved.key;
    previousPhoto = existing.photoCardKey;
  }

  if (!Object.keys(data).length) {
    return NextResponse.json({ error: "Preencha o dado que falta." }, { status: 400 });
  }

  await prisma.associateApplication.update({ where: { id }, data });
  if (previousPhoto && previousPhoto !== data.photoCardKey) await removeAssociateFile(previousPhoto);

  await recordAudit({
    action: "associate.card.update",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "associateApplication",
    targetId: id,
    detail: Object.keys(data).join(","),
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true });
}
