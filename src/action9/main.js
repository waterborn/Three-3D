// 09 · 失重太空漫步：慢动作漂浮与广角推拉
// 0-4s  失重漂浮，四肢缓慢舒展，强侧逆光在身体边缘勾勒耀眼金色光边
// 4-8s  希区柯克变焦（Dolly Zoom）：镜头拉近同时改变焦距，角色大小不变，背景星空强烈拉伸
// 8-10s 角色缓缓转正面向镜头，双腿微曲悬浮定格
import * as THREE from 'three';
import { createRenderer, createComposer, studioEnvironment, createStarfield, glowTexture, makeGlowSprite } from '../shared/fx.js';
import { CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, pulse, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.0 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x01020a);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 320);
studioEnvironment(renderer, scene, 0.3);

// ---------------- 宇宙灯光 ----------------
scene.add(new THREE.HemisphereLight(0x324a88, 0x05060f, 0.42));

// 强侧逆光（模拟太阳）
const sunLight = new THREE.DirectionalLight(0xffd9a0, 4.2);
sunLight.position.set(5.2, 3.2, -4.2);
scene.add(sunLight);
// 冷色正面补光
const coolFill = new THREE.DirectionalLight(0x6fa8ff, 0.85);
coolFill.position.set(-3.2, 1.2, 5.0);
scene.add(coolFill);
const lowFill = new THREE.DirectionalLight(0x405a9a, 0.4);
lowFill.position.set(0, -3, 2);
scene.add(lowFill);

// ---------------- 星空 & 远景 ----------------
const stars = createStarfield({ count: 4200, rMin: 22, rMax: 88, size: 0.42, opacity: 0.95 });
scene.add(stars);

// 星云 / 太阳辉光
const nebula1 = makeGlowSprite(0x2a4bff, 46, 0.14);
nebula1.position.set(-30, 8, -55);
const nebula2 = makeGlowSprite(0x8a4bff, 34, 0.11);
nebula2.position.set(30, -9, -52);
const sunGlow = makeGlowSprite(0xffd9a0, 20, 0.7);
sunGlow.position.set(34, 21, -27);
scene.add(nebula1, nebula2, sunGlow);

// 带环行星
const planetGroup = new THREE.Group();
planetGroup.position.set(-2.75, 2.2, -4.9);
scene.add(planetGroup);
const planet = new THREE.Mesh(
  new THREE.SphereGeometry(0.86, 36, 24),
  new THREE.MeshStandardMaterial({ color: 0x8fb4e8, roughness: 0.6, metalness: 0.1, emissive: 0x162a5c, emissiveIntensity: 0.35 })
);
planetGroup.add(planet);
const planetRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.38, 0.17, 2, 72),
  new THREE.MeshStandardMaterial({ color: 0xc9b28a, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
);
planetRing.rotation.set(1.22, 0.25, 0.2);
planetRing.scale.set(1, 1, 1);
planetRing.geometry.scale(1, 1, 0.1);
planetGroup.add(planetRing);
const planetLight = new THREE.PointLight(0x88b4ff, 3, 8, 2);
planetLight.position.set(1.2, 1.0, 1.6);
planetGroup.add(planetLight);

// 小卫星
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(0.17, 20, 14),
  new THREE.MeshStandardMaterial({ color: 0x9aa8c8, roughness: 0.7, metalness: 0.1 })
);
moon.position.set(2.35, 3.15, -3.4);
scene.add(moon);

// 近景漂浮微尘（金 / 蓝）
const DUST = 160;
const dustPos = new Float32Array(DUST * 3);
const dustCol = new Float32Array(DUST * 3);
const dustBase = new Float32Array(DUST * 3);
const dustPhase = new Float32Array(DUST);
const dGold = new THREE.Color(0xffd9a0);
const dBlue = new THREE.Color(0x7fb8ff);
for (let i = 0; i < DUST; i++) {
  const r = 1.2 + Math.random() * 2.8;
  const a = Math.random() * TAU;
  const y = 0.2 + Math.random() * 2.8;
  dustBase[i * 3] = Math.cos(a) * r;
  dustBase[i * 3 + 1] = y;
  dustBase[i * 3 + 2] = Math.sin(a) * r - 0.5;
  dustPhase[i] = Math.random() * TAU;
  const c = Math.random() < 0.5 ? dGold : dBlue;
  const dim = 0.4 + Math.random() * 0.6;
  dustCol[i * 3] = c.r * dim;
  dustCol[i * 3 + 1] = c.g * dim;
  dustCol[i * 3 + 2] = c.b * dim;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({
    size: 0.035, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  })
);
dust.frustumCulled = false;
scene.add(dust);

// ---------------- 角色 ----------------
const char = await loadHero();
scene.add(char.root);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.66, radius: 0.5, threshold: 0.55,
});

const FOV_START = 38;
const DIST_START = 3.75;
const FOV_ZOOM = 76;
const DIST_ZOOM =
  (DIST_START * Math.tan(THREE.MathUtils.degToRad(FOV_START / 2))) /
  Math.tan(THREE.MathUtils.degToRad(FOV_ZOOM / 2));

function render(t) {
  // 失重姿态
  const pose = CLIPS.zeroG(t);
  applyHeroPose(char, pose, t);

  // 整体漂浮朝向：3/4 侧身微仰 → 缓缓转正面向镜头
  const kFace = easeInOutCubic(seg(t, 7.9, 9.5));
  char.root.rotation.y = lerp(-0.85, 0.12, kFace) + 0.16 * Math.sin(t * 0.42);
  char.root.rotation.z = lerp(0.2 * Math.sin(t * 0.5 + 0.4), 0.05, kFace);
  char.root.rotation.x = lerp(-0.18, 0.02, kFace);
  char.root.position.set(0.05 * Math.sin(t * 0.35), 1.4 + 0.05 * Math.sin(t * 0.8), 0);

  // 远景缓慢自转
  stars.rotation.y = t * 0.004;
  planetGroup.rotation.y = t * 0.22;
  planetRing.rotation.z = 0.2 + t * 0.1;
  moon.position.x = 2.35 + 0.25 * Math.sin(t * 0.3);
  moon.position.y = 3.15 + 0.12 * Math.cos(t * 0.4);

  // 微尘漂浮
  for (let i = 0; i < DUST; i++) {
    const ph = dustPhase[i];
    dustPos[i * 3] = dustBase[i * 3] + 0.1 * Math.sin(t * 0.35 + ph);
    dustPos[i * 3 + 1] = dustBase[i * 3 + 1] + 0.12 * Math.sin(t * 0.28 + ph * 1.7);
    dustPos[i * 3 + 2] = dustBase[i * 3 + 2] + 0.1 * Math.cos(t * 0.3 + ph);
  }
  dustGeo.attributes.position.needsUpdate = true;

  // 相机：正面漂浮 → 希区柯克变焦 → 收束定格（视线中心对准漂浮角色）
  const LOOK_Y = 2.12;
  let fov;
  let dist;
  let camX;
  let camY;
  if (t < 4) {
    const k = smoothstep(seg(t, 0, 4));
    dist = lerp(4.0, DIST_START, k);
    fov = FOV_START;
    camX = lerp(0.35, 0.05, k);
    camY = lerp(2.02, 2.12, k);
  } else if (t < 8) {
    const k = easeInOutCubic(seg(t, 4, 8));
    fov = lerp(FOV_START, FOV_ZOOM, k);
    // 角色在画面中大小保持不变：d * tan(fov / 2) = 常数
    dist =
      (DIST_START * Math.tan(THREE.MathUtils.degToRad(FOV_START / 2))) /
      Math.tan(THREE.MathUtils.degToRad(fov / 2));
    camX = 0.05;
    camY = 2.12;
  } else {
    const k = easeInOutCubic(seg(t, 8, 10));
    fov = lerp(FOV_ZOOM, 46, k);
    dist = lerp(DIST_ZOOM, 2.95, k);
    camX = lerp(0.05, 0.0, k);
    camY = lerp(2.12, 2.16, k);
  }
  camera.position.set(camX, camY, dist);
  camera.lookAt(0, LOOK_Y, 0);
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 太阳辉光呼吸
  const sunPulse = 0.62 + 0.12 * Math.sin(t * 1.3);
  sunGlow.material.opacity = sunPulse;
  sunLight.intensity = 4.1 + 0.35 * Math.sin(t * 0.9);
  bloom.strength = 0.66 + 0.12 * Math.sin(Math.PI * seg(t, 4, 8)) + 0.16 * pulse(t, 9.2, 0.5);

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '09 · 失重太空漫步 — 慢动作漂浮与广角推拉',
  render,
  resize,
});
