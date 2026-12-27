// ---------------------------------------------------------------------------
// 程序化 3D 角色：蓝衣紧身衣 + 黄色腰带 + 长手套 + 高跟靴（单图角色 @123 的 Three.js 还原）
// 坐标系：+Y 向上，角色面向 +Z，角色左侧为 +X；身高约 1.72m
// 结构：root > body > hips > (legL/legR, spine > chest > head / armL / armR)
// ---------------------------------------------------------------------------
import * as THREE from 'three';

const HIP_Y = 0.98;
const TAU = Math.PI * 2;
const PARTS = ['suit', 'boot', 'glove', 'accent', 'sash', 'skin', 'hair', 'eye', 'lip'];

// ---------- 四套材质：实体 / 银白金属雕像 / 线框全息 / 全息数据闪光 ----------
function createMaterialSets() {
  const suit = new THREE.MeshPhysicalMaterial({
    color: 0x2b62d9, roughness: 0.4, metalness: 0.1,
    clearcoat: 0.45, clearcoatRoughness: 0.35,
  });
  const boot = new THREE.MeshPhysicalMaterial({
    color: 0x1f4ebe, roughness: 0.25, metalness: 0.25,
    clearcoat: 0.75, clearcoatRoughness: 0.18,
  });
  const accent = new THREE.MeshStandardMaterial({ color: 0x15234e, roughness: 0.4, metalness: 0.5 });
  const sash = new THREE.MeshStandardMaterial({
    color: 0xf2cd3a, roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide,
  });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf3c6ab, roughness: 0.62 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.5 });
  const eye = new THREE.MeshStandardMaterial({ color: 0x241813, roughness: 0.25 });
  const lip = new THREE.MeshStandardMaterial({ color: 0xc76a6a, roughness: 0.45 });
  const solid = { suit, boot, glove: boot, accent, sash, skin, hair, eye, lip };

  const metal = new THREE.MeshStandardMaterial({
    color: 0xb6c0cc, metalness: 0.95, roughness: 0.32, envMapIntensity: 1.15,
  });
  const metalDark = new THREE.MeshStandardMaterial({
    color: 0x8c97a6, metalness: 0.95, roughness: 0.38, envMapIntensity: 1.05,
  });
  const metalSet = {};
  for (const k of PARTS) metalSet[k] = (k === 'boot' || k === 'glove' || k === 'accent' || k === 'hair' || k === 'eye' || k === 'lip') ? metalDark : metal;

  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x2fc2ff, wireframe: true, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const holoSet = {};
  for (const k of PARTS) holoSet[k] = holoMat;

  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x5fe0ff, wireframe: true, transparent: true, opacity: 0.62,
    blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const ghostSet = {};
  for (const k of PARTS) ghostSet[k] = ghostMat;

  return { solid, metal: metalSet, holo: holoSet, ghost: ghostSet };
}

// ---------------------------------------------------------------------------
export function createCharacter({ mode = 'solid', shadows = true } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sets = createMaterialSets();
  const slots = [];
  let currentMode = mode;

  function add(parent, geo, part, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, sets[currentMode][part]);
    m.position.set(x, y, z);
    m.castShadow = shadows;
    m.userData.part = part;
    parent.add(m);
    slots.push({ mesh: m, part });
    return m;
  }

  // ---------------- 骨盆 ----------------
  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  body.add(hips);
  const pelvis = add(hips, new THREE.SphereGeometry(0.125, 20, 14), 'suit', 0, 0.015, 0);
  pelvis.scale.set(1.0, 0.85, 0.8);

  // ---------------- 腿 & 高跟靴 ----------------
  function createLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(0.088 * side, -0.045, 0);
    hips.add(leg);

    const thigh = add(leg, new THREE.CapsuleGeometry(0.072, 0.3, 6, 14), 'suit', 0, -0.205, 0);
    thigh.scale.set(1.0, 1.0, 0.94);
    const hipPad = add(leg, new THREE.SphereGeometry(0.048, 12, 10), 'accent', 0.045 * side, -0.005, 0.035);
    hipPad.scale.set(0.9, 0.5, 0.62);
    hipPad.rotation.set(-0.35, 0.2 * side, -0.5 * side);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    leg.add(knee);
    add(knee, new THREE.SphereGeometry(0.054, 14, 10), 'suit');
    const kneePad = add(knee, new THREE.SphereGeometry(0.056, 12, 10), 'accent', 0, 0.005, 0.026);
    kneePad.scale.set(0.95, 1.2, 0.62);
    const shin = add(knee, new THREE.CapsuleGeometry(0.052, 0.27, 6, 14), 'suit', 0, -0.2, 0);
    shin.scale.set(1, 1, 0.96);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.4, 0);
    knee.add(ankle);
    add(ankle, new THREE.SphereGeometry(0.05, 12, 10), 'boot');
    const shaft = add(ankle, new THREE.CylinderGeometry(0.068, 0.054, 0.3, 16), 'boot', 0, 0.055, 0);
    shaft.scale.set(1, 1, 0.95);
    const cuff = add(ankle, new THREE.TorusGeometry(0.062, 0.011, 8, 18), 'boot', 0, 0.205, 0);
    cuff.rotation.x = Math.PI / 2;
    const foot = add(ankle, new THREE.CapsuleGeometry(0.04, 0.12, 5, 12), 'boot', 0, -0.062, 0.06);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.05, 1.0, 0.85);
    add(ankle, new THREE.CylinderGeometry(0.02, 0.013, 0.09, 10), 'accent', 0, -0.072, -0.032);
    return { leg, knee, ankle };
  }
  const legL = createLeg(1);
  const legR = createLeg(-1);

  // ---------------- 躯干 ----------------
  const spine = new THREE.Group();
  spine.position.set(0, 0.075, 0);
  hips.add(spine);

  const profile = [
    [0.106, 0.0], [0.096, 0.05], [0.101, 0.11], [0.118, 0.175],
    [0.133, 0.24], [0.139, 0.295], [0.132, 0.345], [0.112, 0.385], [0.07, 0.405],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = add(spine, new THREE.LatheGeometry(profile, 28), 'suit');
  torso.scale.set(1, 1, 0.78);

  // 胸部（随呼吸缩放的 chest 组）
  const chest = new THREE.Group();
  chest.position.set(0, 0.24, 0);
  spine.add(chest);
  for (const s of [1, -1]) {
    const bust = add(chest, new THREE.SphereGeometry(0.075, 18, 14), 'suit', 0.063 * s, 0.043, 0.07);
    bust.scale.set(0.98, 0.92, 0.86);
    const strap = add(chest, new THREE.CapsuleGeometry(0.012, 0.09, 4, 8), 'suit', 0.068 * s, 0.112, 0.052);
    strap.rotation.set(-0.5, 0, -0.16 * s);
    const strapTop = add(spine, new THREE.CapsuleGeometry(0.014, 0.1, 4, 8), 'suit', 0.093 * s, 0.407, 0);
    strapTop.rotation.x = Math.PI / 2;
  }
  add(chest, new THREE.CylinderGeometry(0.034, 0.042, 0.1, 14), 'skin', 0, 0.132, 0);

  // ---------------- 头部 ----------------
  const head = new THREE.Group();
  head.position.set(0, 0.205, 0.008);
  chest.add(head);
  const skull = add(head, new THREE.SphereGeometry(0.096, 22, 18), 'skin', 0, 0.085, 0.012);
  skull.scale.set(0.94, 1.12, 0.98);
  const jaw = add(head, new THREE.SphereGeometry(0.06, 16, 12), 'skin', 0, 0.028, 0.03);
  jaw.scale.set(1.0, 0.85, 0.9);
  for (const s of [1, -1]) {
    const eyeM = add(head, new THREE.SphereGeometry(0.0145, 12, 10), 'eye', 0.036 * s, 0.093, 0.096);
    eyeM.scale.set(1.25, 0.78, 0.42);
    const brow = add(head, new THREE.BoxGeometry(0.033, 0.0045, 0.008), 'hair', 0.037 * s, 0.126, 0.097);
    brow.rotation.set(0, -0.15 * s, -0.1 * s);
  }
  const nose = add(head, new THREE.SphereGeometry(0.009, 8, 8), 'skin', 0, 0.072, 0.104);
  nose.scale.set(0.85, 1.1, 1.0);
  const lips = add(head, new THREE.SphereGeometry(0.014, 12, 8), 'lip', 0, 0.041, 0.098);
  lips.scale.set(1.5, 0.5, 0.5);

  // 头发
  const hairCap = add(head, new THREE.SphereGeometry(0.107, 22, 16), 'hair', 0, 0.1, -0.018);
  hairCap.scale.set(0.98, 1.05, 1.02);
  for (const [bx, by, bz, rz, sx] of [
    [0.0, 0.156, 0.078, 0, 1.35],
    [0.052, 0.151, 0.07, 0.3, 1.15],
    [-0.052, 0.151, 0.07, -0.3, 1.15],
  ]) {
    const bang = add(head, new THREE.SphereGeometry(0.03, 12, 10), 'hair', bx, by, bz);
    bang.scale.set(sx, 0.55, 0.5);
    bang.rotation.z = rz;
  }
  for (const s of [1, -1]) {
    const lock = add(head, new THREE.CapsuleGeometry(0.016, 0.17, 4, 8), 'hair', 0.09 * s, -0.015, 0.032);
    lock.rotation.set(-0.05, 0, 0.07 * s);
  }
  const backHair = add(head, new THREE.CapsuleGeometry(0.088, 0.24, 6, 14), 'hair', 0, -0.04, -0.068);
  backHair.scale.set(1.05, 1.0, 0.5);
  const pony = new THREE.Group();
  pony.position.set(0, 0.16, -0.06);
  head.add(pony);
  const ponyA = add(pony, new THREE.CapsuleGeometry(0.032, 0.13, 5, 10), 'hair', 0, -0.075, -0.05);
  ponyA.rotation.x = -0.55;
  const ponyB = add(pony, new THREE.CapsuleGeometry(0.022, 0.12, 5, 10), 'hair', 0, -0.225, -0.095);
  ponyB.rotation.x = -0.18;
  const hairBand = add(pony, new THREE.TorusGeometry(0.03, 0.01, 6, 14), 'accent', 0, 0.0, -0.005);
  hairBand.rotation.x = Math.PI / 2 - 0.4;

  // ---------------- 黄色腰带 & 飘带 ----------------
  const sashWrap = new THREE.Group();
  sashWrap.position.set(0, 0.085, 0.004);
  sashWrap.rotation.z = 0.17;
  hips.add(sashWrap);
  const band1 = add(sashWrap, new THREE.TorusGeometry(0.118, 0.027, 10, 30), 'sash');
  band1.rotation.x = Math.PI / 2 + 0.06;
  band1.scale.set(1.03, 0.82, 1.05);
  const band2 = add(sashWrap, new THREE.TorusGeometry(0.121, 0.021, 10, 30), 'sash', 0.004, -0.012, 0);
  band2.rotation.set(Math.PI / 2 - 0.05, 0.06, 0);
  band2.scale.set(1.03, 0.82, 1.0);
  const knot = add(sashWrap, new THREE.SphereGeometry(0.036, 12, 10), 'sash', -0.128, 0.005, 0.055);
  knot.scale.set(1.0, 0.85, 0.75);
  knot.rotation.z = 0.5;

  const cloth = new THREE.Group();
  cloth.position.set(-0.132, -0.005, 0.058);
  sashWrap.add(cloth);
  const cloths = [];
  const clothDefs = [
    { w: 0.115, h: 0.36, rotX: 0.1, rotY: 0.45, rotZ: -0.24, x: 0, z: 0, phase: 0.0 },
    { w: 0.095, h: 0.27, rotX: 0.22, rotY: 0.65, rotZ: -0.38, x: -0.012, z: 0.012, phase: 1.7 },
  ];
  for (const d of clothDefs) {
    const g = new THREE.PlaneGeometry(d.w, d.h, 4, 8);
    g.translate(0, -d.h / 2, 0);
    const m = add(cloth, g, 'sash', d.x, 0, d.z);
    m.rotation.set(d.rotX, d.rotY, d.rotZ);
    cloths.push({ mesh: m, base: g.attributes.position.array.slice(), phase: d.phase, amp: 0.026, len: d.h });
  }

  // ---------------- 手臂（裸肩 + 长手套） ----------------
  function createArm(side) {
    const arm = new THREE.Group();
    arm.position.set(0.172 * side, 0.348, 0);
    spine.add(arm);
    const shoulder = add(arm, new THREE.SphereGeometry(0.052, 14, 12), 'skin');
    shoulder.scale.set(1.05, 0.95, 0.95);
    const upper = add(arm, new THREE.CapsuleGeometry(0.043, 0.19, 5, 12), 'skin', 0, -0.135, 0);
    upper.scale.set(1, 1, 0.95);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.268, 0);
    arm.add(elbow);
    add(elbow, new THREE.CylinderGeometry(0.05, 0.047, 0.07, 14), 'glove', 0, 0.052, 0);
    add(elbow, new THREE.SphereGeometry(0.044, 12, 10), 'glove');
    add(elbow, new THREE.CapsuleGeometry(0.04, 0.19, 5, 12), 'glove', 0, -0.115, 0);
    const wrist = new THREE.Group();
    wrist.position.set(0, -0.232, 0);
    elbow.add(wrist);
    const hand = add(wrist, new THREE.SphereGeometry(0.04, 12, 10), 'glove', 0, -0.05, 0);
    hand.scale.set(0.5, 1.3, 0.75);
    const fingers = add(wrist, new THREE.CapsuleGeometry(0.026, 0.05, 4, 8), 'glove', 0, -0.115, 0);
    fingers.scale.set(0.85, 1, 0.5);
    return { arm, elbow, wrist };
  }
  const armL = createArm(1);
  const armR = createArm(-1);

  const rig = {
    root, body, hips, spine, chest, head, pony,
    armL: armL.arm, elbowL: armL.elbow, wristL: armL.wrist,
    armR: armR.arm, elbowR: armR.elbow, wristR: armR.wrist,
    legL: legL.leg, kneeL: legL.knee, ankleL: legL.ankle,
    legR: legR.leg, kneeR: legR.knee, ankleR: legR.ankle,
    cloths,
  };

  return {
    root, rig, sets, slots,
    get mode() { return currentMode; },
    setMode(next) {
      currentMode = next;
      for (const { mesh, part } of slots) mesh.material = sets[next][part];
    },
    // 世界空间裁剪平面（水平扫描分界等），传 null 取消
    _clipLen: 0,
    setClip(clip) {
      const planes = clip ? (Array.isArray(clip) ? clip : [clip]) : null;
      const len = planes ? planes.length : 0;
      const changed = len !== this._clipLen;
      this._clipLen = len;
      for (const set of Object.values(sets)) {
        for (const mat of new Set(Object.values(set))) {
          mat.clippingPlanes = planes;
          if (changed) mat.needsUpdate = true;
        }
      }
    },
  };
}

// ---------------------------------------------------------------------------
// 姿态数据：所有关节角（弧度），详见 applyPose
// ---------------------------------------------------------------------------
export function makePose() {
  return {
    bodyX: 0, bodyY: 0, bodyZ: 0,
    bodyRotX: 0, bodyRotY: 0, bodyRotZ: 0,
    hipsRotX: 0, hipsRotY: 0, hipsRotZ: 0,
    spineRotX: 0, spineRotY: 0, spineRotZ: 0,
    headRotX: 0, headRotY: 0, headRotZ: 0,
    breath: 0.5,
    armL: { x: 0, y: 0, z: 0.16, elbow: 0.12, wrist: 0 },
    armR: { x: 0, y: 0, z: -0.16, elbow: 0.12, wrist: 0 },
    legL: { x: 0, y: 0, z: 0.02, knee: 0, ankle: 0 },
    legR: { x: 0, y: 0, z: -0.02, knee: 0, ankle: 0 },
    cloth: 0, clothSide: 0, hair: 0,
  };
}

export function poseMix(a, b, k) {
  k = Math.min(1, Math.max(0, k));
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = {};
  for (const key of Object.keys(a)) {
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'number') {
      out[key] = va + (vb - va) * k;
    } else {
      const o = {};
      for (const kk of Object.keys(va)) o[kk] = va[kk] + (vb[kk] - va[kk]) * k;
      out[key] = o;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 把姿态写进骨骼
// ---------------------------------------------------------------------------
export function applyPose(char, p, t = 0) {
  const r = char.rig;
  r.body.position.set(p.bodyX, p.bodyY, p.bodyZ);
  r.body.rotation.set(p.bodyRotX, p.bodyRotY, p.bodyRotZ);
  r.hips.rotation.set(p.hipsRotX, p.hipsRotY, p.hipsRotZ);
  r.spine.rotation.set(p.spineRotX, p.spineRotY, p.spineRotZ);
  r.head.rotation.set(p.headRotX, p.headRotY, p.headRotZ);
  r.chest.scale.set(1 + p.breath * 0.016, 1 + p.breath * 0.01, 1 + p.breath * 0.02);

  r.armL.rotation.set(p.armL.x, p.armL.y, p.armL.z);
  r.elbowL.rotation.x = -p.armL.elbow;
  r.wristL.rotation.x = p.armL.wrist;
  r.armR.rotation.set(p.armR.x, p.armR.y, p.armR.z);
  r.elbowR.rotation.x = -p.armR.elbow;
  r.wristR.rotation.x = p.armR.wrist;

  r.legL.rotation.set(p.legL.x, p.legL.y, p.legL.z);
  r.kneeL.rotation.x = p.legL.knee;
  r.ankleL.rotation.x = p.legL.ankle;
  r.legR.rotation.set(p.legR.x, p.legR.y, p.legR.z);
  r.kneeR.rotation.x = p.legR.knee;
  r.ankleR.rotation.x = p.legR.ankle;

  // 马尾轻摆
  r.pony.rotation.x = 0.05 + 0.1 * Math.sin(t * 2.1 + 0.6) + p.hair;
  r.pony.rotation.z = 0.08 * Math.sin(t * 1.7) + p.hair * 0.5;

  // 腰带飘带顶点波动
  for (const c of r.cloths) {
    const pos = c.mesh.geometry.attributes.position;
    const arr = pos.array;
    const base = c.base;
    for (let i = 0; i < arr.length; i += 3) {
      const y = base[i + 1];
      const k = -y / c.len;
      arr[i] = base[i] + Math.sin(y * 8 + t * 2.6 + c.phase) * c.amp * k * 0.55 + p.cloth * k * 0.22;
      arr[i + 2] = base[i + 2] + Math.sin(y * 10 + t * 3.1 + c.phase) * c.amp * k + p.clothSide * k * 0.18;
    }
    pos.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// 动作片段库（全部由三角函数直接生成，可在任意时间点精确采样）
// ---------------------------------------------------------------------------
const CLIPS = {
  // 呼吸待机（A-Pose 微动）
  idle(t) {
    const p = makePose();
    const b = Math.sin(t * 1.8);
    p.breath = 0.55 + 0.45 * b;
    p.bodyY = 0.004 * b;
    p.bodyX = 0.012 * Math.sin(t * 0.7);
    p.hipsRotZ = 0.025 * Math.sin(t * 0.7);
    p.spineRotZ = -0.02 * Math.sin(t * 0.7);
    p.spineRotX = -0.015;
    p.headRotY = 0.05 * Math.sin(t * 0.55);
    p.headRotX = -0.02 + 0.02 * b;
    p.armL = { x: 0.04, y: -0.12, z: 0.3, elbow: 0.22, wrist: 0 };
    p.armR = { x: 0.04, y: 0.12, z: -0.3, elbow: 0.22, wrist: 0 };
    p.legL = { x: 0, y: 0.06, z: 0.04, knee: 0.02, ankle: 0 };
    p.legR = { x: 0, y: -0.06, z: -0.04, knee: 0.02, ankle: 0 };
    return p;
  },

  // 高跟猫步（T 台走秀）
  catwalk(t) {
    const p = makePose();
    const ph = t * TAU * 1.0;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    p.breath = 0.55 + 0.25 * Math.sin(ph * 2);
    p.bodyX = 0.045 * s;
    p.bodyY = 0.012 * Math.cos(ph * 2) - 0.012;
    p.hipsRotY = -0.2 * s;
    p.hipsRotZ = 0.1 * s;
    p.spineRotY = 0.17 * s;
    p.spineRotZ = -0.07 * s;
    p.spineRotX = -0.04;
    p.headRotY = 0.06 * s;
    p.headRotX = -0.04;
    p.headRotZ = 0.03 * s;
    const swing = 0.52;
    p.legL = {
      x: -swing * s, y: 0.1, z: -0.045,
      knee: 0.72 * Math.max(0, Math.sin(ph + 0.65)) + 0.06,
      ankle: -0.3 * Math.max(0, -s),
    };
    p.legR = {
      x: swing * s, y: -0.1, z: 0.045,
      knee: 0.72 * Math.max(0, Math.sin(ph + Math.PI + 0.65)) + 0.06,
      ankle: -0.3 * Math.max(0, s),
    };
    p.armL = { x: 0.4 * s - 0.05, y: -0.1, z: 0.24, elbow: 0.3 + 0.18 * Math.max(0, -s), wrist: 0 };
    p.armR = { x: -0.4 * s - 0.05, y: 0.1, z: -0.24, elbow: 0.3 + 0.18 * Math.max(0, s), wrist: 0 };
    return p;
  },

  // 优雅漫步
  walk(t) {
    const p = makePose();
    const ph = t * TAU * 0.85;
    const s = Math.sin(ph);
    p.breath = 0.55 + 0.3 * Math.sin(t * 1.8);
    p.bodyX = 0.02 * s;
    p.bodyY = 0.008 * Math.cos(ph * 2) - 0.008;
    p.hipsRotY = -0.1 * s;
    p.hipsRotZ = 0.05 * s;
    p.spineRotY = 0.08 * s;
    p.spineRotZ = -0.035 * s;
    p.spineRotX = -0.03;
    p.headRotY = 0.04 * s;
    p.headRotX = -0.02;
    const swing = 0.36;
    p.legL = {
      x: -swing * s, y: 0.06, z: 0.0,
      knee: 0.5 * Math.max(0, Math.sin(ph + 0.6)) + 0.05,
      ankle: -0.26 * Math.max(0, -s),
    };
    p.legR = {
      x: swing * s, y: -0.06, z: 0.0,
      knee: 0.5 * Math.max(0, Math.sin(ph + Math.PI + 0.6)) + 0.05,
      ankle: -0.26 * Math.max(0, s),
    };
    p.armL = { x: 0.26 * s, y: -0.08, z: 0.2, elbow: 0.28 + 0.12 * Math.max(0, -s), wrist: 0 };
    p.armR = { x: -0.26 * s, y: 0.08, z: -0.2, elbow: 0.28 + 0.12 * Math.max(0, s), wrist: 0 };
    return p;
  },

  // T 台定点：双手叉腰、S 型曲线（猫步 Idle）
  handsOnHips(t) {
    const p = makePose();
    const s = Math.sin(t * 1.1);
    p.breath = 0.6 + 0.4 * Math.sin(t * 2.0);
    p.bodyX = 0.03 + 0.012 * s;
    p.bodyY = -0.008 + 0.004 * Math.sin(t * 2.0);
    p.hipsRotZ = -0.085 - 0.02 * s;
    p.hipsRotY = 0.1 + 0.05 * Math.sin(t * 0.9);
    p.spineRotZ = 0.12 + 0.02 * s;
    p.spineRotY = -0.08;
    p.spineRotX = -0.05;
    p.headRotZ = -0.045;
    p.headRotY = 0.1 * Math.sin(t * 0.8);
    p.headRotX = -0.03;
    // 双手叉腰：肘部外张，手掌落在腰侧的黄色腰带上
    p.armL = { x: 1.342, y: -0.699, z: 1.366 + 0.02 * s, elbow: 1.672, wrist: 0 };
    p.armR = { x: 1.342, y: 0.699, z: -1.366 - 0.02 * s, elbow: 1.672, wrist: 0 };
    p.legL = { x: 0.02, y: 0, z: 0.05, knee: 0.04, ankle: -0.06 };
    p.legR = { x: 0.07, y: 0, z: 0.06, knee: 0.15, ankle: -0.22 };
    return p;
  },

  // 单手叉腰定点 Pose（转身 / 结尾定格）
  hero(t) {
    const p = makePose();
    const b = Math.sin(t * 1.9);
    p.breath = 0.6 + 0.35 * b;
    p.bodyX = 0.025;
    p.bodyY = -0.008 + 0.003 * b;
    p.hipsRotY = 0.16 + 0.03 * Math.sin(t * 0.8);
    p.hipsRotZ = -0.07;
    p.spineRotY = -0.12;
    p.spineRotZ = 0.1;
    p.spineRotX = -0.055;
    p.headRotY = -0.06 + 0.05 * Math.sin(t * 0.7);
    p.headRotZ = 0.035;
    p.headRotX = -0.035;
    p.armL = { x: 1.342, y: -0.699, z: 1.366, elbow: 1.672, wrist: 0 };
    p.armR = { x: 0.06, y: 0.15, z: -0.46, elbow: 0.22, wrist: 0 };
    p.legL = { x: 0.02, y: 0, z: 0.05, knee: 0.04, ankle: -0.06 };
    p.legR = { x: 0.07, y: 0, z: 0.07, knee: 0.14, ankle: -0.21 };
    return p;
  },

  // 张开双臂的定格（结尾大远景）
  armsOpen(t) {
    const p = makePose();
    const b = Math.sin(t * 2.0);
    p.breath = 0.65 + 0.35 * b;
    p.bodyY = 0.004 * b;
    p.spineRotX = -0.07;
    p.headRotX = -0.06;
    p.headRotZ = 0.02;
    p.armL = { x: 0.02, y: -0.15, z: 1.2, elbow: 0.12 + 0.06 * b, wrist: 0.1 };
    p.armR = { x: 0.02, y: 0.15, z: -1.2, elbow: 0.12 + 0.06 * b, wrist: -0.1 };
    p.legL = { x: 0, y: 0.1, z: 0.12, knee: 0.02, ankle: 0 };
    p.legR = { x: 0, y: -0.1, z: -0.12, knee: 0.02, ankle: 0 };
    return p;
  },

  // 摄影棚悬浮呼吸（手办展示）
  floatIdle(t) {
    const p = makePose();
    const b = Math.sin(t * 1.6);
    p.breath = 0.55 + 0.45 * Math.sin(t * 1.9);
    p.bodyY = 0.22 + 0.03 * b;
    p.bodyRotY = 0.05 * Math.sin(t * 0.5);
    p.bodyRotX = 0.02 * Math.sin(t * 0.6 + 0.5);
    p.hipsRotZ = 0.02 * Math.sin(t * 0.7);
    p.spineRotX = -0.02;
    p.headRotY = 0.05 * Math.sin(t * 0.6);
    p.headRotX = -0.03;
    p.armL = { x: 0.05, y: -0.15, z: 0.42 + 0.03 * b, elbow: 0.35, wrist: 0 };
    p.armR = { x: 0.05, y: 0.15, z: -0.42 - 0.03 * b, elbow: 0.35, wrist: 0 };
    p.legL = { x: -0.1 + 0.03 * b, y: 0.08, z: 0.06, knee: 0.28 + 0.04 * Math.sin(t * 1.6 + 1), ankle: 0.45 };
    p.legR = { x: 0.06 - 0.03 * b, y: -0.08, z: -0.06, knee: 0.42 + 0.04 * Math.sin(t * 1.6 + 2), ankle: 0.5 };
    return p;
  },

  // 桑巴 / 拉丁热舞（第 2 幕）
  samba(t) {
    const p = makePose();
    const beat = t * TAU * 1.7;
    const s = Math.sin(beat);
    const c = Math.cos(beat);
    const s2 = Math.sin(beat * 2);
    p.breath = 0.5 + 0.3 * s2;
    p.bodyX = 0.075 * s;
    p.bodyY = -0.035 + 0.03 * Math.cos(beat * 2);
    p.bodyRotY = 0.28 * Math.sin(beat * 0.5);
    p.hipsRotY = -0.38 * s;
    p.hipsRotZ = 0.16 * c;
    p.spineRotY = 0.3 * s;
    p.spineRotZ = -0.14 * c;
    p.spineRotX = -0.03 + 0.05 * s2;
    p.headRotY = -0.1 * s;
    p.headRotZ = 0.06 * c;
    p.armL = {
      x: -0.35 + 0.25 * s, y: -0.16,
      z: 0.5 + 0.36 * (0.5 + 0.5 * Math.sin(beat + 0.6)),
      elbow: 1.05 + 0.45 * Math.sin(beat + 1.2), wrist: 0.2 * s,
    };
    p.armR = {
      x: -0.35 - 0.25 * s, y: 0.16,
      z: -(0.5 + 0.36 * (0.5 + 0.5 * Math.sin(beat + Math.PI + 0.6))),
      elbow: 1.05 + 0.45 * Math.sin(beat + Math.PI + 1.2), wrist: -0.2 * s,
    };
    p.legL = { x: -0.1 + 0.12 * s, y: 0.15, z: 0.11, knee: 0.22 + 0.2 * Math.max(0, s), ankle: -0.1 };
    p.legR = { x: -0.1 - 0.12 * s, y: -0.15, z: -0.11, knee: 0.22 + 0.2 * Math.max(0, -s), ankle: -0.1 };
    p.cloth = 0.5 * s;
    p.clothSide = 0.4 * c;
    return p;
  },

  // 伦巴 / 波浪律动（第 4 幕）
  waveDance(t) {
    const p = makePose();
    const beat = t * TAU * 1.25;
    const s = Math.sin(beat);
    const c = Math.cos(beat);
    p.breath = 0.55 + 0.25 * Math.sin(beat * 2);
    p.bodyX = 0.055 * Math.sin(beat * 0.5);
    p.bodyY = -0.03 + 0.02 * Math.cos(beat * 2);
    p.bodyRotY = 0.22 * Math.sin(beat * 0.5);
    p.hipsRotY = -0.3 * s;
    p.hipsRotZ = 0.14 * Math.sin(beat * 0.5 + 0.6);
    p.spineRotY = 0.24 * s;
    p.spineRotZ = -0.12 * c;
    p.spineRotX = 0.04 * Math.sin(beat * 2);
    p.headRotY = -0.08 * s;
    p.headRotZ = 0.05 * c;
    p.armL = {
      x: -0.38 + 0.32 * Math.sin(beat - 0.8), y: -0.12,
      z: 0.62 + 0.28 * Math.sin(beat),
      elbow: 1.05 + 0.5 * Math.sin(beat - 1.4), wrist: 0.35 * Math.sin(beat - 2),
    };
    p.armR = {
      x: -0.38 + 0.32 * Math.sin(beat + Math.PI - 0.8), y: 0.12,
      z: -(0.62 + 0.28 * Math.sin(beat + Math.PI)),
      elbow: 1.05 + 0.5 * Math.sin(beat + Math.PI - 1.4), wrist: 0.35 * Math.sin(beat + Math.PI - 2),
    };
    p.legL = { x: -0.08 + 0.08 * s, y: 0.12, z: 0.1, knee: 0.24 + 0.16 * Math.max(0, s), ankle: -0.1 };
    p.legR = { x: -0.08 - 0.08 * s, y: -0.12, z: -0.1, knee: 0.24 + 0.16 * Math.max(0, -s), ankle: -0.1 };
    p.cloth = 0.4 * s;
    return p;
  },

  // 爵士舞（第 7 幕）
  jazz(t) {
    const p = makePose();
    const beat = t * TAU * 1.5;
    const s = Math.sin(beat);
    const c = Math.cos(beat);
    p.breath = 0.5 + 0.25 * Math.sin(beat * 2);
    p.bodyX = 0.075 * Math.sin(beat * 0.5);
    p.bodyY = -0.03 + 0.028 * Math.cos(beat * 2);
    p.bodyRotY = 0.35 * Math.sin(beat * 0.5);
    p.hipsRotY = -0.32 * s;
    p.hipsRotZ = 0.14 * c;
    p.spineRotY = 0.28 * s;
    p.spineRotX = 0.02 + 0.05 * Math.sin(beat * 2);
    p.spineRotZ = -0.1 * c;
    p.headRotY = -0.1 * s;
    p.headRotZ = 0.06 * c;
    p.armL = {
      x: -0.5 + 0.45 * s, y: -0.2,
      z: 0.72 + 0.34 * Math.sin(beat + 0.4),
      elbow: 0.95 + 0.55 * Math.sin(beat + 1.1), wrist: 0.3 * c,
    };
    p.armR = {
      x: -0.5 - 0.45 * s, y: 0.2,
      z: -(0.72 + 0.34 * Math.sin(beat + 0.4 + Math.PI / 2)),
      elbow: 0.95 + 0.55 * Math.sin(beat + 1.1 + Math.PI / 2), wrist: -0.3 * c,
    };
    p.legL = {
      x: -0.08 - 0.12 * Math.max(0, s), y: 0.12, z: 0.1,
      knee: 0.22 + 0.25 * Math.max(0, s), ankle: -0.1 - 0.12 * Math.max(0, s),
    };
    p.legR = {
      x: -0.08 - 0.12 * Math.max(0, -s), y: -0.12, z: -0.1,
      knee: 0.22 + 0.25 * Math.max(0, -s), ankle: -0.1 - 0.12 * Math.max(0, -s),
    };
    p.cloth = 0.5 * s;
    return p;
  },

  // 机械舞 / Tutting 律动（第 8 幕）
  tutting(t) {
    const p = makePose();
    const beat = t * TAU * 1.6;
    const s = Math.sin(beat);
    const h = Math.sin(beat * 0.5);
    p.breath = 0.5 + 0.25 * Math.sin(beat);
    p.bodyX = 0.085 * h;
    p.bodyY = -0.04 + 0.035 * Math.abs(s);
    p.bodyRotY = 0.2 * h;
    p.hipsRotY = -0.3 * s;
    p.hipsRotZ = 0.16 * h;
    p.spineRotY = 0.26 * s;
    p.spineRotZ = -0.12 * h;
    p.spineRotX = 0.06 + 0.04 * s;
    p.headRotY = 0.18 * Math.sin(beat * 0.5 + 0.5);
    p.headRotZ = 0.06 * h;
    p.armL = {
      x: -0.85 + 0.45 * s, y: -0.4,
      z: 0.55 + 0.35 * Math.sin(beat + Math.PI / 2),
      elbow: 1.35 + 0.55 * Math.sin(beat * 2), wrist: 0.4 * s,
    };
    p.armR = {
      x: -0.85 - 0.45 * s, y: 0.4,
      z: -(0.55 + 0.35 * Math.sin(beat + 1.5 * Math.PI)),
      elbow: 1.35 + 0.55 * Math.sin(beat * 2 + Math.PI), wrist: -0.4 * s,
    };
    p.legL = { x: -0.06 - 0.08 * Math.max(0, s), y: 0.25, z: 0.16, knee: 0.28 + 0.14 * Math.abs(s), ankle: -0.2 };
    p.legR = { x: -0.06 - 0.08 * Math.max(0, -s), y: -0.25, z: -0.16, knee: 0.28 + 0.14 * Math.abs(s), ankle: -0.2 };
    p.cloth = 0.35 * h;
    return p;
  },

  // 格斗待机（第 5 幕）
  fightingIdle(t) {
    const p = makePose();
    const beat = t * TAU * 1.55;
    const b = Math.sin(beat);
    const h = Math.sin(beat * 0.5);
    p.breath = 0.65 + 0.4 * Math.sin(beat * 0.5 + 0.4);
    p.bodyX = 0.035 * h;
    p.bodyY = -0.055 + 0.016 * Math.cos(beat * 2);
    p.bodyRotY = 0.22;
    p.hipsRotY = -0.18 + 0.06 * h;
    p.hipsRotZ = 0.03 * h;
    p.spineRotX = 0.1 + 0.02 * b;
    p.spineRotY = 0.12;
    p.spineRotZ = -0.03 * h;
    p.headRotY = -0.22;
    p.headRotX = 0.02 - 0.015 * Math.cos(beat);
    p.armL = { x: -0.62 + 0.06 * b, y: -0.12, z: 0.4, elbow: 1.78 + 0.08 * Math.sin(beat + 0.5), wrist: 0.15 };
    p.armR = { x: -0.52 - 0.06 * b, y: 0.12, z: -0.44, elbow: 1.88 + 0.08 * Math.sin(beat + Math.PI), wrist: -0.15 };
    p.legL = { x: -0.32 + 0.03 * h, y: 0.18, z: 0.15, knee: 0.42 + 0.04 * b, ankle: -0.1 };
    p.legR = { x: 0.26 - 0.03 * h, y: -0.28, z: -0.17, knee: 0.34 - 0.04 * b, ankle: -0.35 };
    return p;
  },

  // 失重漂浮（第 9 幕）
  zeroG(t) {
    const p = makePose();
    const a = t * 0.55;
    const b = t * 0.42 + 1.2;
    const c = t * 0.5 + 2.0;
    p.breath = 0.6 + 0.4 * Math.sin(t * 1.1);
    p.bodyRotX = 0.06 * Math.sin(a);
    p.bodyRotZ = 0.08 * Math.sin(b);
    p.bodyRotY = 0.1 * Math.sin(c);
    p.hipsRotX = 0.05 * Math.sin(a + 0.5);
    p.hipsRotZ = 0.06 * Math.sin(b + 0.3);
    p.spineRotX = -0.05 + 0.05 * Math.sin(a + 1);
    p.spineRotY = 0.07 * Math.sin(c);
    p.spineRotZ = -0.05 * Math.sin(b);
    p.headRotX = -0.06 + 0.05 * Math.sin(a + 2);
    p.headRotY = 0.08 * Math.sin(c + 1);
    p.armL = {
      x: -0.15 + 0.25 * Math.sin(b), y: -0.25,
      z: 0.85 + 0.2 * Math.sin(a + 0.8),
      elbow: 0.45 + 0.35 * Math.sin(b + 1.4), wrist: 0.3 * Math.sin(c),
    };
    p.armR = {
      x: -0.15 + 0.25 * Math.sin(b + 2.2), y: 0.25,
      z: -(0.85 + 0.2 * Math.sin(a + 2.5)),
      elbow: 0.45 + 0.35 * Math.sin(b + 3.4), wrist: -0.3 * Math.sin(c + 1.2),
    };
    p.legL = { x: -0.28 + 0.22 * Math.sin(a), y: 0.12, z: 0.14, knee: 0.55 + 0.3 * Math.sin(a + 0.9), ankle: 0.35 + 0.15 * Math.sin(a) };
    p.legR = { x: 0.12 + 0.2 * Math.sin(a + 2.6), y: -0.12, z: -0.16, knee: 0.42 + 0.3 * Math.sin(a + 3.4), ankle: 0.35 + 0.15 * Math.sin(a + 2) };
    p.cloth = 0.5 * Math.sin(a);
    p.clothSide = 0.5 * Math.cos(b);
    p.hair = 0.12 * Math.sin(a + 0.4);
    return p;
  },

  // 扭扭舞（第 10 幕）
  twist(t) {
    const p = makePose();
    const beat = t * TAU * 1.85;
    const s = Math.sin(beat);
    const c = Math.cos(beat);
    p.breath = 0.5 + 0.25 * Math.sin(beat * 2);
    p.bodyX = 0.08 * c;
    p.bodyY = -0.03 + 0.03 * Math.cos(beat * 2);
    p.bodyRotY = 0.15 * s;
    p.hipsRotY = -0.5 * s;
    p.hipsRotZ = 0.15 * c;
    p.spineRotY = 0.38 * s;
    p.spineRotZ = -0.12 * c;
    p.spineRotX = -0.03 + 0.04 * Math.sin(beat * 2);
    p.headRotY = 0.1 * s;
    p.headRotZ = 0.05 * c;
    p.armL = {
      x: -0.35 - 0.25 * s, y: -0.35,
      z: 0.55 + 0.25 * Math.sin(beat + 0.5),
      elbow: 1.25 + 0.35 * Math.sin(beat + 0.8), wrist: 0.25 * s,
    };
    p.armR = {
      x: -0.35 + 0.25 * s, y: 0.35,
      z: -(0.55 + 0.25 * Math.sin(beat + Math.PI + 0.5)),
      elbow: 1.25 + 0.35 * Math.sin(beat + Math.PI + 0.8), wrist: -0.25 * s,
    };
    p.legL = {
      x: -0.06 - 0.08 * Math.max(0, s), y: 0.18, z: 0.1,
      knee: 0.24 + 0.2 * Math.max(0, s), ankle: -0.1 - 0.12 * Math.max(0, s),
    };
    p.legR = {
      x: -0.06 - 0.08 * Math.max(0, -s), y: -0.18, z: -0.1,
      knee: 0.24 + 0.2 * Math.max(0, -s), ankle: -0.1 - 0.12 * Math.max(0, -s),
    };
    p.cloth = 0.5 * c;
    return p;
  },

  // 踩点舞步（第 10 幕开场高跟靴特写）
  tapDance(t) {
    const p = makePose();
    const beat = t * TAU * 2.0;
    const sL = Math.max(0, Math.sin(beat));
    const sR = Math.max(0, Math.sin(beat + Math.PI));
    p.breath = 0.5 + 0.2 * Math.sin(beat * 2);
    p.bodyX = 0.03 * Math.sin(beat * 0.5);
    p.bodyY = -0.02 + 0.015 * Math.cos(beat * 2);
    p.hipsRotY = -0.14 * Math.sin(beat);
    p.hipsRotZ = 0.06 * Math.sin(beat * 0.5);
    p.spineRotY = 0.1 * Math.sin(beat);
    p.spineRotX = -0.02;
    p.headRotX = 0.08 + 0.03 * Math.sin(beat * 2);
    p.armL = { x: -0.15 + 0.15 * Math.sin(beat), y: -0.25, z: 0.35, elbow: 1.0 + 0.2 * Math.sin(beat + 0.5), wrist: 0.1 };
    p.armR = { x: -0.15 - 0.15 * Math.sin(beat), y: 0.25, z: -0.35, elbow: 1.0 - 0.2 * Math.sin(beat + 0.5), wrist: -0.1 };
    p.legL = {
      x: -0.02 - 0.18 * sL, y: 0.12, z: 0.04,
      knee: 0.12 + 0.42 * sL, ankle: -0.1 + 0.35 * Math.max(0, Math.sin(beat + 0.7)),
    };
    p.legR = {
      x: -0.02 - 0.18 * sR, y: -0.12, z: -0.04,
      knee: 0.12 + 0.42 * sR, ankle: -0.1 + 0.35 * Math.max(0, Math.sin(beat + Math.PI + 0.7)),
    };
    return p;
  },
};

export { CLIPS };

// 采样并应用动作
export function applyClip(char, name, t, opts) {
  const pose = CLIPS[name](t, opts);
  applyPose(char, pose, t);
  return pose;
}

// 采样动作但只返回姿态（可用于两个角色实例同步）
export function sampleClip(name, t, opts) {
  return CLIPS[name](t, opts);
}
