// 02 · 粒子星河唤醒：从数据线框到实体化热舞
// 0-3s  半透明蓝色线框全息投影静止，金色/蓝色粒子星河向她汇聚
// 3-5s  能量扫描光环从头顶扫至脚底，线框瞬间转化为全彩实体，触发桑巴舞
// 5-10s 大幅扭动腰胯，粒子随节拍向外律动，镜头螺旋上升拉远
import * as THREE from 'three';
import { createRenderer, createComposer, studioEnvironment, glowTexture, makeGlowSprite, makeFloorGlow } from '../shared/fx.js';
import { poseMix, CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, pulse, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.02 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x010208);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200);
studioEnvironment(renderer, scene, 0.2);

// ---------------- 灯光 ----------------
scene.add(new THREE.HemisphereLight(0x90a8ff, 0x06070f, 0.4));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
keyLight.position.set(2.4, 4.2, 4.6);
scene.add(keyLight);
const cyanRim = new THREE.DirectionalLight(0x35c8ff, 0.75);
cyanRim.position.set(-4, 2.4, -3.4);
scene.add(cyanRim);
const goldRim = new THREE.DirectionalLight(0xffc35a, 0.55);
goldRim.position.set(4, 2.8, -3.0);
scene.add(goldRim);

// ---------------- 高精度 GLB 角色（扫描着色器：全息投影 → 实体贴图） ----------------
const char = await loadHero({ scan: true });
scene.add(char.root);

// 扫描能量环
const scanGroup = new THREE.Group();
scene.add(scanGroup);
const scanTorus = new THREE.Mesh(
  new THREE.TorusGeometry(0.62, 0.016, 8, 64),
  new THREE.MeshBasicMaterial({ color: 0x8df4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
);
scanTorus.rotation.x = Math.PI / 2;
const scanRing = new THREE.Mesh(
  new THREE.RingGeometry(0.5, 0.92, 48),
  new THREE.MeshBasicMaterial({ color: 0x35c8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
);
scanRing.rotation.x = -Math.PI / 2;
const scanGlow = makeGlowSprite(0x6fe8ff, 1.15, 0);
scanGroup.add(scanTorus, scanRing, scanGlow);
const scanLight = new THREE.PointLight(0x7df0ff, 0, 7, 2);
scene.add(scanLight);

// 角色背光光晕 & 地面辉光
const aura = makeGlowSprite(0x2a6bff, 6.0, 0.16);
aura.position.set(0, 1.2, -0.8);
scene.add(aura);
const floorGlow = makeFloorGlow(0x2f7bff, 6.5, 0.35);
scene.add(floorGlow);

// ---------------- 粒子星河 ----------------
const COUNT = 4200;
const pRadius = new Float32Array(COUNT);
const pAngle = new Float32Array(COUNT);
const pY = new Float32Array(COUNT);
const pSpeed = new Float32Array(COUNT);
const pPhase = new Float32Array(COUNT);
const positions = new Float32Array(COUNT * 3);
const colors = new Float32Array(COUNT * 3);
const cGold = new THREE.Color(0xffc35a);
const cBlue = new THREE.Color(0x4aa8ff);
const cCyan = new THREE.Color(0x9fe8ff);
for (let i = 0; i < COUNT; i++) {
  pRadius[i] = 0.85 + Math.pow(Math.random(), 0.7) * 4.9;
  pAngle[i] = Math.random() * TAU;
  pY[i] = -0.95 + Math.random() * 3.6;
  pSpeed[i] = 0.12 + 0.32 / (0.6 + pRadius[i]) + Math.random() * 0.08;
  pPhase[i] = Math.random() * TAU;
  const pick = Math.random();
  const c = pick < 0.55 ? cGold : pick < 0.85 ? cBlue : cCyan;
  const dim = 0.55 + Math.random() * 0.45;
  colors[i * 3] = c.r * dim;
  colors[i * 3 + 1] = c.g * dim;
  colors[i * 3 + 2] = c.b * dim;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
const pMat = new THREE.PointsMaterial({
  size: 0.06, map: glowTexture(), vertexColors: true, transparent: true,
  opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
});
const particles = new THREE.Points(pGeo, pMat);
particles.frustumCulled = false;
scene.add(particles);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.55, radius: 0.5, threshold: 0.55,
});

const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();

function render(t) {
  // 姿势：静止待机 → 桑巴热舞
  const kDance = smoothstep(seg(t, 3.35, 4.15));
  const pose = poseMix(CLIPS.idle(t), CLIPS.samba(t), kDance);
  applyHeroPose(char, pose, t);

  // 扫描线（3.2s 头顶 → 4.8s 脚底）：扫描前全息投影，扫描后实体贴图
  let scanY = -0.3;
  if (t >= 3.15) {
    scanY = lerp(-0.3, 2.0, easeInOutCubic(seg(t, 3.2, 4.8)));
  }
  char.scan.uHoloY.value = scanY;

  const scanAlpha = smoothstep(seg(t, 3.15, 3.35)) * (1 - smoothstep(seg(t, 4.8, 4.98)));
  scanGroup.visible = scanAlpha > 0.005;
  if (scanGroup.visible) {
    scanGroup.position.y = scanY;
    scanTorus.material.opacity = scanAlpha * 0.55;
    scanRing.material.opacity = scanAlpha * 0.14;
    scanGlow.material.opacity = scanAlpha * 0.12;
    scanGlow.position.set(0, 0.05, 0);
    const s = 1 + 0.18 * Math.sin(t * 14);
    scanRing.scale.setScalar(s);
    scanGroup.rotation.y = t * 2.2;
  }
  scanLight.position.set(0, Math.max(0.15, scanY), 0.25);
  scanLight.intensity = scanAlpha * 1.6;

  // 粒子：汇聚（0-3s）→ 扫描波推动（3-4.8s）→ 随节拍律动（4s+）
  const converge = smoothstep(seg(t, 0, 3.0));
  const beat = t * TAU * 1.7;
  const waveR = (t - 3.15) * 3.4;
  const waveK = smoothstep(seg(t, 3.1, 3.4)) * (1 - smoothstep(seg(t, 4.3, 4.9)));
  const danceK = kDance;
  const cy = 1.15;
  for (let i = 0; i < COUNT; i++) {
    const ph = pPhase[i];
    let r = pRadius[i] * (1 - 0.32 * converge);
    r *= 1 + 0.05 * Math.sin(t * 1.3 + ph);
    if (waveK > 0.001) {
      const d = pRadius[i] - waveR;
      r += Math.exp(-d * d * 2.6) * 0.85 * waveK;
    }
    if (danceK > 0.001) {
      const b = 0.5 + 0.5 * Math.sin(beat + pRadius[i] * 1.4);
      r += b * 0.42 * danceK;
    }
    const a = pAngle[i] + t * pSpeed[i] * (1 + 0.6 * converge + 0.5 * danceK);
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = cy + pY[i] * (0.82 + 0.1 * converge) + 0.14 * Math.sin(t * 1.1 + ph);
    positions[i * 3 + 2] = Math.sin(a) * r;
  }
  pGeo.attributes.position.needsUpdate = true;

  // 相机：缓慢推进 → 扫描环绕 → 螺旋上升拉远
  const kA = smoothstep(seg(t, 0, 3.4));
  const kB = smoothstep(seg(t, 3.4, 5.0));
  const kC = easeInOutCubic(seg(t, 5.0, 10.0));
  const theta = lerp(-0.14, -0.05, kA) + 0.4 * kB + 1.55 * kC;
  let r = lerp(lerp(4.6, 3.72, kA), 3.55, kB);
  r = lerp(r, 5.75, kC);
  let h = lerp(lerp(1.3, 1.16, kA), 1.12, kB);
  h = lerp(h, 2.9, kC);
  const lookY = lerp(1.08, 1.0, kC);
  const fov = 42 - 2 * kA + 2.2 * kC;
  camPos.set(Math.sin(theta) * r, h, Math.cos(theta) * r);
  lookAt.set(0, lookY, 0);
  camera.position.copy(camPos);
  camera.lookAt(lookAt);
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 氛围
  aura.material.opacity = 0.13 + 0.02 * scanAlpha + 0.1 * danceK * (0.5 + 0.5 * Math.sin(beat));
  floorGlow.material.opacity = 0.26 + 0.16 * danceK * (0.5 + 0.5 * Math.sin(beat + 1));
  bloom.strength = 0.52 + 0.06 * pulse(t, 4.0, 0.5) + 0.06 * danceK;

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '02 · 粒子星河唤醒 — 从数据线框到实体化热舞',
  render,
  resize,
});
