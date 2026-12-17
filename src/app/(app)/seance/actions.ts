"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { programOwnerId } from "@/lib/program";
import { getAccess } from "@/lib/access";
import { COMMENT_MAX_CHARS } from "@/lib/voice";
import { readSets, sessionRecords, type SessionRecord } from "@/lib/progress";

const payload = z.object({
  dayId: z.string().min(1),
  module: z.enum(["CHARGE", "VOLUME", "MOTEUR"]).nullable(),
  startedAt: z.number(),
  logs: z.array(
    z.object({
      exerciceId: z.string().min(1),
      sets: z.array(z.object({ kg: z.number().nullable(), reps: z.number().nullable(), done: z.boolean() })),
    }),
  ),
  wodScore: z.string().trim().min(1).max(200).nullable().optional(),
  comment: z.string().trim().max(COMMENT_MAX_CHARS).nullable().optional(),
});

export type FinishInput = z.infer<typeof payload>;

export async function finishSession(
  input: FinishInput,
): Promise<{ ok: boolean; error?: string; sessionId?: string; records?: SessionRecord[] }> {
  const user = await requireUser();
  const parsed = payload.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Données de séance invalides" };
  const { dayId, module, startedAt, logs, wodScore, comment } = parsed.data;
  const [ownerId, access] = await Promise.all([programOwnerId(user), getAccess(user)]);

  const day = await db.day.findFirst({
    where: { id: dayId, week: { AND: [access.weekWhere, { program: { userId: ownerId } }] } },
    include: { blocs: { include: { exercices: { select: { id: true, nom: true } } } } },
  });
  if (!day) return { ok: false, error: "Séance introuvable" };

  const validIds = new Set(
    day.blocs.filter((b) => (module ? b.module === module : true)).flatMap((b) => b.exercices.map((e) => e.id)),
  );
  const clean = logs.filter((l) => validIds.has(l.exerciceId));

  const volumeKg = clean.reduce(
    (a, l) => a + l.sets.reduce((s, x) => s + (x.done && x.kg && x.reps ? x.kg * x.reps : 0), 0),
    0,
  );
  const now = new Date();
  const durationMin = Math.max(1, Math.round((now.getTime() - startedAt) / 60000));

  const session = await db.sessionLog.create({
    data: {
      userId: user.id,
      dayId,
      module,
      startedAt: new Date(startedAt),
      endedAt: now,
      durationMin,
      volumeKg: Math.round(volumeKg * 10) / 10,
      wodScore: wodScore ?? null,
      comment: comment || null,
      exerciceLogs: { create: clean.map((l) => ({ exerciceId: l.exerciceId, sets: l.sets })) },
    },
  });

  // Records battus (PR du profil dépassés) : l'écran de fin propose de les mettre à jour.
  const names = new Map(day.blocs.flatMap((b) => b.exercices.map((e) => [e.id, e.nom] as const)));
  const prs = await db.prs.findUnique({ where: { userId: user.id } });
  const records = sessionRecords(
    clean.map((l) => ({ nom: names.get(l.exerciceId) ?? "", sets: l.sets })),
    prs,
  );

  revalidatePath("/", "layout");
  return { ok: true, sessionId: session.id, records };
}

/**
 * « Mettre à jour mon record » : recalcule depuis la séance enregistrée (jamais
 * depuis des valeurs envoyées par le navigateur) et ne fait que monter un PR.
 */
export async function applySessionRecords(sessionId: string): Promise<{ ok: boolean; updated: SessionRecord[] }> {
  const user = await requireUser();
  const session = await db.sessionLog.findFirst({
    where: { id: sessionId, userId: user.id },
    include: { exerciceLogs: { include: { exercice: { select: { nom: true } } } } },
  });
  if (!session) return { ok: false, updated: [] };
  const prs = await db.prs.findUnique({ where: { userId: user.id } });
  const updated = sessionRecords(
    session.exerciceLogs.map((l) => ({ nom: l.exercice.nom, sets: readSets(l.sets) })),
    prs,
  );
  if (updated.length === 0) return { ok: true, updated };
  await db.$transaction([
    db.prs.update({
      where: { userId: user.id },
      data: Object.fromEntries(updated.map((r) => [r.field, r.kg])),
    }),
    db.prHistory.createMany({
      data: updated.map((r) => ({ userId: user.id, field: r.field, value: r.kg, source: "seance" })),
    }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, updated };
}
