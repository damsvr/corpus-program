import { auth } from "@/auth";
import { db } from "@/lib/db";
import { csvRow } from "@/lib/contact";

/** Export CSV des contacts ebook (coach uniquement). La colonne « Accord » dit qui accepte d'être recontacté. */
export async function GET() {
  const session = await auth();
  const me = session?.user?.id ? await db.user.findUnique({ where: { id: session.user.id } }) : null;
  if (me?.role !== "COACH") return new Response("Non autorisé", { status: 403 });

  const leads = await db.ebookLead.findMany({ orderBy: { createdAt: "asc" } });
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const lines = [
    csvRow(["Prénom", "E-mail", "Ebook", "Provenance", "Accord conseils et offres", "Téléchargements", "Demandé le"]),
    ...leads.map((l) => csvRow([l.name, l.email, l.ebook, l.source, l.marketingOptIn ? "oui" : "non", String(l.downloads), day(l.createdAt)])),
  ];
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="contacts-ebook-${day(new Date())}.csv"`,
    },
  });
}
