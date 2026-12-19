import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { downloadName, getEbook } from "@/lib/ebooks";

/** Sert le PDF à la personne qui l'a demandé sur /ebook (id de la demande), et compte les téléchargements. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lead = await db.ebookLead.findUnique({ where: { id } });
  const ebook = getEbook(lead?.ebook);
  if (!lead || !ebook) return new Response("Lien introuvable. Refais la demande sur /ebook.", { status: 404 });

  const pdf = await readFile(path.join(process.cwd(), "src/assets/ebooks", ebook.file));
  await db.ebookLead.update({ where: { id }, data: { downloads: { increment: 1 } } });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${downloadName(ebook)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
