import {
  ACESFilmicToneMapping,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  Group,
  Mesh,
  NoColorSpace,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three';
import { drawCoinFace, MARK_SCALE, MARK_STROKES } from './coinArt';

export type CoinTheme = 'dark' | 'light';

const TAU = Math.PI * 2;
const FACE_RADIUS = 0.875;
const HALF = 0.075;

/* ------------------------------ geometry ------------------------------ */

/** Edge and raised rim, with real reeding (the fine ridges around a coin's edge). */
function bodyGeometry(): BufferGeometry {
  // [radius, height, how strongly the reeding cuts in]
  const half: [number, number, number][] = [
    [FACE_RADIUS - 0.004, HALF - 0.034, 0],
    [FACE_RADIUS + 0.012, HALF - 0.012, 0],
    [FACE_RADIUS + 0.03, HALF - 0.002, 0],
    [FACE_RADIUS + 0.045, HALF, 0],
    [0.965, HALF, 0],
    [0.982, HALF - 0.004, 0],
    [0.994, HALF - 0.014, 0.35],
    [1, HALF - 0.024, 1],
  ];
  const profile = [...half, ...[...half].reverse().map(([r, z, k]) => [r, -z, k] as [number, number, number])];
  const reeds = 120;
  const segments = reeds * 4;
  const cols = segments + 1;
  const pos = new Float32Array(cols * profile.length * 3);
  let o = 0;
  for (const [r, z, k] of profile) {
    for (let i = 0; i < cols; i++) {
      const a = (i / segments) * TAU;
      const rr = r - k * 0.013 * (0.5 - 0.5 * Math.cos(a * reeds));
      pos[o++] = Math.cos(a) * rr;
      pos[o++] = Math.sin(a) * rr;
      pos[o++] = z;
    }
  }
  const index: number[] = [];
  for (let p = 0; p < profile.length - 1; p++) {
    for (let i = 0; i < segments; i++) {
      const a = p * cols + i;
      const b = a + cols;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Slightly dished face, so reflections sweep across it instead of flashing on and off. */
function faceGeometry(): BufferGeometry {
  const rings = 14;
  const segments = 72;
  const cols = segments + 1;
  const count = cols * (rings + 1);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    for (let i = 0; i < cols; i++) {
      const a = (i / segments) * TAU;
      const n = j * cols + i;
      const x = Math.cos(a) * t;
      const y = Math.sin(a) * t;
      pos.set([x * FACE_RADIUS, y * FACE_RADIUS, HALF - 0.032 + 0.012 * (t * t - 1)], n * 3);
      const tilt = 0.2 * t;
      const len = Math.hypot(tilt, 1);
      nor.set([(-Math.cos(a) * tilt) / len, (-Math.sin(a) * tilt) / len, 1 / len], n * 3);
      uv.set([x * 0.5 + 0.5, y * 0.5 + 0.5], n * 2);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * cols + i;
      const b = a + cols;
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function buildMark(material: ShaderMaterial, geometries: BufferGeometry[]): Group {
  const group = new Group();
  const s = MARK_SCALE;
  for (const [x1, y1, x2, y2] of MARK_STROKES) {
    const g = new CapsuleGeometry(3.25 * s, Math.hypot(x2 - x1, y2 - y1) * s, 8, 20);
    geometries.push(g);
    const m = new Mesh(g, material);
    m.position.set(((x1 + x2) / 2 - 54) * s, -((y1 + y2) / 2 - 54) * s, 0);
    m.rotation.z = Math.atan2(-(y2 - y1), x2 - x1) - Math.PI / 2;
    group.add(m);
  }
  return group;
}

/* ------------------------------- shading ------------------------------ */

const vertexShader = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec2 vUvF;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPosW = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * (normal / vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz))));
  #ifdef ENGRAVED
  vUvF = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/**
 * Polished gold lit by a small photo studio. The softboxes are evaluated in the shader, so there
 * is no environment map to build: it compiles quickly and is cheap enough for budget phones.
 */
const fragmentShader = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec2 vUvF;
uniform sampler2D art;
uniform vec3 gold;
uniform float baseRough;
uniform float gain;
uniform float light;
uniform float sweep;
uniform vec4 flash;

vec3 turnY(vec3 v, float a) {
  float s = sin(a), c = cos(a);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}

float softbox(vec3 r, vec3 dir, vec2 size, float rough) {
  vec3 n = normalize(dir);
  float d = dot(r, n);
  if (d <= 0.02) return 0.0;
  vec3 u = normalize(cross(vec3(0.0, 1.0, 0.001), n));
  vec3 v = cross(n, u);
  vec2 p = abs(vec2(dot(r, u), dot(r, v)) / d);
  float s = 0.04 + rough * 1.15;
  vec2 e = smoothstep(size + s, max(size - s, vec2(-0.35)), p);
  // The same light spread over a wider area is dimmer.
  vec2 k = size / (size + s * 0.55);
  return e.x * e.y * k.x * k.y;
}

vec3 studio(vec3 r, float rough) {
  vec3 q = turnY(r, sweep);
  float up = q.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.045, 0.026, 0.010), vec3(0.17, 0.125, 0.072), up) * mix(1.0, 3.2, light);
  vec3 hot = vec3(1.0, 0.95, 0.86) * 6.0 * softbox(q, vec3(0.0, 1.0, 0.52), vec2(1.15, 0.34), rough);
  hot += vec3(1.0, 0.92, 0.79) * 4.4 * softbox(q, vec3(-1.0, 0.1, 0.5), vec2(0.30, 1.05), rough);
  hot += vec3(1.0, 0.97, 0.92) * 3.8 * softbox(q, vec3(1.0, 0.12, 0.28), vec2(0.20, 0.95), rough);
  c += vec3(1.0, 0.72, 0.42) * 1.0 * softbox(q, vec3(0.28, -1.0, 0.72), vec2(0.62, 0.22), rough);
  c += hot * gain;
  // Large dim panel behind the camera keeps the face gold when it points straight at you.
  c += vec3(1.0, 0.93, 0.82) * mix(0.42, 0.62, light) * softbox(q, vec3(-0.35, 0.42, 1.0), vec2(0.62, 0.5), max(rough, 0.32));
  c += flash.rgb * flash.a * (softbox(r, vec3(-0.75, 0.3, 1.0), vec2(0.8, 0.9), max(rough, 0.3)) + 0.12);
  return c;
}

void main() {
  vec3 n = normalize(vNormalW);
  float rough = baseRough;
  float occ = 0.0;
  #ifdef ENGRAVED
  vec4 tex = texture2D(art, vUvF);
  rough = tex.g * 0.92;
  occ = tex.b;
  vec2 dx = dFdx(vUvF), dy = dFdy(vUvF);
  vec2 dh = vec2(texture2D(art, vUvF + dx).r - tex.r, texture2D(art, vUvF + dy).r - tex.r) * 0.062;
  vec3 sx = dFdx(vPosW), sy = dFdy(vPosW);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  n = normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
  #endif
  vec3 view = normalize(cameraPosition - vPosW);
  float nv = clamp(dot(n, view), 0.0, 1.0);
  vec3 fres = gold + (1.0 - gold) * pow(1.0 - nv, 5.0);
  vec3 col = studio(reflect(-view, n), rough) * fres;
  col *= 1.0 - 0.75 * clamp(occ, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* -------------------------------- scene ------------------------------- */

export interface CoinScene {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Rotate and move this. */
  coin: Group;
  setTheme(theme: CoinTheme): void;
  /** Turns the studio lights around the coin (radians). */
  setSweep(angle: number): void;
  /** Coloured reflection: green when money comes in, red when it goes out. */
  setFlash(color: string, amount: number): void;
  dispose(): void;
}

export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  return renderer;
}

/** The engraving on the coin's faces. */
export const paintFace = (size: number) => drawCoinFace(size, FACE_RADIUS);

export function createCoinScene(renderer: WebGLRenderer, theme: CoinTheme, engraving: HTMLCanvasElement): CoinScene {
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 30);
  camera.position.z = 5.35;

  const art = new CanvasTexture(engraving);
  art.colorSpace = NoColorSpace;
  art.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const shared = {
    light: { value: theme === 'light' ? 1 : 0 },
    sweep: { value: 0 },
    flash: { value: [0, 0, 0, 0] },
  };
  const metal = (color: string, rough: number, gain: number, engraved: boolean) =>
    new ShaderMaterial({
      vertexShader,
      fragmentShader,
      defines: engraved ? { ENGRAVED: '' } : {},
      uniforms: { ...shared, gold: { value: new Color(color) }, baseRough: { value: rough }, gain: { value: gain }, art: { value: engraved ? art : null } },
    });
  const faceMat = metal('#efcb8c', 0.3, 0.3, true);
  const rimMat = metal('#f0cd90', 0.2, 0.8, false);
  const markMat = metal('#ffe2ab', 0.17, 1, false);

  const body = bodyGeometry();
  const face = faceGeometry();
  const markGeometries: BufferGeometry[] = [];
  const mark = buildMark(markMat, markGeometries);

  const coin = new Group();
  coin.add(new Mesh(body, rimMat));
  for (const side of [0, 1]) {
    const g = new Group();
    g.add(new Mesh(face, faceMat));
    const m = side === 0 ? mark : mark.clone();
    m.scale.z = 0.62;
    m.position.z = HALF - 0.04;
    g.add(m);
    g.rotation.y = side * Math.PI;
    coin.add(g);
  }
  scene.add(coin);

  const tint = new Color();
  return {
    scene,
    camera,
    coin,
    setTheme(next) {
      shared.light.value = next === 'light' ? 1 : 0;
    },
    setSweep(angle) {
      shared.sweep.value = angle;
    },
    setFlash(color, amount) {
      tint.set(color);
      shared.flash.value = [tint.r, tint.g, tint.b, amount];
    },
    dispose() {
      art.dispose();
      body.dispose();
      face.dispose();
      for (const g of markGeometries) g.dispose();
      faceMat.dispose();
      rimMat.dispose();
      markMat.dispose();
    },
  };
}
