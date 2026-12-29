import * as THREE from "three";
import { GameAudio } from "@/game/audio";
import { loadSave, writeSave, type SaveData } from "@/game/persist";
import {
  makeBadgeTexture,
  makeBuildingTexture,
  makeCardTexture,
  makeCartTexture,
  makeGateTexture,
  makeGlowTexture,
  makeRoadTexture,
  makeSkyTexture,
  makeStripeTexture,
} from "@/game/textures";
import { CARD_GOAL, type Hud, type Lane, type Phase, type RunnerHandle } from "@/game/types";

const LANE_X = [-2.45, 0, 2.45] as const;
const BASE_SPEED = 16;
const MAX_SPEED = 33;
const STEP = 1 / 60;
const SPAWN_AHEAD = 74;
const DESPAWN = 14;
const JUMP_V = 8.6;
const GRAVITY = 23;

type ObstacleKind = "block" | "low" | "high";

type Obstacle = {
  group: THREE.Group;
  kind: ObstacleKind;
  lane: Lane;
  z: number;
  active: boolean;
};

type CardEnt = {
  mesh: THREE.Group;
  lane: Lane;
  z: number;
  spin: number;
  active: boolean;
};

type Building = { x: number; z: number; w: number; h: number; d: number };
type DioramaProp = { mesh: THREE.Object3D; z: number; origin: number };

type ControlsProbe = {
  getYaw: () => number;
  getSpeed: () => number;
  setKeys?: (codes: string[]) => void;
  setSteer?: (v: number) => void;
  getLane?: () => number;
  getX?: () => number;
  getPhase?: () => string;
  grantCards?: (n: number) => void;
};

declare global {
  interface Window {
    __controlsTest?: ControlsProbe;
  }
}

function shuffledLanes(): Lane[] {
  const lanes: Lane[] = [0, 1, 2];
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = lanes[i] ?? 0;
    lanes[i] = lanes[j] ?? 0;
    lanes[j] = swap;
  }
  return lanes;
}

export function createRunner(canvas: HTMLCanvasElement, onHud: (hud: Hud) => void): RunnerHandle {
  return new Runner(canvas, onHud);
}

class Runner implements RunnerHandle {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private audio = new GameAudio();
  private save: SaveData;
  private onHud: (hud: Hud) => void;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private time = 0;
  private runPhase = 0;
  private reduceMotion = false;

  private phase: Phase = "story";
  private lane: Lane = 1;
  private playerX = 0;
  private playerY = 0;
  private vy = 0;
  private slideT = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private speed = 0;
  private distance = 0;
  private runCards = 0;
  private cardChain = 0;
  private chainTime = 0;
  private nextMark = 40;
  private patternIndex = 0;
  private shake = 0;
  private newBest = false;
  private bestAtRun = 0;
  private musicClock = 0;
  private saveClock = 0;
  private hudClock = 0;
  private deadSpin = 0;
  private disposed = false;

  private held = new Set<string>();
  private downPrev = new Set<string>();
  private analogSteer = 0;
  private prevAnalog = 0;

  private player = new THREE.Group();
  private shadow: THREE.Mesh;
  private parts!: {
    legL: THREE.Group;
    legR: THREE.Group;
    armL: THREE.Group;
    armR: THREE.Group;
    scarf: THREE.Mesh;
  };

  private obstacles: Obstacle[] = [];
  private cards: CardEnt[] = [];
  private buildings: Building[] = [];
  private buildingMesh!: THREE.InstancedMesh;
  private buildingSpan = 144;
  private dummy = new THREE.Object3D();
  private roadMat!: THREE.MeshStandardMaterial;
  private diorama: DioramaProp[] = [];
  private dioramaGroup = new THREE.Group();
  private gate = new THREE.Group();
  private gateZ = -34;
  private snowPos!: Float32Array;
  private snowAttr!: THREE.BufferAttribute;
  private lamps: { mesh: THREE.Group; z: number }[] = [];

  private probe: ControlsProbe | null = null;
  private camDesired = new THREE.Vector3();
  private look = new THREE.Vector3();
  private textures: THREE.Texture[] = [];

  private ro: ResizeObserver;
  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onBlur: () => void;
  private onPointerDown: (e: PointerEvent) => void;
  private onPointerUp: (e: PointerEvent) => void;
  private pointer: { id: number; x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement, onHud: (hud: Hud) => void) {
    this.onHud = onHud;
    this.save = loadSave();
    this.audio.muted = this.save.muted;
    this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setClearColor(0x070b14, 1);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 22, 92);

    this.buildLights();
    this.buildWorld();
    this.buildPlayer();
    this.buildPools();
    this.buildDiorama();
    this.shadow = this.buildShadow();
    this.scene.add(this.shadow);

    this.onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "BUTTON" || tag === "VIDEO" || tag === "INPUT" || tag === "TEXTAREA") return;
      this.held.add(e.code);
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    };
    this.onKeyUp = (e: KeyboardEvent) => {
      this.held.delete(e.code);
    };
    this.onBlur = () => {
      this.held.clear();
      this.pointer = null;
    };
    this.onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    this.onPointerUp = (e: PointerEvent) => {
      if (!this.pointer || e.pointerId !== this.pointer.id) return;
      const dx = e.clientX - this.pointer.x;
      const dy = e.clientY - this.pointer.y;
      this.pointer = null;
      if (this.phase !== "run") return;
      if (Math.hypot(dx, dy) < 32) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) this.left();
        else this.right();
      } else if (dy < 0) this.jump();
      else this.slide();
    };

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();

    const probe: ControlsProbe = {
      // Lane runner faces −Z. Screen-left is −X. getYaw = −X so A (left) increases it.
      getYaw: () => -this.playerX,
      getSpeed: () => (this.phase === "run" ? this.speed : 0),
      setKeys: (codes) => {
        this.held = new Set(codes);
      },
      setSteer: (v) => {
        this.analogSteer = Math.max(-1, Math.min(1, v));
      },
      getLane: () => this.lane,
      getX: () => this.playerX,
      getPhase: () => this.phase,
    };
    if (import.meta.env.DEV) {
      probe.grantCards = (n) => this.grant(n);
    }
    window.__controlsTest = probe;
    this.probe = probe;

    this.camera.position.set(0, 3.25, 6.7);
    this.camera.lookAt(0, 1.2, -11);

    this.last = performance.now();
    this.frame(this.last);
    this.emit(true);
  }

  unlock() {
    this.audio.unlock();
  }

  beginRun() {
    this.unlock();
    if (this.phase === "run") return;
    this.resetRun();
    this.phase = "run";
    this.dioramaGroup.visible = false;
    this.audio.playMusic();
    this.emit(true);
  }

  retry() {
    this.beginRun();
  }

  pause() {
    if (this.phase !== "run") return;
    this.phase = "pause";
    this.audio.pauseMusic();
    this.emit(true);
  }

  resume() {
    this.unlock();
    if (this.phase !== "pause") return;
    this.phase = "run";
    this.audio.playMusic();
    this.emit(true);
  }

  toStory() {
    this.phase = "story";
    this.audio.pauseMusic();
    this.clearActors();
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.vy = 0;
    this.slideT = 0;
    this.speed = 0;
    this.player.rotation.set(0, 0, 0);
    this.dioramaGroup.visible = true;
    for (const prop of this.diorama) prop.z = prop.origin;
    this.emit(true);
  }

  rewatch() {
    this.unlock();
    this.phase = "finale";
    this.audio.pauseMusic();
    this.audio.finale();
    this.dioramaGroup.visible = false;
    this.emit(true);
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.audio.muted = this.save.muted;
    this.persistNow();
    this.emit(true);
  }

  left() {
    if (this.phase !== "run" || this.lane === 0) return;
    this.lane = (this.lane - 1) as Lane;
    this.audio.lane();
  }

  right() {
    if (this.phase !== "run" || this.lane === 2) return;
    this.lane = (this.lane + 1) as Lane;
    this.audio.lane();
  }

  jump() {
    if (this.phase !== "run") return;
    this.jumpBuffer = 0.14;
  }

  slide() {
    if (this.phase !== "run") return;
    if (this.playerY > 0.2 || this.slideT > 0) return;
    this.slideT = 0.58;
    this.audio.slide();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.removeEventListener("pointercancel", this.onPointerUp);
    if (window.__controlsTest === this.probe) delete window.__controlsTest;
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geos.add(mesh.geometry);
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => mats.add(m));
      else if (mesh.material) mats.add(mesh.material);
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private grant(n: number) {
    const before = this.save.cards;
    const add = Math.max(0, Math.floor(n));
    this.save.cards += add;
    this.runCards += add;
    if (before < CARD_GOAL && this.save.cards >= CARD_GOAL && this.phase === "run") this.enterFinale();
    else this.emit(true);
  }

  private resetRun() {
    this.clearActors();
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.vy = 0;
    this.slideT = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.speed = BASE_SPEED;
    this.distance = 0;
    this.runCards = 0;
    this.cardChain = 0;
    this.chainTime = 0;
    this.nextMark = 42;
    this.patternIndex = 0;
    this.deadSpin = 0;
    this.newBest = false;
    this.bestAtRun = this.save.best;
    this.player.rotation.set(0.08, 0, 0);
    this.dioramaGroup.visible = false;
    this.shake = 0;
  }

  private clearActors() {
    for (const o of this.obstacles) {
      o.active = false;
      o.group.visible = false;
    }
    for (const c of this.cards) {
      c.active = false;
      c.mesh.visible = false;
    }
  }

  private enterFinale() {
    if (this.phase === "finale") return;
    this.phase = "finale";
    this.audio.pauseMusic();
    this.save.finaleSeen = true;
    if (this.distance > this.save.best) this.save.best = Math.floor(this.distance);
    this.shake = this.reduceMotion ? 0 : 0.28;
    this.audio.finale();
    this.persistNow();
    this.emit(true);
  }

  private die() {
    if (this.phase !== "run") return;
    this.phase = "dead";
    this.audio.pauseMusic();
    this.vy = 7;
    this.shake = this.reduceMotion ? 0 : 0.55;
    this.audio.die();
    if (this.distance > this.save.best) {
      this.save.best = Math.floor(this.distance);
      this.newBest = this.distance > this.bestAtRun + 1;
    }
    this.persistNow();
    this.emit(true);
  }

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (document.hidden) {
      this.last = now;
      return;
    }
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.consumeInput();
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < 4) {
      this.simulate(STEP);
      this.acc -= STEP;
      steps += 1;
    }
    this.pose(dt);
    this.updateCamera(dt);
    this.hudClock += dt;
    if (this.hudClock >= 0.12) {
      this.hudClock = 0;
      this.emit(false);
    }
    this.renderer.render(this.scene, this.camera);
  };

  private consumeInput() {
    const pressed = (code: string) => this.held.has(code) && !this.downPrev.has(code);
    if (this.phase === "story" && (pressed("Enter") || pressed("Space"))) this.beginRun();
    if (this.phase === "dead" && pressed("Enter")) this.retry();
    if (this.phase === "run") {
      if (pressed("KeyA") || pressed("ArrowLeft")) this.left();
      if (pressed("KeyD") || pressed("ArrowRight")) this.right();
      if (pressed("KeyW") || pressed("ArrowUp") || pressed("Space")) this.jump();
      if (pressed("KeyS") || pressed("ArrowDown")) this.slide();
      if (pressed("Escape") || pressed("KeyP")) this.pause();
    } else if (this.phase === "pause" && (pressed("Escape") || pressed("KeyP") || pressed("Space"))) {
      this.resume();
    }
    if (this.analogSteer > 0.35 && !(this.prevAnalog > 0.35)) this.left();
    if (this.analogSteer < -0.35 && !(this.prevAnalog < -0.35)) this.right();
    this.prevAnalog = this.analogSteer;
    this.downPrev.clear();
    for (const code of this.held) this.downPrev.add(code);
  }

  private simulate(dt: number) {
    const scrolling = this.phase !== "pause";
    if (this.phase === "run") {
      this.speed = Math.min(MAX_SPEED, BASE_SPEED + this.distance * 0.01);
      this.distance += this.speed * dt;
      if (this.distance > this.save.best) {
        this.save.best = this.distance;
        this.newBest = true;
      }
      this.spawnIfNeeded();
      this.saveClock += dt;
      if (this.saveClock > 2.5) {
        this.saveClock = 0;
        this.persistNow();
      }
      this.musicClock += dt;
      const beat = Math.max(0.34, 0.5 - this.speed * 0.004);
      if (this.musicClock >= beat) {
        this.musicClock = 0;
        this.audio.pulse();
      }
    } else if (this.phase === "dead" || this.phase === "finale") {
      this.speed = Math.max(0, this.speed - dt * (this.phase === "dead" ? 30 : 16));
    }

    const vz = this.phase === "story" ? 8 : this.phase === "pause" ? 0 : this.speed;
    if (scrolling) this.moveScenery(dt, vz);

    if (this.phase === "run" || this.phase === "dead") this.integrateBody(dt);
    if (this.phase === "run") {
      this.collectCards(dt, vz);
      this.collide(dt, vz);
    }
  }

  private integrateBody(dt: number) {
    const target = LANE_X[this.lane];
    const blend = 1 - Math.exp(-16 * dt);
    this.playerX += (target - this.playerX) * blend;

    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.playerY <= 0.001) this.coyote = 0.1;
    else this.coyote = Math.max(0, this.coyote - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0 && this.slideT <= 0) {
      this.vy = JUMP_V;
      this.playerY = 0.02;
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.slideT = 0;
      this.audio.jump();
    }
    if (this.slideT > 0) this.slideT = Math.max(0, this.slideT - dt);

    if (this.playerY > 0 || this.vy > 0) {
      this.vy -= GRAVITY * dt;
      this.playerY += this.vy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.vy = 0;
      }
    }
  }

  private spawnIfNeeded() {
    let guard = 0;
    while (this.nextMark - this.distance < SPAWN_AHEAD && guard < 8) {
      guard += 1;
      const z = -(this.nextMark - this.distance);
      if (z < -8) this.spawnPattern(z);
      const minTime = Math.max(0.5, 0.9 - Math.min(this.distance, 2600) / 2600 * 0.36);
      this.nextMark += Math.max(12, this.speed * minTime);
    }
  }

  private spawnPattern(z: number) {
    this.patternIndex += 1;
    const lanes = shuffledLanes();
    const a = lanes[0] ?? 0;
    const b = lanes[1] ?? 1;
    const c = lanes[2] ?? 2;
    if (this.patternIndex === 1) {
      this.spawnObs("block", 0, z);
      this.spawnCardLine(1, z - 1.2, 6);
      return;
    }
    const roll = Math.random();
    if (roll < 0.4) {
      this.spawnObs("block", a, z);
      if (Math.random() < 0.75) this.spawnCardLine(b, z - 1.4, 5 + (Math.random() < 0.4 ? 3 : 0));
    } else if (roll < 0.62) {
      this.spawnObs("block", a, z);
      this.spawnObs("block", b, z);
      if (Math.random() < 0.85) this.spawnCardLine(c, z - 1.2, 6);
    } else if (roll < 0.78) {
      this.spawnObs("low", a, z);
      if (Math.random() < 0.55) this.spawnObs("low", b, z);
      if (Math.random() < 0.5) this.spawnCardLine(c, z - 1.5, 4);
    } else if (roll < 0.9) {
      this.spawnObs("high", a, z);
      if (Math.random() < 0.4) this.spawnObs("high", b, z);
      if (Math.random() < 0.45) this.spawnCardLine(c, z - 1.4, 4);
    } else {
      this.spawnObs("block", a, z);
      this.spawnObs("low", b, z);
      if (Math.random() < 0.7) this.spawnCardLine(c, z - 1.6, 5);
    }
  }

  private spawnObs(kind: ObstacleKind, lane: Lane, z: number) {
    const obs = this.obstacles.find((item) => !item.active && item.kind === kind);
    if (!obs) return;
    obs.active = true;
    obs.lane = lane;
    obs.z = z;
    obs.group.visible = true;
    obs.group.position.set(LANE_X[lane], 0, z);
  }

  private spawnCard(lane: Lane, z: number) {
    const card = this.cards.find((item) => !item.active);
    if (!card) return;
    card.active = true;
    card.lane = lane;
    card.z = z;
    card.spin = Math.random() * Math.PI;
    card.mesh.visible = true;
    card.mesh.position.set(LANE_X[lane], 1.05, z);
  }

  private spawnCardLine(lane: Lane, z: number, count: number) {
    for (let i = 0; i < count; i++) this.spawnCard(lane, z - i * 2.15);
  }

  private moveScenery(dt: number, vz: number) {
    if (this.roadMat.map) {
      const repeats = 12;
      this.roadMat.map.offset.y = (this.roadMat.map.offset.y + (vz * dt * repeats) / 150) % 1;
    }
    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      obs.z += vz * dt;
      obs.group.position.z = obs.z;
      if (obs.z > DESPAWN) {
        obs.active = false;
        obs.group.visible = false;
      }
    }
    for (const card of this.cards) {
      if (!card.active) continue;
      card.z += vz * dt;
      card.mesh.position.z = card.z;
      card.mesh.position.x = LANE_X[card.lane];
      if (card.z > DESPAWN) {
        card.active = false;
        card.mesh.visible = false;
      }
    }
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (!b) continue;
      b.z += vz * dt;
      if (b.z > 18) b.z -= this.buildingSpan;
      this.dummy.position.set(b.x, b.h / 2, b.z);
      this.dummy.scale.set(b.w, b.h, b.d);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.buildingMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.buildingMesh.instanceMatrix.needsUpdate = true;

    for (const lamp of this.lamps) {
      lamp.z += vz * dt;
      if (lamp.z > 16) lamp.z -= 96;
      lamp.mesh.position.z = lamp.z;
    }

    this.gateZ += vz * dt;
    if (this.gateZ > 12) this.gateZ = -150;
    this.gate.position.z = this.gateZ;

    if (this.phase === "story") {
      this.dioramaGroup.visible = true;
      for (const prop of this.diorama) {
        prop.z += vz * dt;
        if (prop.z > 10) prop.z -= 52;
        prop.mesh.position.z = prop.z;
      }
    }

    const arr = this.snowPos;
    for (let i = 0; i < arr.length; i += 3) {
      const z = (arr[i + 2] ?? 0) + vz * dt * 0.9;
      arr[i + 2] = z > 14 ? z - 90 : z;
      const y = (arr[i + 1] ?? 0) - dt * (1.4 + ((i / 3) % 5) * 0.15);
      arr[i + 1] = y < 0.2 ? 6 + ((i * 13) % 50) / 10 : y;
    }
    this.snowAttr.needsUpdate = true;
  }

  private collectCards(dt: number, vz: number) {
    this.chainTime += dt;
    for (const card of this.cards) {
      if (!card.active) continue;
      const prev = card.z - vz * dt;
      if (!this.zHit(prev, card.z, 0.45, 0.55)) continue;
      if (Math.abs(this.playerX - LANE_X[card.lane]) > 0.95) continue;
      card.active = false;
      card.mesh.visible = false;
      this.runCards += 1;
      const before = this.save.cards;
      this.save.cards += 1;
      if (this.chainTime > 1.15) this.cardChain = 0;
      this.cardChain += 1;
      this.chainTime = 0;
      this.audio.card(this.cardChain);
      this.persistNow();
      if (before < CARD_GOAL && this.save.cards >= CARD_GOAL) {
        this.enterFinale();
        return;
      }
    }
  }

  private collide(dt: number, vz: number) {
    const feet = this.playerY;
    const sliding = this.slideT > 0;
    const y0 = feet + (sliding ? 0.02 : 0);
    const y1 = feet + (sliding ? 0.6 : 1.58);
    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      const prev = obs.z - vz * dt;
      const profile = obsProfile(obs.kind);
      if (!this.zHit(prev, obs.z, profile.halfZ, 0.42)) continue;
      if (Math.abs(this.playerX - LANE_X[obs.lane]) > 0.36 + profile.halfX) continue;
      if (y0 >= profile.y1 || y1 <= profile.y0) continue;
      this.die();
      return;
    }
  }

  private zHit(prev: number, next: number, half: number, playerHalf: number) {
    const a0 = Math.min(prev, next) - half;
    const a1 = Math.max(prev, next) + half;
    return a1 >= -playerHalf && a0 <= playerHalf;
  }

  private pose(dt: number) {
    const freq = this.phase === "dead" ? 0 : this.phase === "run" ? 8.5 * (this.speed / BASE_SPEED) : 7;
    this.runPhase += dt * freq;
    const s = Math.sin(this.runPhase);
    const airborne = this.playerY > 0.08;
    const sliding = this.slideT > 0 && this.phase !== "dead";
    const swing = this.phase === "dead" ? 0.2 : airborne ? 0.35 : sliding ? 0.15 : 0.9;
    this.parts.legL.rotation.x = s * swing;
    this.parts.legR.rotation.x = -s * swing;
    this.parts.armL.rotation.x = -s * swing * 0.85;
    this.parts.armR.rotation.x = s * swing * 0.85;
    this.parts.scarf.rotation.x = 0.45 + s * 0.2;

    if (this.phase === "story") {
      for (const prop of this.diorama) {
        if (prop.mesh.userData.card) prop.mesh.rotation.y = this.time * 1.8;
      }
    }

    const bob = airborne || sliding || this.phase === "dead" ? 0 : Math.abs(Math.cos(this.runPhase)) * 0.05;
    this.player.position.set(this.playerX, this.playerY + bob, 0);

    if (this.phase === "dead") {
      this.deadSpin += dt;
      this.player.rotation.z = this.deadSpin * 6;
      this.player.rotation.x = 0.9;
    } else {
      const pitch = sliding ? 1.15 : airborne ? -0.2 : 0.08;
      const dx = LANE_X[this.lane] - this.playerX;
      const lean = THREE.MathUtils.clamp(-dx * 0.28, -0.32, 0.32);
      const k = 1 - Math.exp(-10 * dt);
      this.player.rotation.x += (pitch - this.player.rotation.x) * k;
      this.player.rotation.z += ((this.reduceMotion ? lean * 0.3 : lean) - this.player.rotation.z) * k;
    }

    this.shadow.position.set(this.playerX, 0.03, 0.15);
    const lift = 1 - Math.min(0.65, this.playerY * 0.28);
    this.shadow.scale.setScalar(lift);
    const mat = this.shadow.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.38 * lift;

    for (const card of this.cards) {
      if (!card.active) continue;
      card.spin += dt * 2.2;
      card.mesh.rotation.y = card.spin;
      card.mesh.position.y = 1.05 + Math.sin(this.time * 3 + card.lane) * 0.1;
    }
  }

  private updateCamera(dt: number) {
    this.camDesired.set(this.playerX * 0.62, 3.25 + this.playerY * 0.12, 6.7);
    const k = 1 - Math.exp(-5.5 * dt);
    this.camera.position.lerp(this.camDesired, k);
    if (this.shake > 0) {
      if (!this.reduceMotion) {
        this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.35;
        this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.22;
      }
      this.shake = Math.max(0, this.shake - dt);
    }
    this.look.set(this.playerX * 0.2, 1.2, -11);
    this.camera.lookAt(this.look);
  }

  private emit(force: boolean) {
    if (!force && this.disposed) return;
    this.onHud({
      phase: this.phase,
      distance: this.distance,
      runCards: this.runCards,
      totalCards: this.save.cards,
      best: Math.floor(this.save.best),
      speed: this.phase === "run" ? this.speed : 0,
      lane: this.lane,
      finaleSeen: this.save.finaleSeen,
      muted: this.save.muted,
      newBest: this.newBest,
      ready: true,
    });
  }

  private persistNow() {
    this.save.best = Math.floor(this.save.best);
    writeSave(this.save);
  }

  private resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  private track(tex: THREE.Texture) {
    this.textures.push(tex);
    return tex;
  }

  private buildLights() {
    this.scene.add(new THREE.AmbientLight(0x9eb0d0, 0.72));
    const hemi = new THREE.HemisphereLight(0xc5d7ff, 0x3a2a22, 1.15);
    this.scene.add(hemi);
    const moon = new THREE.DirectionalLight(0xfff3d6, 2.1);
    moon.position.set(10, 18, 8);
    this.scene.add(moon);
    const rim = new THREE.DirectionalLight(0x7ef0dc, 0.85);
    rim.position.set(-4, 6, 12);
    this.scene.add(rim);
  }

  private buildWorld() {
    const skyTex = this.track(makeSkyTexture());
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false });
    skyMat.fog = false;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 20, 16), skyMat);
    this.scene.add(sky);

    const moonMat = new THREE.MeshBasicMaterial({ color: 0xfff4d2 });
    moonMat.fog = false;
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 18), moonMat);
    moon.position.set(-16, 24, -70);
    this.scene.add(moon);

    const roadTex = this.track(makeRoadTexture());
    roadTex.repeat.set(1, 12);
    this.roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92, metalness: 0.02 });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 150), this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -52);
    this.scene.add(road);

    const walkMat = new THREE.MeshStandardMaterial({ color: 0x232b3d, roughness: 0.96 });
    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 150), walkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(side * 5.7, 0.012, -52);
      this.scene.add(walk);
    }

    const curbMat = new THREE.MeshStandardMaterial({ color: 0x3a4358, roughness: 0.8 });
    for (const x of [-4.15, 4.15]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 150), curbMat);
      curb.position.set(x, 0.08, -52);
      this.scene.add(curb);
    }

    const glowMat = new THREE.MeshBasicMaterial({ color: 0x3ee0c5 });
    for (const x of [-1.22, 1.22]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 150), glowMat);
      line.position.set(x, 0.03, -52);
      this.scene.add(line);
    }

    const bTex = this.track(makeBuildingTexture());
    const bMat = new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.86 });
    const count = 36;
    this.buildingMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, count);
    this.buildingMesh.frustumCulled = false;
    this.buildings = [];
    const perSide = 18;
    const gap = 8;
    this.buildingSpan = perSide * gap;
    let index = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < perSide; i++) {
        const h = 5 + ((i * 37) % 11);
        const w = 3.1 + (i % 3) * 0.6;
        const d = 3.2 + (i % 4) * 0.45;
        const b = {
          x: side * (7.4 + (i % 3) * 1.1),
          z: -6 - i * gap,
          w,
          h,
          d,
        };
        this.buildings.push(b);
        this.dummy.position.set(b.x, h / 2, b.z);
        this.dummy.scale.set(w, h, d);
        this.dummy.updateMatrix();
        this.buildingMesh.setMatrixAt(index, this.dummy.matrix);
        const tint = i % 5 === 0 ? new THREE.Color(0xc8d4e8) : new THREE.Color(0x9aa6bc);
        this.buildingMesh.setColorAt(index, tint);
        index += 1;
      }
    }
    if (this.buildingMesh.instanceColor) this.buildingMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.buildingMesh);

    const glowTex = this.track(makeGlowTexture());
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2c3344, roughness: 0.7 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xf0b429 });
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xf0b429,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 12; i++) {
      const lamp = new THREE.Group();
      const side = i % 2 === 0 ? -1 : 1;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), lampMat);
      pole.position.y = 1.6;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.06), lampMat);
      arm.position.set(side * -0.3, 3.15, 0);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), bulbMat);
      bulb.position.set(side * -0.62, 3.05, 0);
      const halo = new THREE.Sprite(haloMat);
      halo.position.copy(bulb.position);
      halo.scale.setScalar(1.4);
      lamp.add(pole, arm, bulb, halo);
      const z = -8 - i * 8;
      lamp.position.set(side * 4.7, 0, z);
      this.scene.add(lamp);
      this.lamps.push({ mesh: lamp, z });
    }

    const gateTex = this.track(makeGateTexture());
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x8d1d2c, roughness: 0.55 });
    const pillarGeo = new THREE.BoxGeometry(0.42, 3.5, 0.42);
    const leftP = new THREE.Mesh(pillarGeo, pillarMat);
    leftP.position.set(-4.35, 1.75, 0);
    const rightP = new THREE.Mesh(pillarGeo, pillarMat);
    rightP.position.set(4.35, 1.75, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.48, 0.46), pillarMat);
    beam.position.y = 3.5;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.78),
      new THREE.MeshBasicMaterial({ map: gateTex }),
    );
    sign.position.set(0, 3.5, 0.24);
    this.gate.add(leftP, rightP, beam, sign);
    this.gate.position.z = this.gateZ;
    this.scene.add(this.gate);

    const flakes = 90;
    this.snowPos = new Float32Array(flakes * 3);
    for (let i = 0; i < flakes; i++) {
      this.snowPos[i * 3] = (Math.random() - 0.5) * 16;
      this.snowPos[i * 3 + 1] = Math.random() * 8;
      this.snowPos[i * 3 + 2] = -Math.random() * 80;
    }
    const snowGeo = new THREE.BufferGeometry();
    this.snowAttr = new THREE.BufferAttribute(this.snowPos, 3);
    snowGeo.setAttribute("position", this.snowAttr);
    const snow = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xf7fbff, size: 0.08, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    snow.frustumCulled = false;
    this.scene.add(snow);
  }

  private buildShadow() {
    const geo = new THREE.CircleGeometry(0.42, 18);
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.03;
    return mesh;
  }

  private buildPlayer() {
    const badge = this.track(makeBadgeTexture());
    const jacket = new THREE.MeshStandardMaterial({ color: 0xc23b42, roughness: 0.55 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.75 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xf0c7a0, roughness: 0.62 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.8 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.4 });
    const gold = new THREE.MeshStandardMaterial({
      color: 0xf0b429,
      roughness: 0.35,
      metalness: 0.35,
      emissive: 0x5a3e08,
      emissiveIntensity: 0.25,
    });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.28), jacket);
    torso.position.y = 1.18;
    const hem = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.3), gold);
    hem.position.set(0, 0.92, 0);
    const mark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 0.3),
      new THREE.MeshBasicMaterial({ map: badge, transparent: true }),
    );
    mark.position.set(0, 1.22, 0.15);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), skin);
    head.scale.set(1, 1.08, 0.96);
    head.position.y = 1.66;
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    hairCap.position.y = 1.7;
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.18), hair);
    bang.position.set(0, 1.78, -0.08);
    const cow = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 6), hair);
    cow.position.set(0.06, 1.92, 0.02);
    cow.rotation.z = -0.5;
    const eyeGeo = new THREE.SphereGeometry(0.026, 8, 8);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a120c });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.07, 1.68, -0.16);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.07, 1.68, -0.16);

    const armGeo = new THREE.BoxGeometry(0.12, 0.42, 0.12);
    const armL = new THREE.Group();
    armL.position.set(-0.34, 1.4, 0);
    const armLMesh = new THREE.Mesh(armGeo, jacket);
    armLMesh.position.y = -0.2;
    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), skin);
    handL.position.y = -0.44;
    armL.add(armLMesh, handL);
    const armR = new THREE.Group();
    armR.position.set(0.34, 1.4, 0);
    const armRMesh = new THREE.Mesh(armGeo, jacket);
    armRMesh.position.y = -0.2;
    const handR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), skin);
    handR.position.y = -0.44;
    armR.add(armRMesh, handR);

    const legGeo = new THREE.BoxGeometry(0.15, 0.46, 0.15);
    const legL = new THREE.Group();
    legL.position.set(-0.13, 0.86, 0);
    const legLMesh = new THREE.Mesh(legGeo, pants);
    legLMesh.position.y = -0.22;
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.28), shoe);
    shoeL.position.set(0, -0.48, -0.04);
    const soleL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.3), gold);
    soleL.position.set(0, -0.54, -0.04);
    legL.add(legLMesh, shoeL, soleL);
    const legR = new THREE.Group();
    legR.position.set(0.13, 0.86, 0);
    const legRMesh = new THREE.Mesh(legGeo, pants);
    legRMesh.position.y = -0.22;
    const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.28), shoe);
    shoeR.position.set(0, -0.48, -0.04);
    const soleR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.3), gold);
    soleR.position.set(0, -0.54, -0.04);
    legR.add(legRMesh, shoeR, soleR);

    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.05), gold);
    scarf.position.set(0.08, 1.22, 0.18);

    this.player.add(torso, hem, mark, head, hairCap, bang, cow, eyeL, eyeR, armL, armR, legL, legR, scarf);
    this.player.scale.setScalar(1.12);
    this.player.position.set(0, 0, 0);
    this.scene.add(this.player);
    this.parts = { legL, legR, armL, armR, scarf };
  }

  private buildPools() {
    const stripe = this.track(makeStripeTexture());
    const cartTex = this.track(makeCartTexture());
    const cardTex = this.track(makeCardTexture());
    const blockMakers = [() => makeBarricade(stripe), () => makeCart(cartTex), () => makeDesks()];
    for (let i = 0; i < 12; i++) {
      const maker = blockMakers[i % blockMakers.length] ?? makeDesks;
      this.obstacles.push(this.hideObs(maker(), "block"));
    }
    for (let i = 0; i < 8; i++) this.obstacles.push(this.hideObs(makeHurdle(), "low"));
    for (let i = 0; i < 8; i++) this.obstacles.push(this.hideObs(makeHigh(), "high"));
    for (let i = 0; i < 36; i++) {
      const mesh = makeCard(cardTex);
      mesh.visible = false;
      this.scene.add(mesh);
      this.cards.push({ mesh, lane: 1, z: 0, spin: 0, active: false });
    }
  }

  private hideObs(group: THREE.Group, kind: ObstacleKind): Obstacle {
    group.visible = false;
    this.scene.add(group);
    return { group, kind, lane: 1, z: 0, active: false };
  }

  private buildDiorama() {
    const cartTex = this.track(makeCartTexture());
    const cardTex = this.track(makeCardTexture());
    const stripeTex = this.track(makeStripeTexture());
    const props: { mesh: THREE.Object3D; origin: number; x: number }[] = [
      { mesh: makeBarricade(stripeTex), origin: -9, x: LANE_X[0] },
      { mesh: makeHurdle(), origin: -15, x: LANE_X[2] },
      { mesh: makeCart(cartTex), origin: -21, x: LANE_X[2] },
    ];
    for (const prop of props) {
      prop.mesh.position.set(prop.x, 0, prop.origin);
      this.dioramaGroup.add(prop.mesh);
      this.diorama.push({ mesh: prop.mesh, z: prop.origin, origin: prop.origin });
    }
    for (let i = 0; i < 4; i++) {
      const card = makeCard(cardTex);
      card.userData.card = true;
      const origin = -6.5 - i * 2.2;
      card.position.set(0, 1.05, origin);
      this.dioramaGroup.add(card);
      this.diorama.push({ mesh: card, z: origin, origin });
    }
    this.scene.add(this.dioramaGroup);
  }
}

function obsProfile(kind: ObstacleKind) {
  if (kind === "low") return { y0: 0, y1: 0.55, halfX: 0.62, halfZ: 0.36 };
  if (kind === "high") return { y0: 1.05, y1: 1.52, halfX: 0.58, halfZ: 0.26 };
  return { y0: 0, y1: 1.9, halfX: 0.7, halfZ: 0.5 };
}

function makeBarricade(stripe: THREE.Texture) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.55 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.78, 0.12), mat);
  board.position.y = 0.82;
  const legMat = new THREE.MeshStandardMaterial({ color: 0xf0b429, roughness: 0.45 });
  const legGeo = new THREE.BoxGeometry(0.08, 0.85, 0.32);
  const l1 = new THREE.Mesh(legGeo, legMat);
  l1.position.set(-0.48, 0.42, 0);
  l1.rotation.z = 0.22;
  const l2 = new THREE.Mesh(legGeo, legMat);
  l2.position.set(0.48, 0.42, 0);
  l2.rotation.z = -0.22;
  g.add(board, l1, l2);
  return g;
}

function makeCart(signTex: THREE.Texture) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a4b2f, roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc5363a, roughness: 0.5 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.5, 0.82), wood);
  body.position.y = 0.55;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.96), red);
  top.position.y = 1.32;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.96), cloth);
  stripe.position.y = 1.2;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.4),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  sign.position.set(0, 0.95, 0.42);
  const wheelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const rubber = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9 });
  for (const [x, z] of [
    [-0.42, 0.28],
    [0.42, 0.28],
    [-0.42, -0.28],
    [0.42, -0.28],
  ] as const) {
    const w = new THREE.Mesh(wheelGeo, rubber);
    w.position.set(x, 0.15, z);
    g.add(w);
  }
  g.add(body, top, stripe, sign);
  return g;
}

function makeDesks() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xc9854a, roughness: 0.72 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d97a8, roughness: 0.4, metalness: 0.35 });
  for (let i = 0; i < 3; i++) {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.62), wood);
    top.position.y = 0.42 + i * 0.4;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.24, 0.5), metal);
    box.position.y = 0.24 + i * 0.4;
    g.add(top, box);
  }
  return g;
}

function makeHurdle() {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({
    color: 0xf0b429,
    roughness: 0.4,
    emissive: 0x5a3e08,
    emissiveIntensity: 0.3,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 0.6 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.1), yellow);
  bar.position.y = 0.48;
  const legGeo = new THREE.BoxGeometry(0.08, 0.48, 0.14);
  const a = new THREE.Mesh(legGeo, dark);
  a.position.set(-0.48, 0.24, 0);
  const b = new THREE.Mesh(legGeo, dark);
  b.position.set(0.48, 0.24, 0);
  g.add(bar, a, b);
  return g;
}

function makeHigh() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({
    color: 0xe5484d,
    roughness: 0.42,
    emissive: 0x4a1014,
    emissiveIntensity: 0.35,
  });
  const postMat = new THREE.MeshStandardMaterial({ color: 0xd5dced, roughness: 0.35 });
  const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.55, 8);
  const p1 = new THREE.Mesh(postGeo, postMat);
  p1.position.set(-0.82, 0.78, 0);
  const p2 = new THREE.Mesh(postGeo, postMat);
  p2.position.set(0.82, 0.78, 0);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), red);
  bar.position.y = 1.28;
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.22, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x3ee0c5 }),
  );
  banner.position.y = 1.5;
  g.add(p1, p2, bar, banner);
  return g;
}

function makeCard(tex: THREE.Texture) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.4,
    metalness: 0.15,
    emissive: 0xf0b429,
    emissiveIntensity: 0.22,
  });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.045), mat));
  return g;
}
