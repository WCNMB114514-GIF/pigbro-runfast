export const CARD_GOAL = 500;

export type Phase = "story" | "run" | "dead" | "pause" | "finale";

export type Lane = 0 | 1 | 2;

export type Hud = {
  phase: Phase;
  distance: number;
  runCards: number;
  totalCards: number;
  best: number;
  speed: number;
  lane: Lane;
  finaleSeen: boolean;
  muted: boolean;
  newBest: boolean;
  ready: boolean;
};

export type RunnerHandle = {
  beginRun: () => void;
  retry: () => void;
  pause: () => void;
  resume: () => void;
  toStory: () => void;
  rewatch: () => void;
  toggleMute: () => void;
  unlock: () => void;
  left: () => void;
  right: () => void;
  jump: () => void;
  slide: () => void;
  dispose: () => void;
};

export function initialHud(): Hud {
  return {
    phase: "story",
    distance: 0,
    runCards: 0,
    totalCards: 0,
    best: 0,
    speed: 0,
    lane: 1,
    finaleSeen: false,
    muted: false,
    newBest: false,
    ready: false,
  };
}
