import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { CARD_GOAL, initialHud, type Hud, type RunnerHandle } from "@/game/types";

const STORY = "登哥和肠哥约定在12月24号在二中展开决战，现在登哥正在前往应战";

export function GameScreen() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<RunnerHandle | null>(null);
  const [hud, setHud] = useState<Hud>(initialHud);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let engine: RunnerHandle | null = null;
    void import("@/game/engine").then(({ createRunner }) => {
      if (cancelled || !canvasRef.current) return;
      engine = createRunner(canvasRef.current, setHud);
      engineRef.current = engine;
    });
    return () => {
      cancelled = true;
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const eng = () => engineRef.current;

  return (
    <main className="game-root relative h-dvh w-full overflow-hidden bg-bg text-fg">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        aria-label="登哥快跑赛道"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg/80 via-transparent to-bg/30" />

      <button
        type="button"
        aria-label={hud.muted ? "打开声音" : "关闭声音"}
        className={
          hud.phase === "run"
            ? "pointer-events-auto absolute top-28 right-4 z-20 grid h-11 w-11 place-items-center rounded-full border border-border bg-surface/80 text-fg"
            : "pointer-events-auto absolute top-4 right-4 z-20 grid h-11 w-11 place-items-center rounded-full border border-border bg-surface/80 text-fg"
        }
        onClick={() => eng()?.toggleMute()}
      >
        {hud.muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
      </button>

      {hud.phase === "story" && (
        <Story hud={hud} onStart={() => eng()?.beginRun()} onRewatch={() => eng()?.rewatch()} />
      )}
      {hud.phase === "run" && <RunHud hud={hud} onPause={() => eng()?.pause()} />}
      {hud.phase === "pause" && (
        <Modal
          kicker="暂停"
          title="喘口气"
          body="二中还在前面。左右换道，跳过矮障，滑过横杆。"
          primary="继续跑"
          onPrimary={() => eng()?.resume()}
          secondary="返回街头"
          onSecondary={() => eng()?.toStory()}
        />
      )}
      {hud.phase === "dead" && (
        <Modal
          kicker="没躲开"
          title="还没到二中"
          body={
            hud.newBest
              ? `新纪录 ${Math.floor(hud.distance)} 米。这局拾到 ${hud.runCards} 张卡片。`
              : `跑了 ${Math.floor(hud.distance)} 米，这局 ${hud.runCards} 张。累计 ${hud.totalCards} / ${CARD_GOAL}。`
          }
          primary="再跑一程"
          onPrimary={() => eng()?.retry()}
          secondary="返回街头"
          onSecondary={() => eng()?.toStory()}
        />
      )}
      {hud.phase === "finale" && (
        <Finale hud={hud} onRun={() => eng()?.beginRun()} onStory={() => eng()?.toStory()} />
      )}

      {(hud.phase === "run" || hud.phase === "pause") && (
        <div className="touch-dock pointer-events-none absolute inset-x-0 bottom-0 z-20 safe-bottom flex items-end justify-between p-4">
          <div className="pointer-events-auto flex gap-3">
            <Pad label="向左换道" onPress={() => eng()?.left()}>
              <ChevronLeft className="size-7" />
            </Pad>
            <Pad label="向右换道" onPress={() => eng()?.right()}>
              <ChevronRight className="size-7" />
            </Pad>
          </div>
          <div className="pointer-events-auto flex gap-3">
            <Pad label="滑铲" onPress={() => eng()?.slide()}>
              <ArrowDown className="size-7" />
            </Pad>
            <Pad label="跳跃" onPress={() => eng()?.jump()}>
              <ArrowUp className="size-7" />
            </Pad>
          </div>
        </div>
      )}
    </main>
  );
}

function Story({
  hud,
  onStart,
  onRewatch,
}: {
  hud: Hud;
  onStart: () => void;
  onRewatch: () => void;
}) {
  const progress = Math.min(100, (hud.totalCards / CARD_GOAL) * 100);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col">
      <header className="p-4 sm:p-8">
        <p className="text-sm font-medium tracking-widest text-primary">12月24日 · 二中</p>
        <h1 className="title-shadow mt-2 font-display text-5xl leading-none sm:text-7xl">
          登哥快跑
        </h1>
        <div className="mt-3 h-1 w-14 bg-accent" />
      </header>
      <div className="flex-1" />
      <div className="pointer-events-auto w-full max-w-lg safe-bottom p-4 sm:p-8">
        <section className="relative rounded-2xl border border-border bg-surface/90 p-4 shadow-2xl backdrop-blur-md sm:p-5">
          <div
            className="absolute top-4 right-4 grid size-12 rotate-6 place-items-center border-2 border-danger font-display text-lg text-danger"
            aria-hidden="true"
          >
            决
          </div>
          <p className="pr-14 text-base leading-relaxed text-fg">{STORY}</p>
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs text-muted">
              <span>决战进度</span>
              <span className="tabular-nums">
                {hud.totalCards} / {CARD_GOAL}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-border">
              <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <button
            type="button"
            className="mt-4 h-14 w-full rounded-xl bg-primary text-lg font-medium text-bg"
            onClick={onStart}
          >
            前往应战
          </button>
          {hud.finaleSeen && (
            <button
              type="button"
              className="mt-2 h-12 w-full rounded-xl border border-border text-fg"
              onClick={onRewatch}
            >
              重温决战
            </button>
          )}
          <p className="fine-only mt-3 text-center text-xs text-muted">
            A / D 换道 · W 跳跃 · S 滑铲
          </p>
          <p className="coarse-only mt-3 text-center text-xs text-muted">
            左右滑动换道，上滑跳跃，下滑滑铲
          </p>
          {hud.best > 1 && (
            <p className="mt-1 text-center text-xs text-muted tabular-nums">最远 {hud.best} 米</p>
          )}
        </section>
      </div>
    </div>
  );
}

function RunHud({ hud, onPause }: { hud: Hud; onPause: () => void }) {
  const progress = Math.min(100, (hud.totalCards / CARD_GOAL) * 100);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-4">
      <div className="flex items-start justify-between gap-3 pr-14">
        <div>
          <p className="text-xs tracking-widest text-muted">路程</p>
          <p className="font-display text-4xl leading-none tabular-nums">
            {Math.floor(hud.distance)}
            <span className="ml-1 text-base text-muted">米</span>
          </p>
          <LanePips lane={hud.lane} />
        </div>
        <div className="text-right">
          <p className="text-xs tracking-widest text-accent">卡片</p>
          <p className="font-display text-4xl leading-none text-accent tabular-nums">
            {hud.totalCards}
            <span className="text-base text-muted">/{CARD_GOAL}</span>
          </p>
          <div className="mt-2 ml-auto h-1.5 w-28 overflow-hidden rounded-full bg-border">
            <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted tabular-nums">本局 {hud.runCards}</p>
        </div>
      </div>
      <button
        type="button"
        aria-label="暂停"
        className="pointer-events-auto absolute top-16 left-1/2 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full border border-border bg-surface/80"
        onClick={onPause}
      >
        <Pause className="size-5" />
      </button>
      <p className="fine-only pointer-events-none absolute inset-x-0 top-28 text-center text-xs text-muted">
        {hud.distance < 80 ? "左右换道，跳过黄栏，滑过青绿横杆" : "A D 换道 · W 跳 · S 滑"}
      </p>
    </div>
  );
}

function LanePips({ lane }: { lane: number }) {
  return (
    <div className="mt-2 flex gap-1" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={
            i === lane ? "h-1.5 w-6 rounded-full bg-primary" : "h-1.5 w-6 rounded-full bg-border"
          }
        />
      ))}
    </div>
  );
}

function Modal({
  kicker,
  title,
  body,
  primary,
  onPrimary,
  secondary,
  onSecondary,
}: {
  kicker: string;
  title: string;
  body: string;
  primary: string;
  onPrimary: () => void;
  secondary: string;
  onSecondary: () => void;
}) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/50 p-4">
      <section className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 text-center shadow-2xl">
        <p className="text-sm tracking-widest text-danger">{kicker}</p>
        <h2 className="mt-1 font-display text-4xl">{title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">{body}</p>
        <button
          type="button"
          className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary font-medium text-bg"
          onClick={onPrimary}
        >
          <RotateCcw className="size-4" />
          {primary}
        </button>
        <button
          type="button"
          className="mt-2 h-12 w-full rounded-xl border border-border"
          onClick={onSecondary}
        >
          {secondary}
        </button>
      </section>
    </div>
  );
}

function Finale({ hud, onRun, onStory }: { hud: Hud; onRun: () => void; onStory: () => void }) {
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-bg/80">
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-8">
        <p className="text-sm tracking-widest text-primary">12月24日 · 二中操场</p>
        <h2 className="font-display text-5xl leading-none">决战开场</h2>
        <p className="text-base leading-relaxed text-fg">
          五百张卡片集齐。登哥推开二中的铁门，操场的灯一盏盏亮起来。肠哥站在球门线上，呼出一口白气。
        </p>
        <BattleFilm />
        <p className="text-xs text-muted">
          累计 {hud.totalCards} 张 · 跑了 {Math.floor(hud.distance)} 米
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="h-12 min-h-12 flex-1 rounded-xl bg-primary font-medium text-bg"
            onClick={onRun}
          >
            再跑一程
          </button>
          <button
            type="button"
            className="h-12 min-h-12 flex-1 rounded-xl border border-border"
            onClick={onStory}
          >
            返回街头
          </button>
        </div>
      </div>
    </div>
  );
}

function BattleFilm() {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "empty">("loading");

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const ready = () => setState("ready");
    const missing = () => setState("empty");
    video.addEventListener("loadeddata", ready);
    video.addEventListener("error", missing);
    return () => {
      video.removeEventListener("loadeddata", ready);
      video.removeEventListener("error", missing);
    };
  }, []);

  useEffect(() => {
    if (state !== "ready") return;
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    void video.play().catch(() => undefined);
  }, [state]);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-bg">
      <div className="relative aspect-video w-full">
        <video
          ref={ref}
          className={state === "ready" ? "h-full w-full bg-bg" : "hidden"}
          src={`${import.meta.env.BASE_URL}battle.mp4`}
          playsInline
          controls
          preload="auto"
        />
        {state !== "ready" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg px-6 text-center">
            <FilmHoles />
            <p className="font-display text-3xl">决战影像</p>
            <p className="text-sm text-muted">12月24日 · 二中操场</p>
            <p className="text-xs text-muted">银幕已留好，录像接上就会在这里播放</p>
          </div>
        )}
        {state === "ready" && <Unmute videoRef={ref} />}
      </div>
    </div>
  );
}

function Unmute({ videoRef }: { videoRef: RefObject<HTMLVideoElement | null> }) {
  const [muted, setMuted] = useState(true);
  if (!muted) return null;
  return (
    <button
      type="button"
      className="absolute bottom-3 left-3 flex h-11 items-center gap-1 rounded-full bg-surface/90 px-3 text-xs text-fg"
      onClick={() => {
        const video = videoRef.current;
        if (!video) return;
        video.muted = false;
        void video.play().catch(() => undefined);
        setMuted(false);
      }}
    >
      <Play className="size-3" />
      打开声音
    </button>
  );
}

function FilmHoles() {
  return (
    <div
      className="absolute inset-y-0 left-0 flex w-4 flex-col justify-around py-2"
      aria-hidden="true"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="mx-auto h-3 w-2 rounded-sm bg-border" />
      ))}
    </div>
  );
}

function Pad({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="grid h-16 w-16 place-items-center rounded-2xl border border-border bg-surface/90 text-fg"
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
    >
      {children}
    </button>
  );
}
