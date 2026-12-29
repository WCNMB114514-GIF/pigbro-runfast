import { CARD_GOAL } from "@/game/types";

const KEY = "dengge-run.v1";

export type SaveData = {
  v: 1;
  cards: number;
  best: number;
  finaleSeen: boolean;
  muted: boolean;
};

function clampInt(value: unknown, min: number, max: number) {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : 0;
  return Math.min(max, Math.max(min, n));
}

export function blankSave(): SaveData {
  return { v: 1, cards: 0, best: 0, finaleSeen: false, muted: false };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (parsed.v !== 1) return blankSave();
    const cards = clampInt(parsed.cards, 0, 1_000_000);
    return {
      v: 1,
      cards,
      best: clampInt(parsed.best, 0, 1_000_000_000),
      finaleSeen: Boolean(parsed.finaleSeen) || cards >= CARD_GOAL,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return blankSave();
  }
}

export function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* private mode / quota — the run still plays */
  }
}
