"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { signOut } from "@/auth";
import { db } from "@/lib/db";
import { PROFILE_KEYS } from "@/lib/profiles";
import { requireCoach, requireUser } from "@/lib/session";
import { endOfDay, newAccessCode } from "@/lib/access";
import { parseMonday } from "@/lib/week-label";
import { sendSignup, signupRow } from "@/lib/signup-notify";
import { normalizeSessionsPerWeek } from "@/lib/session-plan";
import { parseMmss } from "@/lib/progress";
import type { SaveState } from "@/components/save-form";

const kg = z
  .string()
  .transform((s) => s.replace(",", ".").trim())
  .pipe(z.union([z.literal(""), z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Valeur en kg invalide")]))
  .transform((s) => (s === "" ? null : parseFloat(s)));

const mmss = z
  .string()
  .trim()
  .pipe(z.union([z.literal(""), z.string().regex(/^\d{1,2}:[0-5]\d$/, "Temps invalide : minutes puis secondes de 0 à 59 (ex. 7 min 45 s)")]))
  .transform((s) => (s === "" ? null : s));

const prsSchema = z.object({
  arracheKg: kg,
  epauleJeteKg: kg,
  backSquatKg: kg,
  frontSquatKg: kg,
  souleveDeTerreKg: kg,
  developpeCoucheKg: kg,
  developpeMilitaireKg: kg,
  poidsDeCorpsKg: kg,
  row2000m: mmss,
  course5km: mmss,
});

export async function savePrs(_p: SaveState, fd: FormData): Promise<SaveState> {
  const user = await requireUser();
  const raw = Object.fromEntries(Object.keys(prsSchema.shape).map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = prsSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const before = await db.prs.findUnique({ where: { userId: user.id } });
  await db.prs.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...parsed.data },
    update: parsed.data,
  });
  // Historique des records (courbes de progression) : une ligne par valeur modifiée.
  const changed = Object.entries(parsed.data).flatMap(([field, v]) => {
    if (v === null || v === (before?.[field as keyof typeof parsed.data] ?? null)) return [];
    const value = typeof v === "number" ? v : parseMmss(v);
    return value === null ? [] : [{ userId: user.id, field, value, source: "profil" }];
  });
  if (changed.length) await db.prHistory.createMany({ data: changed });
  revalidatePath("/profil");
  revalidatePath("/historique");
  return { ok: true };
}

const athleteSchema = z.object({
  limitations: z.string().max(1000),
  pointsFaibles: z.string().max(1000),
  mouvementsBloquants: z.string().max(1000),
  palierMateriel: z.enum(["SALLE_COMPLETE", "MINIMALISTE", "DEPLACEMENT"]),
  joursDisponibles: z.array(z.enum(["lun", "mar", "mer", "jeu", "ven", "sam", "dim"])),
});

export async function saveAthlete(_p: SaveState, fd: FormData): Promise<SaveState> {
  const user = await requireUser();
  const parsed = athleteSchema.safeParse({
    limitations: String(fd.get("limitations") ?? ""),
    pointsFaibles: String(fd.get("pointsFaibles") ?? ""),
    mouvementsBloquants: String(fd.get("mouvementsBloquants") ?? ""),
    palierMateriel: String(fd.get("palierMateriel") ?? "SALLE_COMPLETE"),
    joursDisponibles: fd.getAll("joursDisponibles").map(String),
  });
  if (!parsed.success) return { error: "Données invalides" };
  await db.athleteProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...parsed.data },
    update: parsed.data,
  });
  revalidatePath("/profil");
  return { ok: true };
}

export async function setProfile(fd: FormData) {
  const user = await requireUser();
  const p = String(fd.get("profile"));
  if (!(PROFILE_KEYS as readonly string[]).includes(p)) return;
  // Inscrit via un lien d'accès gratuit : profil verrouillé sur celui du lien.
  if (user.accessLinkId) return;
  // Le quiz propose aussi le nombre de séances par semaine (3, 4 ou 5).
  const freq = fd.get("sessionsPerWeek");
  await db.user.update({
    where: { id: user.id },
    data: {
      activeProfile: p as (typeof PROFILE_KEYS)[number],
      ...(freq !== null ? { sessionsPerWeek: normalizeSessionsPerWeek(Number(freq)) } : {}),
    },
  });
  revalidatePath("/", "layout");
}

export async function saveFrequency(_p: SaveState, fd: FormData): Promise<SaveState> {
  const user = await requireUser();
  await db.user.update({
    where: { id: user.id },
    data: { sessionsPerWeek: normalizeSessionsPerWeek(Number(fd.get("sessionsPerWeek"))) },
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Calage d'un cycle sur le calendrier : lundi de la semaine 1 (vide = retire les dates). */
export async function saveCycleStart(_p: SaveState, fd: FormData): Promise<SaveState> {
  const user = await requireCoach();
  const blocNumero = Number(fd.get("blocNumero"));
  if (!Number.isInteger(blocNumero) || blocNumero < 1) return { error: "Cycle invalide" };
  const raw = String(fd.get("startsOn") ?? "").trim();
  if (!raw) {
    await db.cycleCalendar.deleteMany({ where: { userId: user.id, blocNumero } });
  } else {
    const startsOn = parseMonday(raw);
    if (!startsOn) return { error: "Choisis un lundi : les semaines vont du lundi au dimanche." };
    await db.cycleCalendar.upsert({
      where: { userId_blocNumero: { userId: user.id, blocNumero } },
      create: { userId: user.id, blocNumero, startsOn },
      update: { startsOn },
    });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Envoie une ligne de test à la Google Sheet des inscriptions (vérifie le branchement). */
export async function testSignupSheet(_p: SaveState): Promise<SaveState> {
  const user = await requireCoach();
  const r = await sendSignup(
    signupRow({
      createdAt: new Date(),
      name: "TEST — à supprimer",
      email: user.email,
      role: "ATHLETE",
      profileLabel: null,
      accessLabel: null,
      marketingOptIn: false,
    }),
    { test: true },
  );
  return r.ok ? { ok: true } : { error: r.error };
}

const accessLinkSchema = z
  .object({
    label: z.string().trim().min(1, "Nom du cycle requis").max(60),
    blocDebut: z.coerce.number().int().min(1, "Bloc de début invalide"),
    blocFin: z.coerce.number().int().min(1, "Bloc de fin invalide"),
    endsAt: z.string().transform((s, ctx) => endOfDay(s) ?? (ctx.addIssue({ code: "custom", message: "Date de fin invalide" }), z.NEVER)),
    active: z.boolean(),
  })
  .refine((v) => v.blocFin >= v.blocDebut, "Le bloc de fin doit suivre le bloc de début");

/** Lien d'accès gratuit Hybrid (un seul, pour le cycle en cours) — créé au premier enregistrement. */
export async function saveAccessLink(_p: SaveState, fd: FormData): Promise<SaveState> {
  await requireCoach();
  const parsed = accessLinkSchema.safeParse({
    label: String(fd.get("label") ?? ""),
    blocDebut: fd.get("blocDebut"),
    blocFin: fd.get("blocFin"),
    endsAt: String(fd.get("endsAt") ?? ""),
    active: fd.get("active") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const existing = await db.accessLink.findFirst({ where: { profile: "HYBRID" }, orderBy: { createdAt: "desc" } });
  if (existing) {
    await db.accessLink.update({ where: { id: existing.id }, data: parsed.data });
  } else {
    // Préfixe lisible = dernier mot du nom (« Préparation TyRun » → tyrun-3f9a1c2e).
    const words = parsed.data.label.normalize("NFD").replace(/[^a-zA-Z0-9 ]+/g, "").toLowerCase().split(/\s+/);
    const slug = words.filter(Boolean).pop()?.slice(0, 20) || "acces";
    await db.accessLink.create({ data: { ...parsed.data, profile: "HYBRID", code: newAccessCode(slug) } });
  }
  revalidatePath("/profil");
  return { ok: true };
}

/** Accord pour être recontacté par e-mail (inscrits d'un lien d'accès gratuit), révocable. */
export async function saveMarketing(_p: SaveState, fd: FormData): Promise<SaveState> {
  const user = await requireUser();
  const optIn = fd.get("marketingOptIn") === "on";
  await db.user.update({
    where: { id: user.id },
    data: { marketingOptIn: optIn, marketingOptInAt: optIn ? (user.marketingOptInAt ?? new Date()) : null },
  });
  revalidatePath("/profil");
  return { ok: true };
}

export async function saveReminder(_p: SaveState, fd: FormData): Promise<SaveState> {
  const user = await requireUser();
  const t = String(fd.get("reminderTime") ?? "");
  if (t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return { error: "Heure invalide" };
  await db.user.update({ where: { id: user.id }, data: { reminderTime: t || null } });
  revalidatePath("/profil");
  return { ok: true };
}

export async function logout() {
  await signOut({ redirectTo: "/login" });
}
