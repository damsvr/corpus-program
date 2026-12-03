"use server";

import { AuthError } from "next-auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { signIn } from "@/auth";
import { db } from "@/lib/db";
import { isCoachEmail } from "@/lib/roles";
import { isLinkOpen } from "@/lib/access";
import { after } from "next/server";
import { PROFILE_META, profileFromKey } from "@/lib/profiles";
import { normalizeSource } from "@/lib/billing";
import { sendSignup, signupRow } from "@/lib/signup-notify";

export type FormState = { error?: string } | undefined;

const loginSchema = z.object({
  email: z.string().email("E-mail invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});

const signupSchema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.string().email("E-mail invalide"),
  password: z.string().min(8, "8 caractères minimum"),
});

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await signIn("credentials", {
      email: parsed.data.email.toLowerCase().trim(),
      password: parsed.data.password,
      redirectTo: "/aujourdhui",
    });
  } catch (e) {
    if (e instanceof AuthError) return { error: "E-mail ou mot de passe incorrect" };
    throw e;
  }
}

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse({
    name: formData.get("name") || undefined,
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // Inscription via un lien d'accès gratuit : profil verrouillé, pas de quiz.
  const code = String(formData.get("code") ?? "");
  const link = code ? await db.accessLink.findUnique({ where: { code } }) : null;
  if (code && (!link || !isLinkOpen(link))) return { error: "Ce lien d'accès n'est plus valable." };
  // Le coach garde le nom et l'e-mail des inscrits du lien pour les recontacter (si accord).
  if (link && !parsed.data.name) return { error: "Ton prénom est requis" };
  const optIn = formData.get("marketingOptIn") === "on";
  // Profil trouvé avec le quiz de la landing (?profil=hybrid) : pas besoin de le refaire.
  const chosen = link ? null : profileFromKey(String(formData.get("profil") ?? ""));
  const source = normalizeSource(String(formData.get("src") ?? "")) ?? (link ? "lien-gratuit" : null);

  const email = parsed.data.email.toLowerCase().trim();
  const exists = await db.user.findUnique({ where: { email } });
  if (exists) return { error: "Un compte existe déjà avec cet e-mail" };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const created = await db.user.create({
    data: {
      email,
      passwordHash,
      name: parsed.data.name,
      role: isCoachEmail(email) ? "COACH" : "ATHLETE",
      ...(link && { accessLinkId: link.id, activeProfile: link.profile }),
      ...(chosen && { activeProfile: chosen }),
      signupSource: source,
      ...(optIn && { marketingOptIn: true, marketingOptInAt: new Date() }),
      prs: { create: {} },
      athlete: { create: {} },
    },
  });

  // Le coach est prévenu de chaque inscription (Google Sheet + e-mail), après la réponse : jamais bloquant.
  after(async () => {
    const r = await sendSignup(
      signupRow({
        createdAt: created.createdAt,
        name: created.name,
        email: created.email,
        role: created.role,
        profileLabel: link ? PROFILE_META[link.profile].label : chosen ? PROFILE_META[chosen].label : null,
        accessLabel: link?.label ?? null,
        origin: created.signupSource,
        marketingOptIn: created.marketingOptIn,
      }),
    );
    if (!r.ok && !r.error.includes("non configurée")) console.error(`[inscription] ${r.error}`);
  });

  try {
    await signIn("credentials", { email, password: parsed.data.password, redirectTo: link || chosen ? "/aujourdhui" : "/onboarding" });
  } catch (e) {
    if (e instanceof AuthError) return { error: "Compte créé, mais la connexion a échoué. Connecte-toi." };
    throw e;
  }
}
