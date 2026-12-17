"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { applySessionRecords } from "../actions";
import type { SessionRecord } from "@/lib/progress";
import { fmtNum } from "@/lib/progress";

const ShareIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);

/**
 * Écran affiché après « Terminer la séance » : récap, records battus (avec mise
 * à jour du PR du profil) et partage de la séance.
 */
export function SessionDone({
  sessionId,
  minutes,
  sets,
  records,
}: {
  sessionId: string;
  minutes: number;
  sets: number;
  records: SessionRecord[];
}) {
  const [pending, start] = useTransition();
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  // Le récap remplace la séance : on l'amène en haut de l'écran (l'en-tête de la page reste au-dessus).
  useEffect(() => top.current?.scrollIntoView({ block: "start" }), []);

  const apply = () =>
    start(async () => {
      setError(null);
      const res = await applySessionRecords(sessionId);
      if (!res.ok) setError("Mise à jour impossible. Réessaie depuis ton profil.");
      else setApplied(true);
    });

  const tile = (value: string, label: string, accent = false) => (
    <div className="rounded-2xl border border-line bg-card px-2 py-3 text-center">
      <p className={`text-2xl font-extrabold ${accent ? "text-accent" : ""}`}>{value}</p>
      <p className="eyebrow mt-0.5">{label}</p>
    </div>
  );

  return (
    <div ref={top} className="scroll-mt-4 space-y-5">
      <div className="pt-4 text-center">
        <div className="grad-accent mx-auto flex size-14 items-center justify-center rounded-full text-black">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12 5 5L20 7" />
          </svg>
        </div>
        <h2 className="mt-4 text-3xl font-extrabold uppercase">Séance terminée</h2>
        <p className="mt-1 text-sm text-muted">Bravo, c&apos;est enregistré.</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {tile(String(minutes), "min")}
        {tile(String(sets), sets > 1 ? "séries" : "série")}
        {tile(String(records.length), records.length > 1 ? "records" : "record", records.length > 0)}
      </div>

      {records.length > 0 && (
        <div className="space-y-3 rounded-3xl border border-accent/50 bg-card p-4">
          <p className="eyebrow !text-accent">Nouveau record</p>
          <ul className="space-y-1.5 text-sm">
            {records.map((r) => (
              <li key={r.field}>
                <span className="font-bold">{r.label} : {fmtNum(r.kg)} kg</span>{" "}
                <span className="text-muted">
                  (+{fmtNum(Math.round((r.kg - r.previous) * 10) / 10)} kg · ancien record {fmtNum(r.previous)} kg)
                </span>
              </li>
            ))}
          </ul>
          {applied ? (
            <p className="text-sm text-accent">✓ Record mis à jour : tes charges en % TM sont recalculées.</p>
          ) : (
            <>
              <button
                type="button"
                onClick={apply}
                disabled={pending}
                className="w-full rounded-full border border-accent px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-accent disabled:opacity-60"
              >
                {pending ? "Mise à jour…" : records.length > 1 ? "Mettre à jour mes records" : "Mettre à jour mon record"}
              </button>
              <p className="text-[0.7rem] text-muted">Tes prochaines charges en % TM seront calculées sur ce nouveau record.</p>
            </>
          )}
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        </div>
      )}

      <div className="space-y-2">
        <Link
          href={`/partager/${sessionId}`}
          className="grad-accent flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-sm font-bold uppercase tracking-[0.14em] text-black"
        >
          <ShareIcon /> Partager ma séance
        </Link>
        <p className="text-center text-[0.7rem] text-muted">Story Instagram, WhatsApp, TikTok…</p>
      </div>

      <div className="flex flex-col items-center gap-3 pt-1 text-[0.7rem] uppercase tracking-[0.12em] text-muted">
        <Link href="/historique" className="underline underline-offset-4">Voir ma progression</Link>
        <Link href="/aujourdhui">Retour à aujourd&apos;hui</Link>
      </div>
    </div>
  );
}
