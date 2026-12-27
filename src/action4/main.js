// 04 · 霓虹激光矩阵：律动顶胸与动态光影扫射
// 0-4s  聚光灯骤亮，角色在发光同心圆中央做伦巴波浪律动，交叉光束旋转
// 4-7s  45° 侧仰拍上半身特写，蓝 / 品红两束轮廓光左右交替扫过
// 7-10s 干脆转身 360° 定点叉腰，所有灯光聚焦角色，背景变暗收尾
import * as THREE from 'three';
import { createRenderer, createComposer, studioEnvironment, createBeam, makeFloorGlow } from '../shared/fx.js';
import { poseMix, CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, pulse, camKeys, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.02 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a);
scene.fog = new THREE.FogExp2(0x02030a, 0.03);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 120);
studioEnvironment(renderer, scene, 0.18);

// ---------------- 基础灯光 ----------------
scene.add(new THREE.HemisphereLight(0x8090ff, 0x050510, 0.32));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
keyLight.position.set(1.6, 4.6, 4.6);
scene.add(keyLight);
const coolRim = new THREE.DirectionalLight(0x2f7bff, 0.5);
coolRim.position.set(-4, 2.6, -3);
scene.add(coolRim);
const pinkRim = new THREE.DirectionalLight(0xff2ad4, 0.45);
pinkRim.position.set(4, 2.6, -3);
scene.add(pinkRim);

// 两侧扫射聚光灯 + 结尾聚焦灯
const spotBlue = new THREE.SpotLight(0x2f7bff, 0, 16, 0.55, 0.65, 1.5);
spotBlue.position.set(-2.7, 4.4, 1.7);
scene.add(spotBlue, spotBlue.target);
const spotPink = new THREE.SpotLight(0xff2ad4, 0, 16, 0.55, 0.65, 1.5);
spotPink.position.set(2.7, 4.4, 1.7);
scene.add(spotPink, spotPink.target);
const focusSpot = new THREE.SpotLight(0xfff2e0, 0, 18, 0.4, 0.6, 1.4);
focusSpot.position.set(0.7, 4.9, 3.3);
scene.add(focusSpot, focusSpot.target);
focusSpot.target.position.set(0, 1.2, 0);

// ---------------- 交叉旋转体积光束 ----------------
const beamDefs = [
  { from: [-2.4, 6.0, 1.6], color: 0x2f7bff, radius: 0.95, opacity: 0.34, a0: 0.4, speed: 0.55, tr: 1.35 },
  { from: [2.4, 6.0, 1.6], color: 0xff2ad4, radius: 0.95, opacity: 0.3, a0: 2.6, speed: -0.6, tr: 1.25 },
  { from: [-1.9, 6.2, -1.8], color: 0xff2ad4, radius: 0.8, opacity: 0.24, a0: 4.0, speed: 0.45, tr: 1.0 },
  { from: [1.9, 6.2, -1.8], color: 0x2f7bff, radius: 0.8, opacity: 0.24, a0: 5.4, speed: -0.5, tr: 1.15 },
];
const beams = beamDefs.map((d) => {
  const pivot = createBeam(d.color, { height: 8.4, radius: d.radius, opacity: d.opacity });
  pivot.position.set(...d.from);
  scene.add(pivot);
  return { ...d, pivot, mat: pivot.userData.mat, target: new THREE.Vector3() };
});

// ---------------- 地面发光同心圆 ----------------
const ringGroup = new THREE.Group();
ringGroup.position.y = 0.012;
ringGroup.rotation.x = -Math.PI / 2;
scene.add(ringGroup);
const ringMats = [];
function addRing(inner, outer, color, opacity, thetaStart = 0, thetaLength = TAU) {
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 72, 1, thetaStart, thetaLength), mat);
  ringGroup.add(mesh);
  ringMats.push({ mat, base: new THREE.Color(color), baseOpacity: opacity });
  return mesh;
}
addRing(0.82, 0.87, 0x2f7bff, 0.85);
addRing(1.22, 1.25, 0xff2ad4, 0.6);
addRing(1.7, 1.73, 0x2f7bff, 0.65);
addRing(1.3, 1.38, 0xff2ad4, 0.5, 0, Math.PI * 0.55);
addRing(1.3, 1.38, 0x2f7bff, 0.5, Math.PI, Math.PI * 0.4);
addRing(2.15, 2.2, 0x7a5cff, 0.4, 0.4, Math.PI * 0.8);
const floorGlowB = makeFloorGlow(0x2a5cff, 5.6, 0.3);
const floorGlowP = makeFloorGlow(0xff2ad4, 4.2, 0.18);
scene.add(floorGlowB, floorGlowP);

// ---------------- 角色 ----------------
const char = await loadHero();
scene.add(char.root);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.6, radius: 0.52, threshold: 0.5,
});

const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const CHEST = new THREE.Vector3(0, 1.26, 0);
const tmpTarget = new THREE.Vector3();

const CAM_KEYS = [
  { t: 0, pos: [0.0, 1.28, 4.15], look: [0, 1.06, 0], fov: 42 },
  { t: 4.0, pos: [-0.4, 1.2, 3.9], look: [0, 1.02, 0], fov: 41 },
  { t: 5.1, pos: [1.85, 0.88, 1.7], look: [0, 1.38, 0], fov: 32 },
  { t: 6.9, pos: [1.6, 0.98, 1.82], look: [0, 1.34, 0], fov: 32 },
  { t: 8.5, pos: [0.25, 1.15, 3.35], look: [0, 1.12, 0], fov: 39 },
  { t: 10, pos: [0.0, 1.26, 2.95], look: [0, 1.16, 0], fov: 37 },
];

function render(t) {
  // 角色：波浪律动 → 转身 360° → 定点叉腰
  const spinK = easeInOutCubic(seg(t, 7.0, 7.8));
  char.root.rotation.y = TAU * spinK;
  const kHero = smoothstep(seg(t, 7.42, 7.98));
  const pose = poseMix(CLIPS.waveDance(t), CLIPS.hero(t), kHero);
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

  const closeK = smoothstep(seg(t, 4.2, 5.0)) * (1 - smoothstep(seg(t, 6.9, 7.5)));
  const focusK = smoothstep(seg(t, 7.35, 8.2));
  const beamFade = 1 - 0.82 * smoothstep(seg(t, 7.05, 8.0));
  const altPhase = Math.sin((t - 4.4) * 3.6);

  // 体积光束：目标点绕角色公转，特写阶段减弱，结尾收拢变暗
  for (const b of beams) {
    const a = b.a0 + t * b.speed;
    b.target.set(Math.cos(a) * b.tr, 0, Math.sin(a) * b.tr);
    b.pivot.lookAt(b.target.x, 0, b.target.z);
    b.mat.uniforms.uOpacity.value =
      b.opacity * beamFade * (1 - 0.45 * closeK) * (0.82 + 0.18 * Math.sin(t * 7 + b.a0 * 3));
  }

  // 聚光灯
  const baseI = 9 + 3 * Math.sin(t * 2.2);
  spotBlue.intensity = baseI * (1 - closeK) + closeK * 11 * (0.5 + 0.5 * altPhase);
  spotPink.intensity = baseI * (1 - closeK) + closeK * 11 * (0.5 + 0.5 * Math.sin((t - 4.4) * 3.6 + Math.PI));
  tmpTarget.copy(beams[0].target).lerp(CHEST, closeK);
  spotBlue.target.position.copy(tmpTarget);
  tmpTarget.copy(beams[1].target).lerp(CHEST, closeK);
  spotPink.target.position.copy(tmpTarget);
  // 结尾两侧聚光灯收束到角色
  if (focusK > 0.001) {
    spotBlue.target.position.lerp(CHEST, focusK);
    spotPink.target.position.lerp(CHEST, focusK);
    spotBlue.intensity = lerp(spotBlue.intensity, 9, focusK);
    spotPink.intensity = lerp(spotPink.intensity, 9, focusK);
  }
  focusSpot.intensity = 12 * focusK;
  keyLight.intensity = lerp(1.35, 0.62, closeK) * (1 - 0.45 * focusK);
  coolRim.intensity = lerp(0.5, 0.28, closeK);
  pinkRim.intensity = lerp(0.45, 0.28, closeK);

  // 地面圆环
  ringGroup.rotation.z = 0; // 由子元素旋转
  ringGroup.children[3].rotation.z = t * 0.5;
  ringGroup.children[4].rotation.z = -t * 0.7;
  ringGroup.children[5].rotation.z = t * 0.35;
  for (const r of ringMats) {
    const pulseBeat = 0.8 + 0.25 * Math.sin(t * TAU * 1.25 * 2 + r.baseOpacity * 9);
    r.mat.opacity = r.baseOpacity * pulseBeat * (1 - 0.55 * smoothstep(seg(t, 7.3, 8.3))) * (0.85 + 0.15 * closeK);
    r.mat.color.copy(r.base).multiplyScalar(0.85 + 0.3 * Math.sin(t * 3.1 + r.baseOpacity * 5));
  }
  floorGlowB.material.opacity = 0.3 * (1 - 0.5 * focusK);
  floorGlowP.material.opacity = 0.18 * (1 - 0.6 * focusK);

  // 背景随结尾变暗
  scene.fog.density = lerp(0.03, 0.072, smoothstep(seg(t, 7.15, 8.2)));
  scene.background.setHex(0x02030a);
  bloom.strength = 0.6 + 0.07 * closeK + 0.22 * pulse(t, 8.0, 0.4) + 0.02 * focusK;

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '04 · 霓虹激光矩阵 — 律动顶胸与动态光影扫射',
  render,
  resize,
});
