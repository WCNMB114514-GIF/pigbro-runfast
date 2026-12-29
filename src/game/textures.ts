import * as THREE from "three";

const FONT = '"WenQuanYi Zen Hei", sans-serif';

function finish(canvas: HTMLCanvasElement, nearest = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function makeRoadTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  g.fillStyle = "#1a2233";
  g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * 0.06;
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2);
  }
  g.fillStyle = "#c9d2e4";
  for (const x of [42, 84]) {
    for (let y = 10; y < 256; y += 36) g.fillRect(x, y, 3, 16);
  }
  g.fillStyle = "#3ee0c5";
  g.fillRect(1, 0, 3, 256);
  g.fillRect(124, 0, 3, 256);
  return finish(c);
}

export function makeBuildingTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  g.fillStyle = "#141a28";
  g.fillRect(0, 0, 64, 128);
  for (let y = 8; y < 122; y += 16) {
    for (let x = 6; x < 58; x += 14) {
      const roll = Math.random();
      g.fillStyle = roll > 0.72 ? "#f0b429" : roll > 0.42 ? "#8fd9cf" : "#0c1018";
      g.fillRect(x, y, 8, 10);
    }
  }
  return finish(c, true);
}

export function makeSkyTexture() {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 256;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#05070f");
  grd.addColorStop(0.42, "#10182c");
  grd.addColorStop(0.7, "#243456");
  grd.addColorStop(0.82, "#4a342c");
  grd.addColorStop(1, "#120e0c");
  g.fillStyle = grd;
  g.fillRect(0, 0, 8, 256);
  return finish(c);
}

export function makeCardTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 168;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  g.fillStyle = "#24180c";
  g.fillRect(0, 0, 128, 168);
  g.strokeStyle = "#f0b429";
  g.lineWidth = 8;
  g.strokeRect(6, 6, 116, 156);
  g.fillStyle = "#e5484d";
  g.fillRect(16, 16, 10, 136);
  g.fillStyle = "#f6f1e6";
  g.font = `700 72px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("登", 74, 78);
  g.font = `500 18px ${FONT}`;
  g.fillStyle = "#f0b429";
  g.fillText("二中", 74, 128);
  return finish(c);
}

export function makeBadgeTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = "#f6f1e6";
  g.font = `700 96px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("登", 64, 68);
  const tex = finish(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function makeStripeTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 === 0 ? "#f0b429" : "#f6f1e6";
    g.fillRect(0, i * 8, 64, 8);
  }
  return finish(c);
}

export function makeGateTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  g.fillStyle = "#6e1824";
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = "#f0b429";
  g.font = `700 64px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("二中", 128, 50);
  return finish(c);
}

export function makeCartTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 80;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  g.fillStyle = "#f6f1e6";
  g.fillRect(0, 0, 128, 80);
  g.fillStyle = "#e5484d";
  g.font = `700 56px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("肠", 64, 42);
  return finish(c);
}

export function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (!g) return finish(c);
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.4, "rgba(255,255,255,0.45)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = finish(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
