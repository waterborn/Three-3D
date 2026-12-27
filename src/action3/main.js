// 03 · 极简摄影棚：手办级 360° 悬浮旋转展示
// 0-3s  全景正面，角色微微悬浮，呼吸起伏，三点式棚拍柔光
// 3-8s  镜头 360° 匀速环绕，完整展示正面 / 侧面 / 背部线条
// 8-10s 回到正面黄金构图位并缓缓推近至上半身定格
import * as THREE from 'three';
import { createRenderer, studioEnvironment, makeShadowBlob } from '../shared/fx.js';
import { CLIPS } from '../shared/character.js';
import { loadHero, applyHeroPose } from '../shared/hero.js';
import { seg, lerp, smoothstep, easeInOutCubic, TAU } from '../shared/timeline.js';
import { createShow } from '../shared/show.js';

const renderer = createRenderer({ exposure: 1.08, shadows: true });
const scene = new THREE.Scene();
const BG = 0xd8dde4;
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 9, 19);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 60);
studioEnvironment(renderer, scene, 0.55);

// ---------------- 棚拍三点柔光 ----------------
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a93a3, 0.55));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
keyLight.position.set(2.4, 4.4, 3.6);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -2.2;
keyLight.shadow.camera.right = 2.2;
keyLight.shadow.camera.top = 2.6;
keyLight.shadow.camera.bottom = -1.2;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 14;
keyLight.shadow.bias = -0.0008;
keyLight.shadow.radius = 5;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xbfd4ff, 0.6);
fillLight.position.set(-3.6, 2.4, 2.8);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 1.25);
rimLight.position.set(-1.6, 3.6, -3.4);
scene.add(rimLight);

const frontFill = new THREE.DirectionalLight(0xffffff, 0.35);
frontFill.position.set(0, 1.0, 4.5);
scene.add(frontFill);

// ---------------- 无边摄影棚地面 ----------------
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(30, 64),
  new THREE.MeshStandardMaterial({ color: 0xcdd3dc, roughness: 0.88, metalness: 0.02 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ---------------- 角色 ----------------
const char = await loadHero({ shadows: true });
scene.add(char.root);

// 伪接触阴影（随悬浮高度变化）
const blob = makeShadowBlob(1.5, 0.32);
scene.add(blob);

// ---------------- 相机 ----------------
const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();

function render(t) {
  const pose = CLIPS.floatIdle(t);
  applyHeroPose(char, pose, t);

  // 悬浮阴影：越高越淡越大
  const hover = pose.bodyY;
  const hK = (hover - 0.19) / 0.06; // 约 0..1
  blob.position.set(0.02 * Math.sin(t * 0.5), 0.006, 0);
  blob.scale.setScalar(lerp(0.95, 1.18, hK));
  blob.material.opacity = lerp(0.5, 0.32, hK);

  // 相机：正面全景 → 360° 匀速环绕 → 正面推近上半身
  let fov;
  if (t < 3) {
    const k = smoothstep(seg(t, 0, 3));
    camPos.set(0, lerp(1.12, 1.04, k), lerp(4.95, 4.45, k));
    lookAt.set(0, 1.06, 0);
    fov = lerp(39, 38, k);
  } else if (t < 8) {
    const k = seg(t, 3, 8); // 线性 = 匀速环绕
    const theta = TAU * k;
    const r = 4.45 - 0.22 * Math.sin(Math.PI * k);
    const h = 1.04 + 0.1 * Math.sin(Math.PI * k);
    camPos.set(Math.sin(theta) * r, h, Math.cos(theta) * r);
    lookAt.set(0, 1.06, 0);
    fov = 38;
  } else {
    const k = easeInOutCubic(seg(t, 8, 9.9));
    camPos.set(0, lerp(1.04, 1.32, k), lerp(4.45, 2.15, k));
    lookAt.set(0, lerp(1.06, 1.36, k), 0);
    fov = lerp(38, 33, k);
  }
  camera.position.copy(camPos);
  camera.lookAt(lookAt);
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 环绕时轮廓光轻微跟随，保持高光层次
  const ang = Math.atan2(camPos.x, camPos.z);
  rimLight.position.set(Math.sin(ang + Math.PI * 0.82) * 3.6, 3.4, Math.cos(ang + Math.PI * 0.82) * 3.6);
  keyLight.intensity = 2.0 + 0.12 * Math.sin(t * 1.8);

  renderer.render(scene, camera);
}

function resize(w, h) {
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

createShow({
  title: '03 · 极简摄影棚 — 手办级 360° 悬浮旋转展示',
  render,
  resize,
  lightUi: true,
});
