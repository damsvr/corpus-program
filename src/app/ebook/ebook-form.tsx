"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { requestEbook } from "./actions";

const input =
  "w-full rounded-2xl border border-line bg-bg/70 px-5 py-4 text-base text-white placeholder:text-muted/60 outline-none focus:border-brand";

export function EbookForm({ ebook, source }: { ebook: string; source?: string }) {
  const [state, action] = useActionState(requestEbook, undefined);
  return (
    <form action={action} className="space-y-5 rounded-3xl border border-accent bg-card p-6">
      <input type="hidden" name="ebook" value={ebook} />
      {source && <input type="hidden" name="src" value={source} />}
      <label className="block">
        <span className="eyebrow">Prénom</span>
        <input name="name" required autoComplete="given-name" placeholder="Ton prénom" className={`${input} mt-2`} />
      </label>
      <label className="block">
        <span className="eyebrow">E-mail</span>
        <input name="email" type="email" required autoComplete="email" placeholder="ton@email.be" className={`${input} mt-2`} />
      </label>
      <label className="flex items-start gap-3 text-sm text-muted">
        <input type="checkbox" name="marketingOptIn" className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
        <span>J&apos;accepte de recevoir les conseils du coach et les offres Corpus Program par e-mail. Désinscription à tout moment.</span>
      </label>
      {state?.error && (
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {state.error}
        </p>
      )}
      <SubmitButton pendingLabel="Un instant…">Recevoir l&apos;ebook gratuit</SubmitButton>
      <p className="text-xs text-muted">
        Ton prénom et ton e-mail sont transmis au coach, DS Coaching.{" "}
        <Link href="/confidentialite" className="underline">
          Confidentialité
        </Link>
      </p>
    </form>
  );
}
