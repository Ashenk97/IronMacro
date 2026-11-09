"use client";

import { create } from "zustand";

import { loadSupplementDay, saveDefaultStack, setSupplementTaken } from "@/lib/nutrition-db";
import { DEFAULT_DAILY_STACK, isStackSlug, type StackSlug } from "@/lib/nutrition";

interface SupplementStackState {
  day: string | null;
  ready: boolean;
  saving: boolean;
  configured: boolean;
  signedIn: boolean;
  taken: Record<string, boolean>;
  draftDefaults: StackSlug[];
  stackSaved: boolean;
  notice: string | null;
  hydrate: (day: string) => Promise<void>;
  toggleTaken: (slug: string) => Promise<void>;
  toggleDraft: (slug: StackSlug) => void;
  saveDraft: () => Promise<void>;
}

let hydrateGeneration = 0;
const takenRequests: Record<string, number> = {};

export const useSupplementStack = create<SupplementStackState>((set, get) => ({
  day: null,
  ready: false,
  saving: false,
  configured: false,
  signedIn: false,
  taken: {},
  draftDefaults: [...DEFAULT_DAILY_STACK],
  stackSaved: false,
  notice: null,

  async hydrate(day) {
    const generation = ++hydrateGeneration;
    set({ day, ready: false });
    const snapshot = await loadSupplementDay(day);
    if (generation !== hydrateGeneration) return;
    set({
      day,
      ready: true,
      configured: snapshot.configured,
      signedIn: snapshot.signedIn,
      taken: snapshot.taken,
      stackSaved: snapshot.stackSaved,
      draftDefaults: snapshot.stackSaved ? snapshot.savedDefaults : [...DEFAULT_DAILY_STACK],
      notice: snapshot.notice,
    });
  },

  async toggleTaken(slug) {
    const day = get().day;
    if (!day || !isStackSlug(slug)) return;
    const previous = get().taken[slug] === true;
    const nextTaken = !previous;
    const request = (takenRequests[slug] ?? 0) + 1;
    takenRequests[slug] = request;
    set({
      taken: { ...get().taken, [slug]: nextTaken },
      notice: null,
    });

    try {
      await setSupplementTaken(slug, day, nextTaken);
    } catch (error) {
      if (takenRequests[slug] !== request || get().day !== day) return;
      set({
        taken: { ...get().taken, [slug]: previous },
        notice: error instanceof Error ? error.message : "Could not save that check.",
      });
    }
  },

  toggleDraft(slug) {
    const current = get().draftDefaults;
    const draftDefaults = current.includes(slug)
      ? current.filter((entry) => entry !== slug)
      : [...current, slug];
    set({ draftDefaults });
  },

  async saveDraft() {
    const day = get().day;
    set({ saving: true, notice: null });
    try {
      await saveDefaultStack(get().draftDefaults);
      if (day) {
        const snapshot = await loadSupplementDay(day);
        set({
          saving: false,
          ready: true,
          configured: snapshot.configured,
          signedIn: snapshot.signedIn,
          taken: snapshot.taken,
          stackSaved: true,
          draftDefaults: snapshot.savedDefaults,
          notice: snapshot.notice ?? "Default daily stack saved.",
        });
        return;
      }
      set({ saving: false, stackSaved: true, notice: "Default daily stack saved." });
    } catch (error) {
      set({
        saving: false,
        notice: error instanceof Error ? error.message : "Could not save the default stack.",
      });
    }
  },
}));
