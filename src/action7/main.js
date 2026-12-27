// 07 · 赛博全息扫描：三段式材质切换炫技
// 0-3s  绿色激光自下而上扫过，银白金属雕像被逐层还原为蓝色紧身衣
// 3-7s  爵士舞活力摆胯挥臂，镜头围绕角色做 120° 半圆弧平滑运镜
// 7-10s 激光自上而下再次扫过，局部闪现半透明全息数据网格，恢复实体后定格 Pose
import * as THREE from 'three';
import { createRenderer, createComposer, studioEnvironment, makeGridMaterial, makeGlowSprite } from '../shared/fx.js';
import { poseMix, CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, pulse, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.02 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03070c);
scene.fog = new THREE.FogExp2(0x03070c, 0.04);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 120);
studioEnvironment(renderer, scene, 0.42);

// ---------------- 灯光 ----------------
scene.add(new THREE.HemisphereLight(0x7f9bd8, 0x05070c, 0.36));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
keyLight.position.set(2.4, 4.2, 4.4);
scene.add(keyLight);
const coolRim = new THREE.DirectionalLight(0x35c8ff, 0.6);
coolRim.position.set(-3.5, 2.4, -3.2);
scene.add(coolRim);
const greenRim = new THREE.DirectionalLight(0x4dffa0, 0.35);
greenRim.position.set(3.2, 1.8, -2.4);
scene.add(greenRim);

// ---------------- 实验室背景：网格墙 + 地面 ----------------
const gridMat = makeGridMaterial({ color: 0x2ab8ff, opacity: 0.55, cellsX: 22, cellsY: 12 });
const gridPlane = new THREE.Mesh(new THREE.PlaneGeometry(19, 10.5), gridMat);
gridPlane.position.set(0, 3.3, -3.5);
scene.add(gridPlane);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(44, 44),
  new THREE.MeshStandardMaterial({ color: 0x060b14, roughness: 0.35, metalness: 0.5 })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const floorGrid = new THREE.GridHelper(32, 32, 0x1e4f8a, 0x12305a);
floorGrid.position.y = 0.004;
floorGrid.material.transparent = true;
floorGrid.material.opacity = 0.38;
floorGrid.material.depthWrite = false;
scene.add(floorGrid);

// 两侧全息立柱灯带
for (const side of [-1, 1]) {
  const stripMat = new THREE.MeshBasicMaterial({
    color: 0x2ab8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 4.6), stripMat);
  strip.position.set(3.4 * side, 2.3, -3.42);
  scene.add(strip);
}

// 角色脚下扫描光圈
const padRingMat = new THREE.MeshBasicMaterial({
  color: 0x35c8ff, transparent: true, opacity: 0.28, side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const padRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.1, 72), padRingMat);
padRing.rotation.x = -Math.PI / 2;
padRing.position.y = 0.012;
scene.add(padRing);
const padRing2Mat = new THREE.MeshBasicMaterial({
  color: 0x35c8ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const padRing2 = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.75, 64, 1, 0, Math.PI * 1.4), padRing2Mat);
padRing2.rotation.x = -Math.PI / 2;
padRing2.position.y = 0.013;
scene.add(padRing2);

// ---------------- 高精度 GLB 角色（单网格扫描着色器：金属雕像 / 实体贴图 / 全息数据带） ----------------
const char = await loadHero({ scan: true });
scene.add(char.root);

// ---------------- 激光扫描环 ----------------
const laserGroup = new THREE.Group();
scene.add(laserGroup);
const laserTorusMat = new THREE.MeshBasicMaterial({
  color: 0x6dffa8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
});
const laserTorus = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.011, 8, 64), laserTorusMat);
laserTorus.rotation.x = Math.PI / 2;
const laserDiscMat = new THREE.MeshBasicMaterial({
  color: 0x4dffa0, transparent: true, opacity: 0.35, side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const laserDisc = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.96, 48), laserDiscMat);
laserDisc.rotation.x = -Math.PI / 2;
const laserGlow = makeGlowSprite(0x5dff9a, 1.3, 0.16);
laserGroup.add(laserTorus, laserDisc, laserGlow);
const laserLight = new THREE.PointLight(0x5dff9a, 0, 6, 2);
scene.add(laserLight);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.55, radius: 0.5, threshold: 0.52,
});

const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();

function render(t) {
  // 动作：爵士舞 → 结尾定格 Pose
  const kHero = smoothstep(seg(t, 8.7, 9.25));
  const pose = poseMix(CLIPS.jazz(t), CLIPS.hero(t), kHero);
  applyHeroPose(char, pose, t);

  // ---- 第一段：激光自下而上（0.2s → 2.9s），金属雕像 → 实体贴图 ----
  const scanUp = lerp(-0.3, 2.0, easeInOutCubic(seg(t, 0.2, 2.9)));
  char.scan.uMetalY.value = scanUp;

  // ---- 第二段：激光自上而下（7.1s → 8.6s），全息数据带随行下扫 ----
  const scanDown = lerp(1.95, -0.25, smoothstep(seg(t, 7.1, 8.6)));

  let laserY = null;
  let laserAlpha = 0;
  if (t >= 0.15 && t < 3.1) {
    laserY = scanUp;
    laserAlpha = smoothstep(seg(t, 0.15, 0.4)) * (1 - smoothstep(seg(t, 2.85, 3.1)));
  } else if (t >= 7.05 && t < 8.8) {
    laserY = scanDown;
    laserAlpha = smoothstep(seg(t, 7.05, 7.25)) * (1 - smoothstep(seg(t, 8.55, 8.8)));
  }
  laserGroup.visible = laserAlpha > 0.004;
  if (laserGroup.visible) {
    laserGroup.position.y = laserY;
    laserTorus.material.opacity = laserAlpha * 0.55;
    laserDisc.material.opacity = laserAlpha * 0.12;
    laserGlow.material.opacity = laserAlpha * 0.16;
    laserDisc.scale.setScalar(1 + 0.08 * Math.sin(t * 22));
    laserDisc.rotation.z = t * 1.6;
    laserLight.position.set(0, laserY + 0.1, 0.35);
    laserLight.intensity = laserAlpha * 1.2;
  } else {
    laserLight.intensity = 0;
  }

  // 全息数据光泽：第二段扫描时跟随激光的窄带 + 结尾全身闪现
  if (t >= 7.1 && t < 8.6) {
    char.scan.uGhostY.value = scanDown;
    char.scan.uFlash.value = 0;
  } else if (t >= 8.6 && t < 9.3) {
    char.scan.uGhostY.value = -10;
    char.scan.uFlash.value = 0.55 * (1 - smoothstep(seg(t, 8.6, 9.25)));
    if (char.scan.uFlash.value < 0.01) char.scan.uFlash.value = 0;
  } else {
    char.scan.uGhostY.value = -10;
    char.scan.uFlash.value = 0;
  }

  // 背景网格墙扫描脉冲
  gridMat.uniforms.uTime.value = t;
  let scanU = -1;
  if (laserY !== null) scanU = THREE.MathUtils.clamp(laserY / 1.8, 0, 1);
  gridMat.uniforms.uScan.value = scanU;

  // 相机：轻缓环绕 → 120° 半圆弧运镜 → 结尾缓慢收束
  const kArc = easeInOutCubic(seg(t, 3, 7));
  const kEnd = easeInOutCubic(seg(t, 7, 10));
  const theta = -0.55 + 0.15 * smoothstep(seg(t, 0, 3)) + (TAU / 3) * kArc - 0.55 * kEnd;
  const r = 3.45 - 0.25 * smoothstep(seg(t, 0, 3)) - 0.25 * kArc - 0.15 * kEnd;
  const h = 1.12 + 0.06 * Math.sin(t * 0.5) + 0.06 * kEnd;
  camPos.set(Math.sin(theta) * r, h, Math.cos(theta) * r);
  lookAt.set(0, 1.05, 0);
  camera.position.copy(camPos);
  camera.lookAt(lookAt);
  const fov = 40 - 2 * kEnd;
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 底座光环 & 氛围
  padRing.material.opacity = 0.26 + 0.12 * Math.sin(t * 2.6) + 0.12 * laserAlpha;
  padRing2.rotation.z = t * 0.6;
  padRing2.material.opacity = 0.2 + 0.08 * Math.sin(t * 3.1) + 0.1 * laserAlpha;
  keyLight.intensity = 1.55 + 0.12 * Math.sin(t * 2.2);
  bloom.strength = 0.52 + 0.05 * laserAlpha + 0.07 * pulse(t, 8.82, 0.22);

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '07 · 赛博全息扫描 — 三段式材质切换炫技',
  render,
  resize,
});
