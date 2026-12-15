export type RosterCategory = "FUNDADOR" | "ATIVO" | "AFILIADO" | "HONORARIO";

export type RosterPerson = {
  registrationNumber: string;
  fullName: string;
  category: RosterCategory | null;
  nationality: string;
  maritalStatus: string;
  birthDate: Date | null;
  profession: string;
  cpf: string | null;
  identityNumber: string;
  professionalRegistry: string;
  registryEntity: string;
  address: string;
  deceased: boolean;
  cancelled: boolean;
};

const months: Record<string, string> = {
  janeiro: "01",
  fevereiro: "02",
  março: "03",
  marco: "03",
  abril: "04",
  maio: "05",
  junho: "06",
  julho: "07",
  agosto: "08",
  setembro: "09",
  outubro: "10",
  novembro: "11",
  dezembro: "12",
};

function birthDate(body: string) {
  const match = body.match(/nascid[oa] em (\d{1,2}) de ([a-zç]+) de (\d{4})/i);
  if (!match) return null;
  const month = months[match[2].toLowerCase()];
  if (!month) return null;
  const iso = `${match[3]}-${month}-${match[1].padStart(2, "0")}`;
  const date = new Date(`${iso}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function maritalStatus(body: string) {
  const value = body.toLowerCase();
  if (value.includes("solteir")) return "Solteiro(a)";
  if (value.includes("casad")) return "Casado(a)";
  if (value.includes("divorci")) return "Divorciado(a)";
  if (value.includes("viúv") || value.includes("viuv")) return "Viúvo(a)";
  if (value.includes("união") || value.includes("uniao")) return "União estável";
  return "";
}

function nationality(body: string) {
  const match = body.match(/\b(brasileira|brasileiro|espanhola|espanhol)\b/i);
  if (!match) return "";
  const value = match[1].toLowerCase();
  if (value === "espanhol") return "Espanhol";
  if (value === "espanhola") return "Espanhola";
  if (value === "brasileira") return "Brasileira";
  return "Brasileiro";
}

function cpf(body: string) {
  const match = body.match(/CPF\s*n?[º°o.]?\s*([\d.\-\s]+)/i);
  if (!match) return null;
  const digits = match[1].replace(/\D/g, "");
  return digits.length === 11 ? digits : null;
}

function identityNumber(body: string) {
  const ci = body.match(/CI\s*n[º°o.]?\s*([^,]+)/i);
  if (ci) return ci[1].replace(/\s+/g, " ").trim();
  const itin = body.match(/ITIN Number\s*([\d\-]+)/i);
  return itin ? `ITIN ${itin[1]}` : "";
}

function registry(body: string) {
  const match = body.match(/registro de [\s\S]{4,180}?(?=,?\s*residente|,?\s*domiciliad|$)/i);
  if (!match) return { professionalRegistry: "", registryEntity: "" };
  const block = match[0];
  if (/[.]{3,}/.test(block) && !/\d/.test(block)) {
    return { professionalRegistry: "", registryEntity: "" };
  }
  const number = block.match(/(\d[\d./]{1,})/);
  const entity = block.match(/\b(?:na|no)\s+(.+)$/i);
  const professionalRegistry = number && !/^[.]+$/.test(number[1]) ? number[1].replace(/\s+/g, "") : "";
  const registryEntity = entity ? entity[1].replace(/[.\s]+$/g, "").trim() : "";
  if (/^[.\s/]+$/.test(registryEntity)) return { professionalRegistry, registryEntity: "" };
  return { professionalRegistry, registryEntity };
}

function address(body: string) {
  const match = body.match(
    /(?:residente(?: e domiciliad[oa])?|domiciliad[oa] e residente)(?:\s+(?:na|no|em|à|a))?\s+([\s\S]+)/i,
  );
  if (!match) return "";
  const cleaned = match[1]
    .replace(/\(FALECIDO\)/gi, "")
    .replace(/CANCELADO/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[.\s]+$/g, "")
    .trim();
  return /^[.\s]+$/.test(cleaned) ? "" : cleaned;
}

function profession(body: string) {
  const match = body.match(
    /\b((?:jornalista|radialista|historiador|escritor|empresário|empresario|comunicador|comunicadora|repórter fotográfico|reporter fotografico|articulista|advogad[oa]|publicitári[oa]|publicitari[oa]|economista|engenheiro|analista de sistemas|produtora de conteúdo|produtora de conteudo|palestrante)(?:\s+e\s+[a-zà-ú]+)*)/i,
  );
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

function personFrom(body: string, registrationNumber: string, category: RosterCategory | null, cancelled: boolean): RosterPerson | null {
  const fullName = body.split(",")[0].replace(/\.$/, "").trim();
  if (fullName.length < 5 || /NOME COMPLETO|ENDEREÇO COMPLETO|^CPF\b/i.test(fullName)) return null;
  if (!/[A-Za-zÀ-ú]{3}/.test(fullName.replace(/CPF/gi, ""))) return null;
  const papers = registry(body);
  return {
    registrationNumber,
    fullName,
    category: cancelled ? null : category,
    nationality: nationality(body),
    maritalStatus: maritalStatus(body),
    birthDate: birthDate(body),
    profession: profession(body),
    cpf: cpf(body),
    identityNumber: identityNumber(body),
    professionalRegistry: papers.professionalRegistry,
    registryEntity: papers.registryEntity,
    address: address(body),
    deceased: /FALECIDO/i.test(body),
    cancelled: cancelled || /CANCELADO/i.test(body),
  };
}

function skipLine(line: string) {
  return /^0037\/2026/.test(line) || /^Naturalidade$/i.test(line) || /^Data de Nascimento/i.test(line);
}

export function parseAssociateRoster(text: string) {
  let category: RosterCategory | null = null;
  const people: RosterPerson[] = [];
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^Associados Fundadores/i.test(line)) {
      category = "FUNDADOR";
      continue;
    }
    if (/^Associados Ativos/i.test(line)) {
      category = "ATIVO";
      continue;
    }
    if (/^Associados Afiliados/i.test(line)) {
      category = "AFILIADO";
      continue;
    }
    if (/^Associados Honor/i.test(line)) {
      category = "HONORARIO";
      continue;
    }
    if (skipLine(line)) continue;

    const numbered = line.match(/^(\d+)\s*-\s*(.+)$/);
    if (numbered) {
      const person = personFrom(numbered[2], String(Number(numbered[1])), category, false);
      if (person) people.push(person);
      continue;
    }
    const dashed = line.match(/^-\s+(.+)$/);
    if (dashed && /CPF/i.test(dashed[1])) {
      const person = personFrom(dashed[1], "", category, false);
      if (person) people.push(person);
      continue;
    }
    if (/CPF/i.test(line) && /CANCELADO/i.test(line)) {
      const person = personFrom(line, "", null, true);
      if (person) people.push(person);
    }
  }
  return people;
}
