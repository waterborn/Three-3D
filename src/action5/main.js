// 05 · 格斗游戏选人界面：战斗起手式与动态呼吸
// 0-3s  镜头从蓝色高跟靴快速向上摇拍（Tilt Up），最终定格在锐利的眼神
// 3-7s  双拳微握的格斗待机姿态，重心左右律动，胸口随呼吸起伏
// 7-10s 模拟选人确认：先微微后拉再猛然前推 + 镜头震动，底座法阵爆发蓝光
import * as THREE from 'three';
import { createRenderer, createComposer, studioEnvironment, glowTexture, makeFloorGlow, makeGlowSprite } from '../shared/fx.js';
import { CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, easeInCubic, pulse, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.05 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03060d);
scene.fog = new THREE.FogExp2(0x03060d, 0.045);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 120);
studioEnvironment(renderer, scene, 0.28);

// ---------------- 灯光 ----------------
scene.add(new THREE.HemisphereLight(0x6f8cff, 0x05060c, 0.26));

const spotKey = new THREE.SpotLight(0xfff1dd, 14, 22, 0.5, 0.65, 1.5);
spotKey.position.set(1.9, 4.4, 3.6);
spotKey.target.position.set(0, 1.15, 0);
scene.add(spotKey, spotKey.target);

const spotRim = new THREE.SpotLight(0x4fa8ff, 10, 22, 0.55, 0.6, 1.5);
spotRim.position.set(-2.6, 2.8, -2.6);
spotRim.target.position.set(0, 1.35, 0);
scene.add(spotRim, spotRim.target);

const fillLight = new THREE.DirectionalLight(0x8fb4ff, 0.4);
fillLight.position.set(-2.2, 1.6, 3.4);
scene.add(fillLight);

const magicLight = new THREE.PointLight(0x45b6ff, 1.5, 9, 2);
magicLight.position.set(0, 1.35, -1.0);
scene.add(magicLight);

// ---------------- 悬浮六边形底座 ----------------
const pedestal = new THREE.Group();
scene.add(pedestal);

const metalMat = new THREE.MeshStandardMaterial({ color: 0x18243f, metalness: 0.85, roughness: 0.3 });
const metalMat2 = new THREE.MeshStandardMaterial({ color: 0x223356, metalness: 0.85, roughness: 0.26 });
const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.58, 0.16, 6), metalMat);
tier1.position.y = -0.16;
const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.26, 0.12, 6), metalMat2);
tier2.position.y = -0.06;
pedestal.add(tier1, tier2);

const edgeMatA = new THREE.LineBasicMaterial({ color: 0x2f7bd6, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending });
const edgeMatB = new THREE.LineBasicMaterial({ color: 0x55dcff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
const edge1 = new THREE.LineSegments(new THREE.EdgesGeometry(tier1.geometry), edgeMatA);
edge1.position.copy(tier1.position);
const edge2 = new THREE.LineSegments(new THREE.EdgesGeometry(tier2.geometry), edgeMatB);
edge2.position.copy(tier2.position);
pedestal.add(edge1, edge2);

// 底座顶部发光环
const topRingMat = new THREE.MeshBasicMaterial({ color: 0x45d6ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
const topRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.012, 8, 72), topRingMat);
topRing.rotation.x = Math.PI / 2;
topRing.position.y = 0.012;
const topRing2Mat = new THREE.MeshBasicMaterial({ color: 0xa66bff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
const topRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.01, 8, 64), topRing2Mat);
topRing2.rotation.x = Math.PI / 2;
topRing2.position.y = 0.014;
pedestal.add(topRing, topRing2);

// 地面网格 + 底部光晕
const grid = new THREE.GridHelper(36, 36, 0x1b3f7a, 0x0c1c38);
grid.position.y = -0.3;
grid.material.transparent = true;
grid.material.opacity = 0.5;
scene.add(grid);
const underGlow = makeFloorGlow(0x2f6bff, 7.2, 0.22);
underGlow.position.y = -0.28;
scene.add(underGlow);
const pedSprite = makeGlowSprite(0x3f8cff, 3.4, 0.4);
pedSprite.position.set(0, -0.1, 0);
pedestal.add(pedSprite);

// ---------------- 背后旋转能量法阵 ----------------
const magic = new THREE.Group();
magic.position.set(0, 1.32, -1.38);
scene.add(magic);
const magicMats = [];
function registerMagicMat(mat, baseHex) {
  magicMats.push({ mat, base: new THREE.Color(baseHex) });
  return mat;
}
const mOuter = new THREE.Group();
const mHex = new THREE.Group();
const mInner = new THREE.Group();
magic.add(mOuter, mHex, mInner);

function glowTorus(radius, tube, color, arc = TAU) {
  const mat = registerMagicMat(
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
    color
  );
  return new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 72, arc), mat);
}
// 外圈
mOuter.add(glowTorus(1.18, 0.014, 0x45d6ff));
const arc1 = glowTorus(1.31, 0.009, 0x45d6ff, Math.PI * 0.6);
arc1.rotation.z = 0.3;
const arc2 = glowTorus(1.31, 0.009, 0xa66bff, Math.PI * 0.4);
arc2.rotation.z = Math.PI * 1.15;
mOuter.add(arc1, arc2);
// 刻度
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * TAU;
  const tick = glowTorus(1.1, 0.006, 0x9fe8ff, 0.05);
  tick.rotation.z = a;
  mOuter.add(tick);
}
// 六芒星
function hexLoop(radius, color, rot, opacity = 0.8) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rot;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = registerMagicMat(
    new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
    color
  );
  return new THREE.LineLoop(geo, mat);
}
mHex.add(hexLoop(1.14, 0x45d6ff, 0, 0.85));
mHex.add(hexLoop(1.14, 0xa66bff, Math.PI / 6, 0.62));
mHex.add(hexLoop(0.56, 0x45d6ff, Math.PI / 6, 0.75));
// 内圈
mInner.add(glowTorus(0.84, 0.011, 0xa66bff));
mInner.add(glowTorus(0.5, 0.009, 0x45d6ff));
const arcIn = glowTorus(0.95, 0.007, 0x9fe8ff, Math.PI * 0.45);
mInner.add(arcIn);

// ---------------- 底部上升微光粒子 ----------------
const P_COUNT = 320;
const pRadius = new Float32Array(P_COUNT);
const pAngle = new Float32Array(P_COUNT);
const pSpeed = new Float32Array(P_COUNT);
const pY0 = new Float32Array(P_COUNT);
const pPos = new Float32Array(P_COUNT * 3);
const pCol = new Float32Array(P_COUNT * 3);
const cyan = new THREE.Color(0x55dcff);
const violet = new THREE.Color(0xa66bff);
const white = new THREE.Color(0xe8f6ff);
for (let i = 0; i < P_COUNT; i++) {
  pRadius[i] = 0.12 + Math.sqrt(Math.random()) * 1.35;
  pAngle[i] = Math.random() * TAU;
  pSpeed[i] = 0.22 + Math.random() * 0.5;
  pY0[i] = Math.random() * 2.8;
  const pick = Math.random();
  const c = pick < 0.55 ? cyan : pick < 0.85 ? violet : white;
  const dim = 0.5 + Math.random() * 0.5;
  pCol[i * 3] = c.r * dim;
  pCol[i * 3 + 1] = c.g * dim;
  pCol[i * 3 + 2] = c.b * dim;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const particles = new THREE.Points(
  pGeo,
  new THREE.PointsMaterial({
    size: 0.05, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  })
);
particles.frustumCulled = false;
scene.add(particles);

// ---------------- 角色（站在悬浮底座上） ----------------
const char = await loadHero();
char.root.position.y = 0.008;
pedestal.add(char.root);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.5, radius: 0.45, threshold: 0.55,
});

const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();

function render(t) {
  applyHeroPose(char, CLIPS.fightingIdle(t), t);

  // 底座悬浮
  const burst = smoothstep(seg(t, 7.92, 8.15)) * (0.5 + 0.5 * Math.exp(-Math.max(0, t - 8.2) * 1.1));
  pedestal.position.y = 0.03 * Math.sin(t * 1.2) + 0.05 * burst;
  topRing.material.opacity = 0.42 + 0.18 * Math.sin(t * 3.2) + 0.22 * burst;
  topRing2.material.opacity = 0.3 + 0.12 * Math.sin(t * 2.6 + 1) + 0.18 * burst;
  edgeMatA.opacity = 0.55 + 0.2 * Math.sin(t * 2.1) + 0.15 * burst;
  edgeMatB.opacity = 0.62 + 0.15 * Math.sin(t * 2.7) + 0.15 * burst;
  underGlow.material.opacity = 0.2 + 0.08 * Math.sin(t * 1.6) + 0.2 * burst;
  pedSprite.material.opacity = 0.14 + 0.06 * Math.sin(t * 2) + 0.16 * burst;

  // 法阵旋转 & 爆发
  const breath = 0.5 + 0.5 * Math.sin(t * 2.1);
  mOuter.rotation.z = t * 0.35;
  mHex.rotation.z = -t * 0.55;
  mInner.rotation.z = t * 0.85;
  magic.scale.setScalar(1 + 0.1 * burst + 0.015 * Math.sin(t * 3));
  magic.position.y = 1.32 + 0.03 * Math.sin(t * 1.2);
  for (const { mat, base } of magicMats) {
    mat.color.copy(base).multiplyScalar(1 + 0.7 * burst + 0.08 * breath);
    mat.opacity = Math.min(1, 0.45 + 0.12 * burst);
  }
  magicLight.intensity = 1.5 + 4 * burst;

  // 上升粒子
  const speedScale = 1 + 1.1 * burst;
  for (let i = 0; i < P_COUNT; i++) {
    const y = (pY0[i] + t * pSpeed[i] * speedScale) % 2.8;
    const a = pAngle[i] + t * 0.35 + y * 0.4;
    const r = pRadius[i] * (1 - y * 0.08);
    pPos[i * 3] = Math.cos(a) * r;
    pPos[i * 3 + 1] = y;
    pPos[i * 3 + 2] = Math.sin(a) * r;
  }
  pGeo.attributes.position.needsUpdate = true;

  // 灯光
  spotKey.intensity = 14 + 3 * burst;
  spotRim.intensity = 10 + 3 * burst;

  // 相机：脚部 Tilt Up → 格斗待机中景 → 后拉 + 猛推震动
  let px, py, pz, lx, ly, lz, fov;
  if (t < 3) {
    const k = easeInOutCubic(seg(t, 0.15, 2.75));
    px = lerp(0.6, 0.3, k);
    py = lerp(0.72, 1.46, k);
    pz = lerp(2.35, 1.5, k);
    lx = 0; ly = lerp(0.14, 1.57, k); lz = 0.02;
    fov = lerp(42, 33, k);
  } else if (t < 7) {
    const k = smoothstep(seg(t, 3.0, 7.0));
    px = lerp(0.28, -0.58, k);
    py = lerp(1.48, 1.28, k);
    pz = lerp(1.46, 2.4, k);
    lx = 0; ly = lerp(1.57, 1.2, k); lz = 0;
    fov = lerp(33, 40, k);
  } else {
    const kPull = smoothstep(seg(t, 7.0, 7.7));
    const kPush = easeInCubic(seg(t, 7.72, 8.18));
    let z = lerp(2.4, 3.35, kPull);
    z = lerp(z, 1.55, kPush);
    let y = lerp(1.28, 1.32, kPull);
    y = lerp(y, 1.42, kPush);
    const x = lerp(-0.58, 0.0, smoothstep(seg(t, 7.0, 7.9)));
    px = x; py = y; pz = z;
    lx = 0; ly = lerp(1.2, 1.32, kPush); lz = 0;
    fov = lerp(lerp(40, 42, kPull), 35, kPush);
    const shakeAmp =
      (t > 7.9 ? Math.exp(-(t - 8.05) * 3.0) : 0) * (kPush > 0.55 ? (kPush - 0.55) / 0.45 : 0);
    if (shakeAmp > 0.001) {
      px += (Math.sin(t * 173.0) + Math.sin(t * 97.0)) * 0.5 * 0.078 * shakeAmp;
      py += (Math.sin(t * 131.0 + 1.0) + Math.sin(t * 211.0)) * 0.5 * 0.078 * shakeAmp;
    }
  }
  camPos.set(px, py, pz);
  lookAt.set(lx, ly, lz);
  camera.position.copy(camPos);
  camera.lookAt(lookAt);
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  bloom.strength = 0.5 + 0.18 * pulse(t, 8.1, 0.32);

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '05 · 格斗游戏选人界面 — 战斗起手式与动态呼吸',
  render,
  resize,
});
