import { createReadStream, existsSync, statSync } from "fs";
import path from "path";
import { Readable } from "stream";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { privateStoreDir } from "@/lib/store-file";

type Params = { params: Promise<{ token: string }> };

const types: Record<string, string> = {
  ".pdf": "application/pdf",
  ".epub": "application/epub+zip",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

export async function GET(_req: Request, { params }: Params) {
  const { token } = await params;
  if (!/^[a-f0-9]{20,80}$/.test(token)) {
    return NextResponse.json({ error: "Link inválido." }, { status: 400 });
  }
  const line = await prisma.storeOrderLine.findUnique({
    where: { downloadToken: token },
    include: { order: { select: { status: true } }, item: { select: { digitalFileUrl: true, name: true } } },
  });
  if (!line || line.format !== "DIGITAL" || !line.item?.digitalFileUrl) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }
  if (line.order.status === "AGUARDANDO_PAGAMENTO" || line.order.status === "CANCELADO") {
    return NextResponse.json({ error: "O arquivo fica disponível depois do pagamento." }, { status: 403 });
  }

  const stored = line.item.digitalFileUrl;
  if (stored.startsWith("https://")) {
    return NextResponse.redirect(stored);
  }
  if (!/^[\w.-]+$/.test(stored)) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });

  const root = path.resolve(privateStoreDir());
  const fullPath = path.resolve(root, stored);
  const relative = path.relative(root, fullPath);
  if (relative.startsWith("..") || path.isAbsolute(relative) || !existsSync(fullPath)) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }
  const ext = path.extname(fullPath).toLowerCase();
  const stat = statSync(fullPath);
  const stream = Readable.toWeb(createReadStream(fullPath)) as ReadableStream;
  const filename = `${line.name.replace(/[^\w.-]+/g, "-").slice(0, 80) || "obra"}${ext}`;
  return new NextResponse(stream, {
    headers: {
      "Content-Type": types[ext] || "application/octet-stream",
      "Content-Length": String(stat.size),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
