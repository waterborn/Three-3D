// 10 · 黄金比例特写：极速多机位节奏剪辑
// 0-2s  特写脚下蓝色高跟靴踩点节奏
// 2-5s  中近景聚焦腰部黄色腰带与髋部左右扭动
// 5-8s  上半身特写，随舞蹈节奏欢快律动
// 8-10s 瞬间切回全身大远景，镜头快速旋转半圈定格在张开双臂瞬间
import * as THREE from 'three';
import { createRenderer, createComposer, studioEnvironment, createBeam, makeFloorGlow } from '../shared/fx.js';
import { poseMix, CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeOutCubic, pulse, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.02 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 120);
studioEnvironment(renderer, scene, 0.22);

// ---------------- 三盏高对比度戏剧聚光灯 ----------------
scene.add(new THREE.HemisphereLight(0x2a3350, 0x030406, 0.22));

// 主光：打亮当前特写部位（目标点随段落切换）
const keySpot = new THREE.SpotLight(0xfff0dd, 12, 22, 0.46, 0.62, 1.5);
keySpot.position.set(0.9, 4.3, 3.4);
keySpot.target.position.set(0, 1.3, 0);
scene.add(keySpot, keySpot.target);

// 两盏冷色轮廓光
const coolSpotL = new THREE.SpotLight(0x35c8ff, 11, 22, 0.5, 0.6, 1.5);
coolSpotL.position.set(-2.7, 2.6, -2.4);
coolSpotL.target.position.set(0, 1.2, 0);
scene.add(coolSpotL, coolSpotL.target);

const coolSpotR = new THREE.SpotLight(0x8a5cff, 10, 22, 0.5, 0.6, 1.5);
coolSpotR.position.set(2.7, 2.4, -2.4);
coolSpotR.target.position.set(0, 1.25, 0);
scene.add(coolSpotR, coolSpotR.target);

// 可见体积光束
const keyBeam = createBeam(0xffe6c8, { height: 6.6, radius: 0.7, opacity: 0.13 });
keyBeam.position.copy(keySpot.position);
scene.add(keyBeam);
const coolBeamL = createBeam(0x35c8ff, { height: 7.2, radius: 0.72, opacity: 0.26 });
coolBeamL.position.copy(coolSpotL.position);
coolBeamL.lookAt(0, 1.2, 0);
scene.add(coolBeamL);
const coolBeamR = createBeam(0x8a5cff, { height: 7.2, radius: 0.72, opacity: 0.24 });
coolBeamR.position.copy(coolSpotR.position);
coolBeamR.lookAt(0, 1.25, 0);
scene.add(coolBeamR);

// 主光在地面 / 脚下形成的小光斑
const keyPool = makeFloorGlow(0xfff0dd, 3.2, 0.16);
scene.add(keyPool);

// ---------------- 角色 ----------------
const char = await loadHero();
scene.add(char.root);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.48, radius: 0.45, threshold: 0.58,
});

const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const keyTarget = new THREE.Vector3();
let lastPhase = -1;

function render(t) {
  // 段落：0 靴子踩点 / 1 腰部扭动 / 2 上半身特写 / 3 全身大远景旋转定格
  const phase = t < 2 ? 0 : t < 5 ? 1 : t < 8 ? 2 : 3;

  // 动作：踩点舞步 → 扭扭舞 → 张开双臂定格
  let pose;
  if (t < 2) {
    pose = CLIPS.tapDance(t);
  } else if (t < 8) {
    pose = CLIPS.twist(t);
  } else {
    pose = poseMix(CLIPS.twist(t), CLIPS.armsOpen(t), smoothstep(seg(t, 8.0, 8.42)));
  }
  applyHeroPose(char, pose, t);

  // 主光目标随镜头切换（硬切）
  if (phase === 0) keyTarget.set(0, 0.32, 0.06);
  else if (phase === 1) keyTarget.set(0, 1.06, 0.02);
  else if (phase === 2) keyTarget.set(0, 1.42, 0.0);
  else keyTarget.set(0, 1.05, 0.0);
  if (phase !== lastPhase) {
    keySpot.target.position.copy(keyTarget);
    keyBeam.lookAt(keyTarget.x, keyTarget.y, keyTarget.z);
    lastPhase = phase;
  }

  // 相机（硬切多机位）
  let fov = 32;
  if (phase === 0) {
    // 高跟靴踩点特写：低机位贴近地面缓缓推进
    const k = seg(t, 0, 2);
    camPos.set(lerp(0.56, 0.42, k), lerp(0.2, 0.16, k), lerp(0.95, 0.82, k));
    lookAt.set(0.02, 0.17, 0.06);
    fov = 32;
  } else if (phase === 1) {
    // 腰部黄色腰带 & 髋部扭动中近景
    const k = seg(t, 2, 5);
    camPos.set(lerp(0.44, 0.14, k), lerp(1.04, 1.09, k), lerp(1.36, 1.24, k));
    lookAt.set(-0.02, 1.05, 0.02);
    fov = 30;
  } else if (phase === 2) {
    // 上半身特写：缓慢横移弧线
    const k = smoothstep(seg(t, 5, 8));
    camPos.set(lerp(0.55, -0.36, k), lerp(1.5, 1.54, k), lerp(1.62, 1.5, k));
    lookAt.set(0, 1.42, 0.02);
    fov = 30;
  } else {
    // 全身大远景：快速旋转半圈后定格（结尾正面 3/4 张开双臂）
    const k = easeOutCubic(seg(t, 8.0, 9.25));
    const theta = lerp(-2.6, 0.35, k) + 0.02 * seg(t, 9.25, 10);
    const r = lerp(4.7, 4.15, k) - 0.1 * seg(t, 9.25, 10);
    camPos.set(Math.sin(theta) * r, lerp(1.45, 1.32, k), Math.cos(theta) * r);
    lookAt.set(0, 1.08, 0);
    fov = 42;
  }
  camera.position.copy(camPos);
  camera.lookAt(lookAt);
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 光束随段落变化
  const keyBeamMat = keyBeam.userData.mat;
  keyBeamMat.uniforms.uOpacity.value = 0.13 + 0.05 * Math.sin(t * 5.2);
  const wideK = smoothstep(seg(t, 8.0, 8.5));
  coolBeamL.userData.mat.uniforms.uOpacity.value = 0.24 + 0.1 * Math.sin(t * 3.1) + 0.14 * wideK;
  coolBeamR.userData.mat.uniforms.uOpacity.value = 0.22 + 0.1 * Math.sin(t * 3.1 + 1.4) + 0.14 * wideK;
  keySpot.intensity = 12 + 1.5 * Math.sin(t * 2.3) + 5 * wideK;
  coolSpotL.intensity = 11 + 5 * wideK;
  coolSpotR.intensity = 10 + 5 * wideK;
  keyPool.position.set(keyTarget.x, 0.011, keyTarget.z);
  keyPool.material.opacity = 0.08 + 0.04 * wideK;
  // 主光束跟随光源与目标
  keyBeam.lookAt(keyTarget.x, keyTarget.y, keyTarget.z);

  bloom.strength = 0.48 + 0.12 * wideK + 0.08 * pulse(t, 8.02, 0.12);
  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '10 · 黄金比例特写 — 极速多机位节奏剪辑',
  render,
  resize,
});
