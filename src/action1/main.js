// 01 · 赛博网格 T 台：高跟猫步与 360° 环绕运镜
// 0-4s 低角度仰拍，角色沿发光网格中线走来，镜头匀速后退
// 4-7s 定点叉腰，镜头 180° 快速弧线环绕
// 7-10s 推近至上半身中景，两侧霓虹灯柱亮起冷暖双色轮廓光
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createRenderer, createComposer, studioEnvironment, makeShadowBlob } from '../shared/fx.js';
import { poseMix, CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, pulse } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.0 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x01020a);
scene.fog = new THREE.FogExp2(0x01020a, 0.038);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 160);
studioEnvironment(renderer, scene, 0.22);

// ---------------- 灯光 ----------------
scene.add(new THREE.HemisphereLight(0x88aaff, 0x080a18, 0.32));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
keyLight.position.set(2.2, 5, 5.5);
scene.add(keyLight);
const coolRim = new THREE.DirectionalLight(0x35c8ff, 0.52);
coolRim.position.set(-4, 2.6, -3);
scene.add(coolRim);
const warmRim = new THREE.DirectionalLight(0xff5fa8, 0.5);
warmRim.position.set(4, 2.2, -4);
scene.add(warmRim);

// 两侧霓虹灯柱的点光源（7s 后亮起）
const pillarLightL = new THREE.PointLight(0xff8a4a, 0, 9, 2); // 暖色（画面左侧）
pillarLightL.position.set(-1.75, 1.55, 0.25);
const pillarLightR = new THREE.PointLight(0x35c8ff, 0, 9, 2); // 冷色（画面右侧）
pillarLightR.position.set(1.75, 1.55, 0.25);
scene.add(pillarLightL, pillarLightR);

// ---------------- 镜面反射地板 + 发光网格 ----------------
const floor = new Reflector(new THREE.PlaneGeometry(44, 90), {
  textureWidth: 1024,
  textureHeight: 1024,
  color: 0x0a1226,
  clipBias: 0.003,
});
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, -14);
scene.add(floor);

const gridCyan = new THREE.GridHelper(88, 88, 0x2ad4ff, 0x16305a);
gridCyan.position.set(0, 0.004, -14);
gridCyan.material.transparent = true;
gridCyan.material.opacity = 0.55;
gridCyan.material.depthWrite = false;
scene.add(gridCyan);

const gridPink = new THREE.GridHelper(88, 88, 0xff3ec8, 0xff3ec8);
gridPink.position.set(0.5, 0.005, -13.5);
gridPink.material.transparent = true;
gridPink.material.opacity = 0.24;
gridPink.material.blending = THREE.AdditiveBlending;
gridPink.material.depthWrite = false;
scene.add(gridPink);

// 中线光带
const stripMat = new THREE.MeshBasicMaterial({
  color: 0x9fe8ff, transparent: true, opacity: 0.9,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 80), stripMat);
strip.rotation.x = -Math.PI / 2;
strip.position.set(0, 0.009, -14);
scene.add(strip);
const stripHaloMat = new THREE.MeshBasicMaterial({
  color: 0x2ab8ff, transparent: true, opacity: 0.18,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const stripHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 80), stripHaloMat);
stripHalo.rotation.x = -Math.PI / 2;
stripHalo.position.set(0, 0.008, -14);
scene.add(stripHalo);

// 地面科技圆环
const ringGroup = new THREE.Group();
ringGroup.position.set(0, 0.012, 0);
ringGroup.rotation.x = -Math.PI / 2;
scene.add(ringGroup);
function makeArcRing(inner, outer, color, opacity, thetaStart, thetaLength) {
  const geo = new THREE.RingGeometry(inner, outer, 48, 1, thetaStart, thetaLength);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}
const rings = [
  makeArcRing(0.98, 1.03, 0x35c8ff, 0.9, 0, Math.PI * 1.55),
  makeArcRing(1.03, 1.05, 0xff3ec8, 0.7, Math.PI * 1.6, Math.PI * 0.28),
  makeArcRing(0.78, 0.8, 0xff3ec8, 0.75, 0.4, Math.PI * 0.9),
  makeArcRing(0.78, 0.795, 0x35c8ff, 0.7, Math.PI * 1.35, Math.PI * 0.5),
];
rings.forEach((r) => ringGroup.add(r));

// ---------------- 霓虹灯柱 ----------------
const PILLAR_Z = [-5.2, -3.2, -1.2, 0.8, 2.8];
const pillarMats = [];
const pillarGlows = [];
function addPillar(x, color) {
  const base = new THREE.Color(color);
  const mat = new THREE.MeshBasicMaterial({ color: base.clone() });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.5, 0.07), mat);
  bar.position.set(x, 1.75, 0);
  // 灯柱底座
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0x101a30, metalness: 0.8, roughness: 0.3 })
  );
  plinth.position.set(x, 0.04, 0);
  bar.userData.baseColor = base;
  pillarMats.push(mat);
  const glow = makePillarHalo(color);
  glow.position.set(x, 1.7, 0);
  pillarGlows.push(glow);
  return [bar, plinth, glow];
}
function makePillarHalo(color) {
  // 竖向光晕面片
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.85, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, color, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 3.8), mat);
  m.userData.mat = mat;
  return m;
}
for (const z of PILLAR_Z) {
  const l = addPillar(-3.75, 0xff7a3c); // 暖色
  const r = addPillar(3.75, 0x35c8ff); // 冷色
  [...l, ...r].forEach((m) => { m.position.z = z; scene.add(m); });
}

// ---------------- 角色 ----------------
const char = await loadHero();
char.root.position.z = -4.2;
scene.add(char.root);

const shadowBlob = makeShadowBlob(1.35, 0.42);
scene.add(shadowBlob);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.48, radius: 0.5, threshold: 0.7,
});

// 相机环绕衔接参数（t=4s 时与走秀机位对齐）
const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const CAM_X0 = 0.35;
const CAM_Z0 = 2.92;
const THETA0 = Math.atan2(CAM_X0, CAM_Z0);
const R0 = Math.hypot(CAM_X0, CAM_Z0);

function render(t) {
  const time = Math.min(t, 4);
  const charZ = -4.2 + 1.05 * time;
  char.root.position.z = charZ;
  shadowBlob.position.set(0, 0.008, charZ);

  // 动作：猫步 → 叉腰定点（3.82s 起 0.46s 混合）
  const kPose = smoothstep(seg(t, 3.82, 4.28));
  const pose = poseMix(CLIPS.catwalk(t), CLIPS.handsOnHips(t), kPose);
  applyHeroPose(char, pose, t);

  // 相机
  let fov;
  if (t < 4) {
    const k = t / 4;
    camPos.set(lerp(0.9, CAM_X0, k), lerp(0.5, 0.78, k), charZ + lerp(3.25, CAM_Z0, k));
    lookAt.set(0, lerp(0.9, 1.02, k), charZ + 0.1);
    fov = lerp(46, 43, k);
  } else {
    const k1 = easeInOutCubic(seg(t, 4, 7));
    const k2 = easeInOutCubic(seg(t, 7, 10));
    const theta = THETA0 + Math.PI * k1 + Math.PI * k2;
    const r = lerp(lerp(R0, 3.15, k1), 1.78, k2);
    const h = lerp(lerp(0.78, 1.05, k1), 1.35, k2);
    const lookY = lerp(lerp(1.02, 1.02, k1), 1.34, k2);
    fov = lerp(lerp(43, 42, k1), 38, k2);
    camPos.set(Math.sin(theta) * r, h, Math.cos(theta) * r);
    lookAt.set(0, lookY, 0);
  }
  camera.position.copy(camPos);
  camera.lookAt(lookAt);
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 地面圆环旋转 + 定点脉冲
  const ringPulse = 1 + 0.35 * pulse(t, 4.25, 0.35);
  ringGroup.scale.setScalar(ringPulse);
  ringGroup.rotation.z = t * 0.45;
  rings[2].rotation.z = -t * 0.9;
  rings[3].rotation.z = t * 1.2;
  ringGroup.visible = t > 0.2;

  // 霓虹灯柱：7s 起亮起
  const lightK = smoothstep(seg(t, 6.82, 7.45));
  const flicker = 0.85 + 0.15 * Math.sin(t * 31.0) * (1 - seg(t, 7.4, 8.2));
  const glowK = lightK * flicker;
  pillarMats.forEach((mat) => {
    // 用自定义属性保存基色
    if (!mat.userData.base) mat.userData.base = mat.color.clone();
    mat.color.copy(mat.userData.base).multiplyScalar(0.1 + glowK * 1.05);
  });
  pillarGlows.forEach((g) => {
    g.visible = glowK > 0.01;
    g.userData.mat.opacity = glowK * 0.38;
  });
  pillarLightL.intensity = 10 * glowK;
  pillarLightR.intensity = 10 * glowK;

  // 地板光带呼吸
  stripMat.opacity = 0.72 + 0.2 * Math.sin(t * 3.2) + 0.25 * glowK;
  bloom.strength = 0.48 + 0.1 * glowK + 0.22 * pulse(t, 4.25, 0.4);

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '01 · 赛博网格 T 台 — 高跟猫步与 360° 环绕运镜',
  render,
  resize,
});
