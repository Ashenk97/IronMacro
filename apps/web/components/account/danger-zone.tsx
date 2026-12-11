"use client";

import { useState } from "react";

import { createClient } from "@/lib/supabase/client";

const PHRASE = "DELETE IRON MACRO";

export function DangerZone() {
  const [phrase, setPhrase] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const armed = phrase.trim() === PHRASE && !pending;

  async function purge() {
    if (phrase.trim() !== PHRASE || pending) return;
    setPending(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setMessage("Sign in before deleting this account.");
        setPending(false);
        return;
      }
      const { error } = await supabase.functions.invoke("delete-account", {
        body: { confirmation: PHRASE },
      });
      if (error) {
        setMessage("The account was not deleted. Try again.");
        setPending(false);
        return;
      }
      await supabase.auth.signOut();
      window.location.assign("/login");
    } catch {
      setMessage("The account was not deleted. Try again.");
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="danger-zone-title"
      className="w-full max-w-lg rounded-3xl border border-[#27272A] bg-[#0A0A0A] px-10 py-10"
    >
      <p className="font-sans text-[11px] tracking-[0.18em] text-[#EF4444]">DANGER ZONE</p>
      <h2 id="danger-zone-title" className="mt-3 font-sans text-xl font-semibold tracking-tight text-[#E6E6E6]">
        Delete your account
      </h2>
      <p className="mt-3 font-sans text-sm leading-6 text-[#A3A3A3]">
        This permanently deletes your workouts, meals, supplements, recipes, body measurements, and profile, then
        removes the sign-in. Shared foods and exercises stay. Type {PHRASE} to confirm.
      </p>
      <label className="mt-6 block font-sans text-[11px] tracking-[0.14em] text-[#A3A3A3]" htmlFor="delete-confirmation">
        Confirmation
      </label>
      <input
        id="delete-confirmation"
        value={phrase}
        onChange={(event) => setPhrase(event.target.value)}
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        className="mt-2 h-10 w-full rounded-lg border border-[#27272A] bg-[#000000] px-3 font-mono text-sm text-[#E6E6E6] tabular-nums outline-none"
      />
      <button
        type="button"
        disabled={!armed}
        onClick={() => void purge()}
        className="mt-4 rounded-lg border border-[#27272A] bg-transparent px-4 py-2 font-sans text-sm text-[#EF4444] disabled:opacity-40"
      >
        {pending ? "Deleting…" : "Delete account"}
      </button>
      {message ? <p className="mt-3 font-sans text-sm text-[#EF4444]">{message}</p> : null}
    </section>
  );
}
