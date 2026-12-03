import { auth } from "@/auth";
import { db } from "@/lib/db";
import { csvRow } from "@/lib/contact";
import { PROFILE_META } from "@/lib/profiles";
import { signupRow } from "@/lib/signup-notify";

/**
 * Tous les inscrits en CSV (coach uniquement), mêmes colonnes que la Google Sheet :
 * sert à remplir la feuille avec les comptes créés avant son branchement.
 */
export async function GET() {
  const session = await auth();
  const me = session?.user?.id ? await db.user.findUnique({ where: { id: session.user.id } }) : null;
  if (me?.role !== "COACH") return new Response("Non autorisé", { status: 403 });

  const users = await db.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      name: true,
      email: true,
      role: true,
      marketingOptIn: true,
      activeProfile: true,
      signupSource: true,
      accessLink: { select: { label: true, profile: true } },
    },
  });
  const lines = [
    csvRow(["Date", "Nom", "E-mail", "Profil", "Source", "Recontact", "Rôle"]),
    ...users.map((u) => {
      const r = signupRow({
        ...u,
        profileLabel: PROFILE_META[u.accessLink?.profile ?? u.activeProfile].label,
        accessLabel: u.accessLink?.label ?? null,
        origin: u.signupSource,
      });
      return csvRow([r.date.slice(0, 10), r.nom, r.email, r.profil, r.source, r.recontact, r.role]);
    }),
  ];
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="inscrits-corpus-program-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
