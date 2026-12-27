// 06 · 镜面水波倒影：梦幻莫比乌斯环背景漫步
// 0-4s  广角全景，角色在镜面地板优雅前行，倒影清晰，莫比乌斯环缓缓扭转
// 4-8s  贴地低角度侧跟拍，流光色彩由冷蓝渐变暖金
// 8-10s 角色停步侧身望向镜头，身后几何光环形成完美圆形背光轮廓
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createRenderer, createComposer, studioEnvironment, makeShadowBlob, makeGlowSprite } from '../shared/fx.js';
import { poseMix, CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, pulse, camKeys, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.04 });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02040c);
scene.fog = new THREE.FogExp2(0x02040c, 0.03);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 160);
studioEnvironment(renderer, scene, 0.24);

// ---------------- 灯光 ----------------
scene.add(new THREE.HemisphereLight(0x7f9cff, 0x05070f, 0.36));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.7);
keyLight.position.set(2.5, 3.8, 4.6);
scene.add(keyLight);
const coolRim = new THREE.DirectionalLight(0x35c8ff, 0.55);
coolRim.position.set(-3.2, 2.6, -3.4);
scene.add(coolRim);
const warmRim = new THREE.DirectionalLight(0xffc86b, 0.42);
warmRim.position.set(3.2, 2.3, -3.2);
scene.add(warmRim);
const haloLight = new THREE.PointLight(0x5fa8ff, 6, 10, 2);
haloLight.position.set(0.3, 1.55, -1.1);
scene.add(haloLight);

// ---------------- 高反射镜面地板 ----------------
const mirror = new Reflector(new THREE.PlaneGeometry(46, 46), {
  textureWidth: 1024,
  textureHeight: 1024,
  color: 0x16233c,
  clipBias: 0.003,
});
mirror.rotation.x = -Math.PI / 2;
mirror.position.y = 0;
scene.add(mirror);

// 脚步扩散的水波光环
const ripples = [];
for (let i = 0; i < 3; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x6fb8ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 0.96, 64), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.006;
  scene.add(ring);
  ripples.push(ring);
}

// ---------------- 莫比乌斯环几何体 ----------------
function buildMobius(R = 1.5, halfW = 0.34, segU = 220, segV = 10) {
  const pos = [];
  const col = [];
  const uArr = [];
  const vArr = [];
  const idx = [];
  for (let i = 0; i <= segU; i++) {
    const u = (i / segU) * TAU;
    for (let j = 0; j <= segV; j++) {
      const vt = (j / segV) * 2 - 1;
      const v = vt * halfW;
      const r = R + v * Math.cos(u / 2);
      pos.push(r * Math.cos(u), r * Math.sin(u), v * Math.sin(u / 2));
      col.push(1, 1, 1);
      uArr.push(u);
      vArr.push(vt);
    }
  }
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * (segV + 1) + j;
      const b = a + 1;
      const c = a + segV + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, uArr: new Float32Array(uArr), vArr: new Float32Array(vArr) };
}
const mobius = buildMobius();
const mobiusMat = new THREE.MeshBasicMaterial({
  vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
});
const mobiusMesh = new THREE.Mesh(mobius.geo, mobiusMat);
const ringGroup = new THREE.Group();
ringGroup.position.set(0.3, 1.52, -1.55);
ringGroup.add(mobiusMesh);
scene.add(ringGroup);
const ringAura = makeGlowSprite(0x3f8cff, 5.8, 0.1);
ringGroup.add(ringAura);

const cold = new THREE.Color(0x2aa8ff);
const warm = new THREE.Color(0xffc25a);
const tmpColor = new THREE.Color();

// ---------------- 角色 ----------------
const char = await loadHero();
scene.add(char.root);
const blob = makeShadowBlob(1.25, 0.34);
scene.add(blob);

// ---------------- 后期 ----------------
const { composer, bloom } = createComposer(renderer, scene, camera, {
  strength: 0.5, radius: 0.5, threshold: 0.55,
});

const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();

const CAM_KEYS = [
  { t: 0, pos: [1.55, 1.55, 4.5], look: [-1.25, 1.02, 0], fov: 44 },
  { t: 4, pos: [1.75, 1.2, 3.75], look: [-0.45, 0.98, 0], fov: 42 },
  { t: 5.0, pos: [0.72, 0.45, 2.55], look: [-0.24, 0.92, 0], fov: 41 },
  { t: 8.0, pos: [1.18, 0.42, 2.3], look: [0.42, 0.9, 0], fov: 40 },
  { t: 9.6, pos: [0.34, 1.0, 3.85], look: [0.3, 1.38, -0.3], fov: 40 },
  { t: 10, pos: [0.3, 1.04, 3.7], look: [0.3, 1.4, -0.3], fov: 39 },
];

function render(t) {
  // 角色行走轨迹：0-8s 缓慢前行，8s 后停步转身面向镜头
  const walkT = Math.min(t, 8);
  const charX = -1.55 + 0.235 * walkT;
  char.root.position.set(charX, 0, 0);
  const kTurn = easeInOutCubic(seg(t, 8.0, 8.9));
  char.root.rotation.y = lerp(Math.PI / 2, 0.12, kTurn);

  const kStop = smoothstep(seg(t, 7.75, 8.45));
  const pose = poseMix(CLIPS.walk(t), CLIPS.hero(t), kStop);
  applyHeroPose(char, pose, t);

  blob.position.set(charX, 0.008, 0);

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

  // 莫比乌斯环：自旋 + 结尾转正成圆形背光
  const alignK = easeInOutCubic(seg(t, 7.5, 9.1));
  ringGroup.rotation.y = 0.92 * (1 - alignK) + 0.05 * Math.sin(t * 0.6);
  ringGroup.rotation.x = 0.12 * Math.sin(t * 0.5);
  ringGroup.rotation.z = t * 0.22;
  ringGroup.position.y = 1.52 + 0.04 * Math.sin(t * 1.1);
  const warmK = smoothstep(seg(t, 4, 8));
  const colAttr = mobius.geo.attributes.color;
  const carr = colAttr.array;
  const { uArr, vArr } = mobius;
  const n = uArr.length;
  for (let i = 0; i < n; i++) {
    const u = uArr[i];
    const v = vArr[i];
    tmpColor.copy(cold).lerp(warm, warmK);
    const band = 0.5 + 0.5 * Math.sin(u * 7 - t * 3.1 + v * 1.8);
    const gain = 0.9 * band;
    carr[i * 3] = tmpColor.r * gain;
    carr[i * 3 + 1] = tmpColor.g * gain;
    carr[i * 3 + 2] = tmpColor.b * gain;
  }
  colAttr.needsUpdate = true;
  ringAura.material.color.copy(cold).lerp(warm, warmK);
  ringAura.material.opacity = 0.06 + 0.06 * alignK;
  haloLight.color.copy(cold).lerp(warm, warmK * 0.6);
  haloLight.intensity = 2.6 + 2.4 * alignK;

  // 水波涟漪：从角色脚下向外扩散
  for (let i = 0; i < ripples.length; i++) {
    const phase = (t * 0.42 + i / ripples.length + 0.15) % 1;
    const s = 0.35 + phase * 1.7;
    ripples[i].position.set(charX, 0.006, 0);
    ripples[i].scale.setScalar(s);
    ripples[i].material.opacity = (1 - phase) * 0.22 * (t < 8 ? 1 : 0.6);
  }

  // 结尾背光光晕轻微脉动
  bloom.strength = 0.5 + 0.14 * pulse(t, 9.4, 0.5) + 0.05 * alignK;

  composer.render();
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}

createShow({
  title: '06 · 镜面水波倒影 — 梦幻莫比乌斯环背景漫步',
  render,
  resize,
});
