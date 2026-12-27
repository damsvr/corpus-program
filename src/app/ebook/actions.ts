"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { getEbook, normalizeEmail } from "@/lib/ebooks";
import { normalizeSource } from "@/lib/billing";
import { sendSignup } from "@/lib/signup-notify";

export type EbookFormState = { error?: string } | undefined;

const schema = z.object({
  ebook: z.string(),
  name: z.string().trim().min(1, "Ton prénom est requis").max(80),
  email: z.string().trim().email("E-mail invalide"),
});

/** Enregistre la demande (une par e-mail et par ebook) puis ouvre la page de téléchargement. */
export async function requestEbook(_prev: EbookFormState, fd: FormData): Promise<EbookFormState> {
  const parsed = schema.safeParse({ ebook: fd.get("ebook"), name: fd.get("name"), email: fd.get("email") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const ebook = getEbook(parsed.data.ebook);
  if (!ebook) return { error: "Cet ebook n'existe pas." };

  const email = normalizeEmail(parsed.data.email);
  const optIn = fd.get("marketingOptIn") === "on";
  const source = normalizeSource(String(fd.get("src") ?? ""));

  const existing = await db.ebookLead.findUnique({ where: { ebook_email: { ebook: ebook.slug, email } } });
  const lead = existing
    ? await db.ebookLead.update({
        where: { id: existing.id },
        // On ne retire jamais un accord déjà donné depuis ce formulaire.
        data: { name: parsed.data.name, ...(optIn && { marketingOptIn: true }) },
      })
    : await db.ebookLead.create({
        data: { ebook: ebook.slug, name: parsed.data.name, email, source, marketingOptIn: optIn },
      });

  // Le coach est prévenu (Google Sheet + e-mail), après la réponse : jamais bloquant.
  if (!existing) {
    after(async () => {
      const r = await sendSignup({
        date: lead.createdAt.toISOString(),
        nom: lead.name,
        email: lead.email,
        profil: `Ebook : ${ebook.title}`,
        source: lead.source ? `Ebook (${lead.source})` : "Ebook",
        recontact: lead.marketingOptIn ? "oui" : "non",
        role: "Contact ebook",
      });
      if (!r.ok && !r.error.includes("non configurée")) console.error(`[ebook] ${r.error}`);
    });
  }

  redirect(`/ebook/merci?id=${lead.id}`);
}
