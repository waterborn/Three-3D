// 08 · 音浪律动空间：随重低音跳动的柱状均衡器
// 0-4s  俯拍视角缓缓下压，角色站在发光频谱柱圆环中央随节拍摇摆
// 4-7s  切至正面平视中景，大幅度扭腰耸肩，红蓝双色频谱光柱映照
// 7-10s 高潮重拍：所有频谱柱瞬间冲向最高点并释放扩散光波，角色单手叉腰定格
import * as THREE from 'three';
import { createRenderer, createComposer, studioEnvironment, makeFloorGlow, makeGlowSprite } from '../shared/fx.js';
import { poseMix, CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, pulse, camKeys, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.0 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020308);
scene.fog = new THREE.FogExp2(0x020308, 0.045);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 120);
studioEnvironment(renderer, scene, 0.2);

// ---------------- 灯光 ----------------
scene.add(new THREE.HemisphereLight(0x8090ff, 0x050510, 0.32));
const keyLight = new THREE.DirectionalLight(0xfff2e0, 1.25);
keyLight.position.set(1.5, 4.5, 4.5);
scene.add(keyLight);
const blueRim = new THREE.DirectionalLight(0x2f8cff, 0.55);
blueRim.position.set(-4, 2.5, -3);
scene.add(blueRim);
const redRim = new THREE.DirectionalLight(0xff2f6e, 0.5);
redRim.position.set(4, 2.5, -3);
scene.add(redRim);

const lightBlue = new THREE.PointLight(0x2f8cff, 6, 9, 2);
lightBlue.position.set(-1.85, 1.15, 0.2);
const lightRed = new THREE.PointLight(0xff2f6e, 6, 9, 2);
lightRed.position.set(1.85, 1.15, 0.2);
scene.add(lightBlue, lightRed);

// ---------------- 地面 ----------------
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: 0x05080f, roughness: 0.28, metalness: 0.6 })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const floorGrid = new THREE.GridHelper(36, 36, 0x1a2a4a, 0x0e1a30);
floorGrid.position.y = 0.004;
floorGrid.material.transparent = true;
floorGrid.material.opacity = 0.32;
floorGrid.material.depthWrite = false;
scene.add(floorGrid);

const floorGlowB = makeFloorGlow(0x2f8cff, 7.5, 0.22);
floorGlowB.position.x = -0.5;
const floorGlowR = makeFloorGlow(0xff2f6e, 7.5, 0.2);
floorGlowR.position.x = 0.5;
scene.add(floorGlowB, floorGlowR);

const baseRingMat = new THREE.MeshBasicMaterial({
  color: 0x8fd0ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const baseRing = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.67, 96), baseRingMat);
baseRing.rotation.x = -Math.PI / 2;
baseRing.position.y = 0.012;
scene.add(baseRing);

// ---------------- 环形频谱柱 ----------------
const N = 56;
const RADIUS = 2.08;
const pillarGeo = new THREE.BoxGeometry(0.13, 1, 0.13);
pillarGeo.translate(0, 0.5, 0);
const pillars = [];
const cBlue = new THREE.Color(0x2f8cff);
const cRed = new THREE.Color(0xff2f6e);
for (let i = 0; i < N; i++) {
  const a = (i / N) * TAU;
  const mix = 0.5 + 0.5 * Math.cos(a - 0.3); // 画面右侧偏红、左侧偏蓝
  const base = new THREE.Color().copy(cBlue).lerp(cRed, smoothstep(mix));
  const mat = new THREE.MeshBasicMaterial({ color: base.clone() });
  const mesh = new THREE.Mesh(pillarGeo, mat);
  mesh.position.set(Math.cos(a) * RADIUS, 0, Math.sin(a) * RADIUS);
  mesh.rotation.y = -a;
  scene.add(mesh);
  pillars.push({ mesh, mat, base, i, a });
}

// 高潮扩散光波
function makeWaveRing(opacity = 0.9) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xa8dcff, transparent: true, opacity, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 96), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}
const waveRing = makeWaveRing(0.9);
const waveRing2 = makeWaveRing(0.5);
const waveGlow = makeGlowSprite(0x9fd8ff, 5, 0);
waveGlow.position.set(0, 0.4, 0);
scene.add(waveGlow);

// ---------------- 角色 ----------------
const char = await loadHero();
scene.add(char.root);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.6, radius: 0.55, threshold: 0.46,
});

const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();

const CAM_KEYS = [
  { t: 0, pos: [0.0, 4.7, 2.3], look: [0, 0.75, 0], fov: 45 },
  { t: 4.0, pos: [0.0, 1.62, 3.95], look: [0, 1.02, 0], fov: 43 },
  { t: 4.65, pos: [0.55, 1.22, 3.0], look: [0, 1.15, 0], fov: 39 },
  { t: 7.0, pos: [-0.45, 1.22, 3.05], look: [0, 1.15, 0], fov: 39 },
  { t: 7.4, pos: [0.55, 1.18, 1.86], look: [0, 1.17, 0], fov: 43 },
  { t: 10, pos: [0.25, 1.26, 1.72], look: [0, 1.22, 0], fov: 40 },
];

function render(t) {
  // 角色：机械律动 → 高潮重拍瞬间单手叉腰定格
  const kHero = smoothstep(seg(t, 7.02, 7.32));
  const pose = poseMix(CLIPS.tutting(t), CLIPS.hero(t), kHero);
  applyHeroPose(char, pose, t);

  // 相机
  const cam = camKeys(t, CAM_KEYS);
  camPos.fromArray(cam.pos);
  lookAt.fromArray(cam.look);
  camera.position.copy(camPos);
  camera.lookAt(lookAt);
  if (Math.abs(camera.fov - cam.fov) > 1e-4) {
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
  }

  // 节拍（与 tutting 动作同频 1.6Hz）
  const beat = t * TAU * 1.6;
  const lowBeat = 0.5 + 0.5 * Math.sin(beat);
  const surge = smoothstep(seg(t, 6.92, 7.06));
  const decay = Math.exp(-Math.max(0, t - 7.05) * 1.5);
  const climax = surge * (0.4 + 0.6 * decay);

  // 频谱柱高度 & 亮度
  for (const p of pillars) {
    const i = p.i;
    const low = 0.5 + 0.5 * Math.sin(beat + i * 0.26);
    const hi = 0.5 + 0.5 * Math.sin(beat * 2.0 + i * 0.73);
    const variant = 0.55 + 0.45 * Math.sin(i * 1.31 + t * 0.9);
    let h = 0.2 + 0.3 * low * variant + 0.16 * hi * hi + 0.12 * Math.abs(Math.sin(i * 0.53 + t * 1.4));
    h = h * (1 + 1.25 * climax);
    h = Math.min(2.45, Math.max(0.08, h));
    p.mesh.scale.y = h;
    const bright = 0.78 + 0.26 * low + 0.12 * climax;
    p.mat.color.copy(p.base).multiplyScalar(bright);
  }

  // 高潮光波
  if (t >= 7.0) {
    const k = seg(t, 7.0, 8.4);
    waveRing.visible = k < 1;
    waveRing.scale.setScalar(0.9 + k * 5.2);
    waveRing.material.opacity = Math.pow(1 - k, 1.6) * 0.95;
    const k2 = seg(t, 7.12, 8.55);
    waveRing2.visible = k2 > 0 && k2 < 1;
    waveRing2.scale.setScalar(0.9 + k2 * 5.6);
    waveRing2.material.opacity = Math.pow(1 - k2, 1.6) * 0.6;
    waveGlow.material.opacity = Math.pow(1 - k, 2) * 0.35;
  } else {
    waveRing.visible = false;
    waveRing2.visible = false;
    waveGlow.material.opacity = 0;
  }

  // 灯光随频谱律动
  lightBlue.intensity = 3.2 + 3 * (0.5 + 0.5 * Math.sin(beat + 0.6)) + 4 * climax;
  lightRed.intensity = 3.2 + 3 * (0.5 + 0.5 * Math.sin(beat + Math.PI + 0.6)) + 4 * climax;
  keyLight.intensity = 1.2 + 0.12 * lowBeat + 0.2 * climax;
  baseRing.material.opacity = 0.32 + 0.18 * lowBeat + 0.18 * climax;
  floorGlowB.material.opacity = 0.16 + 0.08 * lowBeat + 0.1 * climax;
  floorGlowR.material.opacity = 0.14 + 0.08 * (1 - lowBeat) + 0.1 * climax;

  bloom.strength = 0.6 + 0.1 * lowBeat + 0.18 * pulse(t, 7.08, 0.3);

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '08 · 音浪律动空间 — 随重低音跳动的柱状均衡器',
  render,
  resize,
});
