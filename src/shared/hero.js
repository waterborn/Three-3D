// ---------------------------------------------------------------------------
// 角色适配层：优先加载已绑定 Mixamo 骨骼的 FBX，驱动真实骨骼动画；
// 若 FBX 不可用则回退到旧的 GLB（无骨骼，整体律动）。
//
// 对外接口保持兼容：
//   hero.root / hero.body / hero.sets / hero.setMode() / hero.setClip()
//   hero.scan（scan: true 时暴露 { uHoloY, uMetalY, uGhostY, uFlash, uTime }）
//   applyHeroPose(hero, pose, t)：
//     - 骨骼模式：把 character.js 姿态（body/hips/spine/head/四肢关节角）通过
//       “角色空间增量旋转”数学映射到 mixamorig 骨骼（Hips/Spine/LeftArm/LeftForeArm/...）
//     - 回退模式：整体位移/俯仰/扭转/侧倾映射
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

export const HERO_HEIGHT = 1.72;
const FBX_URL = new URL('../resouces/woman_superhero_mixamo.fbx', import.meta.url).href;
const GLB_URL = new URL('../resouces/woman_superhero_19162040.glb', import.meta.url).href;
const TEX_NORMAL_URL = new URL('../resouces/woman_normal.jpg', import.meta.url).href;
const TEX_ORM_URL = new URL('../resouces/woman_orm.png', import.meta.url).href;
// 模型正面朝向修正
const FBX_YAW = 0; // Mixamo 标准：面向 +Z
const GLB_YAW = -Math.PI / 2; // 旧 GLB（Tripo）：原面向 +X，旋转 -90° 后面向 +Z

const HALF_PI = Math.PI / 2;
const IDENT = new THREE.Quaternion();

// 短骨骼名：'mixamorig:Hips' / 'mixamorig_Hips' → 'Hips'
function shortBoneName(name) {
  let s = String(name || '');
  s = s.replace(/^.*[:|]/, '');
  s = s.replace(/^mixamorig_?/i, '');
  return s;
}

// ---------------- 材质：全息 / 幽灵外壳 ----------------
function makeHoloMaterial(color, opacity, ghost = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vHWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vHWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vHWorld;
      void main() {
        vec3 n = normalize(cross(dFdx(vHWorld), dFdy(vHWorld)));
        vec3 v = normalize(cameraPosition - vHWorld);
        float fres = pow(1.0 - abs(dot(n, v)), 2.0);
        float scan = 0.5 + 0.5 * sin(vHWorld.y * ${ghost ? '70.0 + uTime * 9.0' : '46.0 - uTime * 5.0'});
        vec3 col = uColor * (${ghost ? '0.35 + 0.95 * fres + 0.3 * scan' : '0.22 + 0.85 * fres + 0.28 * scan * (0.3 + fres)'});
        float a = uOpacity * (0.42 + 0.58 * fres);
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

// ---------------- 扫描着色器注入（金属 / 全息 / 数据带 / 闪现） ----------------
function makeScanMaterial(srcMat) {
  const mat = srcMat.clone();
  const scanUniforms = {
    uMetalY: { value: 999 }, // 世界 Y 高于该值 → 银白金属雕像
    uHoloY: { value: 999 }, // 世界 Y 高于该值 → 蓝色全息投影
    uGhostY: { value: -10 }, // 全息数据带中心 Y（< -2 关闭），带宽 0.55m
    uFlash: { value: 0 }, // 全身全息闪现 0..1
    uTime: { value: 0 },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, scanUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vHWorld;`
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        vHWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vHWorld;
        uniform float uMetalY;
        uniform float uHoloY;
        uniform float uGhostY;
        uniform float uFlash;
        uniform float uTime;
        vec3 heroMetal(vec3 n, vec3 v) {
          if (dot(n, v) < 0.0) n = -n;
          float fres = pow(1.0 - max(dot(n, v), 0.0), 2.6);
          vec3 r = reflect(-v, n);
          float spec = pow(max(dot(r, normalize(vec3(0.4, 0.65, 0.66))), 0.0), 14.0);
          float sky = 0.5 + 0.5 * r.y;
          return vec3(0.34, 0.38, 0.44) * (0.55 + 0.55 * sky)
               + vec3(0.85, 0.92, 1.0) * (spec * 1.25 + fres * 0.3);
        }
        vec3 heroHolo(vec3 n, vec3 v, vec3 wp) {
          float fres = pow(1.0 - abs(dot(n, v)), 2.0);
          float scan = 0.5 + 0.5 * sin(wp.y * 46.0 - uTime * 5.0);
          return vec3(0.16, 0.62, 1.0) * (0.22 + 0.85 * fres + 0.28 * scan * (0.3 + fres));
        }
        vec3 heroGhost(vec3 n, vec3 v, vec3 wp) {
          float fres = pow(1.0 - abs(dot(n, v)), 2.0);
          float scan = 0.5 + 0.5 * sin(wp.y * 70.0 + uTime * 9.0);
          return vec3(0.35, 0.85, 1.0) * (0.35 + 0.95 * fres + 0.3 * scan);
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `#include <opaque_fragment>
        {
          vec3 hWn = normalize(cross(dFdx(vHWorld), dFdy(vHWorld)));
          vec3 hWv = normalize(cameraPosition - vHWorld);
          float hY = vHWorld.y;
          float holo = step(uHoloY, hY);
          float metal = step(uMetalY, hY);
          float ghostOn = step(-2.0, uGhostY);
          float ghost = ghostOn * step(uGhostY - 0.55, hY) * step(hY, uGhostY);
          float flash = clamp(uFlash, 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, heroHolo(hWn, hWv, vHWorld), holo * 0.92);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, heroMetal(hWn, hWv), metal);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, heroGhost(hWn, hWv, vHWorld), max(ghost, flash * 0.85));
        }`
      );
  };
  mat.customProgramCacheKey = () => 'hero-scan';
  mat.userData.scanUniforms = scanUniforms;
  return mat;
}

// ---------------- 数据源 A：Mixamo 已绑骨 FBX ----------------
let _fbxPromise = null;
function loadFbx() {
  if (!_fbxPromise) {
    const loader = new FBXLoader();
    _fbxPromise = loader.loadAsync(FBX_URL);
  }
  return _fbxPromise;
}

async function buildFbxSource(shadows) {
  const fbx = await loadFbx();
  fbx.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(fbx);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const meshes = [];
  let skinned = null;
  fbx.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      meshes.push(o);
      if (o.isSkinnedMesh) skinned = o;
      o.castShadow = shadows;
      o.receiveShadow = false;
      o.frustumCulled = false;
    }
  });

  // FBX 只内嵌 BaseColor：补回 GLB 中的法线 / ORM（与颜色贴图相同的 flipY / wrapping 保证 UV 对齐）
  const fbMat = meshes[0].material;
  const baseMap = fbMat.map || null;
  const texLoader = new THREE.TextureLoader();
  let normalTex = null;
  let ormTex = null;
  try {
    [normalTex, ormTex] = await Promise.all([
      texLoader.loadAsync(TEX_NORMAL_URL),
      texLoader.loadAsync(TEX_ORM_URL),
    ]);
  } catch (e) {
    console.warn('[hero] 法线/ORM 贴图加载失败，仅使用 FBX 内嵌贴图', e);
  }
  const flip = baseMap ? baseMap.flipY : false;
  for (const tex of [normalTex, ormTex]) {
    if (!tex) continue;
    tex.flipY = flip;
    tex.wrapS = baseMap?.wrapS ?? THREE.RepeatWrapping;
    tex.wrapT = baseMap?.wrapT ?? THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
  }
  if (baseMap) baseMap.colorSpace = THREE.SRGBColorSpace;

  const originalMat = new THREE.MeshStandardMaterial({
    map: baseMap,
    normalMap: normalTex,
    roughnessMap: ormTex,
    metalnessMap: ormTex,
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 1.0,
  });
  for (const m of meshes) m.material = originalMat;

  let skeletonInfo = null;
  if (skinned && skinned.skeleton) {
    const skeleton = skinned.skeleton;
    // 记录静置局部四元数（用于调试 / 重置）
    for (const b of skeleton.bones) b.userData.restQuat = b.quaternion.clone();
    const bones = {};
    for (const b of skeleton.bones) bones[shortBoneName(b.name)] = b;
    skeletonInfo = { skeleton, bones, skinned, restQ: null, delta: new Map() };
  }

  return {
    sceneObj: fbx,
    meshes,
    originalMat,
    skeletonInfo,
    size,
    center,
    minY: box.min.y,
    yaw: FBX_YAW,
  };
}

// ---------------- 数据源 B：旧 GLB（回退，无骨骼） ----------------
let _glbPromise = null;
function loadGlb() {
  if (!_glbPromise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    _glbPromise = loader.loadAsync(GLB_URL);
  }
  return _glbPromise;
}

async function buildGlbSource(shadows) {
  const gltf = await loadGlb();
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const meshes = [];
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      meshes.push(o);
      o.castShadow = shadows;
      o.receiveShadow = false;
      o.frustumCulled = false;
      if (o.material) {
        o.material.envMapIntensity = 1.0;
        o.material.needsUpdate = true;
      }
    }
  });
  return {
    sceneObj: gltf.scene,
    meshes,
    originalMat: meshes[0].material,
    skeletonInfo: null,
    size,
    center,
    minY: box.min.y,
    yaw: GLB_YAW,
  };
}

// ---------------- 组装角色 ----------------
/**
 * @param {object} [opts]
 * @param {boolean} [opts.scan=false] 启用扫描过渡着色器（第 2、7 幕）
 * @param {boolean} [opts.shadows=true] 是否投射阴影
 */
export async function loadHero({ scan = false, shadows = true } = {}) {
  let source;
  try {
    source = await buildFbxSource(shadows);
  } catch (e) {
    console.warn('[hero] 绑骨 FBX 加载失败，回退到 GLB 模型:', e);
    source = await buildGlbSource(shadows);
  }

  const { sceneObj, meshes, originalMat, skeletonInfo, size, center, minY, yaw } = source;
  const s = HERO_HEIGHT / size.y;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const orient = new THREE.Group();
  orient.rotation.y = yaw;
  body.add(orient);
  const holder = new THREE.Group();
  holder.scale.setScalar(s);
  holder.position.set(-center.x * s, -minY * s, -center.z * s);
  holder.add(sceneObj);
  orient.add(holder);

  // 捕获骨骼静置姿态（相对 hero.root 的角色空间四元数）
  if (skeletonInfo && skeletonInfo.bones.Hips) {
    root.updateMatrixWorld(true);
    const rootQInv = new THREE.Quaternion();
    root.getWorldQuaternion(rootQInv).invert();
    const restQ = new Map();
    for (const b of skeletonInfo.skeleton.bones) {
      const q = new THREE.Quaternion();
      b.getWorldQuaternion(q);
      restQ.set(b, rootQInv.clone().multiply(q));
    }
    skeletonInfo.restQ = restQ;

    // 实测静置手臂下垂角度（Mixamo 绑定姿态为 A-Pose，而非 T-Pose）：β = 90° - 与水平面的夹角
    const measureBeta = (armName, foreName) => {
      const a = skeletonInfo.bones[armName];
      const f = skeletonInfo.bones[foreName];
      if (!a || !f) return HALF_PI;
      const pa = new THREE.Vector3();
      const pf = new THREE.Vector3();
      a.getWorldPosition(pa);
      f.getWorldPosition(pf);
      root.worldToLocal(pa);
      root.worldToLocal(pf);
      const dy = pf.y - pa.y;
      const dx = Math.abs(pf.x - pa.x);
      return Math.max(0, HALF_PI - Math.atan2(-dy, dx));
    };
    const betaL = measureBeta('LeftArm', 'LeftForeArm');
    const betaR = measureBeta('RightArm', 'RightForeArm');
    skeletonInfo.armBetaL = betaL;
    skeletonInfo.armBetaR = betaR;
    skeletonInfo.axisL = new THREE.Vector3(Math.cos(betaL), Math.sin(betaL), 0); // 左臂屈肘铰链轴
    skeletonInfo.axisR = new THREE.Vector3(Math.cos(betaR), -Math.sin(betaR), 0); // 右臂屈肘铰链轴
  }

  // 材质模式
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2cf, metalness: 0.95, roughness: 0.3, envMapIntensity: 1.1,
  });
  const holoMat = makeHoloMaterial(0x35c8ff, 0.62, false);
  const ghostMat = makeHoloMaterial(0x7fe8ff, 0.85, true);
  const scanMat = scan ? makeScanMaterial(originalMat) : null;

  const sets = {
    solid: { suit: originalMat },
    metal: { suit: metalMat },
    holo: { suit: holoMat },
    ghost: { suit: ghostMat },
  };
  const applyAll = (mat) => {
    for (const m of meshes) m.material = mat;
  };
  if (scanMat) applyAll(scanMat);

  const allMats = () => {
    const list = new Set([metalMat, holoMat, ghostMat]);
    if (originalMat) list.add(originalMat);
    if (scanMat) list.add(scanMat);
    return [...list];
  };

  return {
    root,
    body,
    orient,
    holder,
    meshes,
    sets,
    scan: scanMat ? scanMat.userData.scanUniforms : null,
    skeletonInfo: skeletonInfo && skeletonInfo.restQ ? skeletonInfo : null,
    isModel: true,
    _clipLen: 0,
    setMode(next) {
      if (next === 'scan' && scanMat) applyAll(scanMat);
      else if (sets[next]) applyAll(sets[next].suit);
    },
    setClip(clip) {
      const planes = clip ? (Array.isArray(clip) ? clip : [clip]) : null;
      const len = planes ? planes.length : 0;
      const changed = len !== this._clipLen;
      this._clipLen = len;
      for (const mat of allMats()) {
        mat.clippingPlanes = planes;
        if (changed) mat.needsUpdate = true;
      }
    },
  };
}

// ---------------------------------------------------------------------------
// 骨骼驱动：角色空间增量旋转 → Mixamo 骨骼局部四元数
// 约定（与 character.js 程序化骨架一致）：
//   - 左臂 T-Pose 沿 +X，P = Rz(-90°) 映射为自然下垂；右臂对称 P = Rz(+90°)
//   - 肘 / 腕由 P 共轭得到：左臂 Ry(-flex)，右臂 Ry(+flex)
//   - 腿 / 脚 / 躯干 / 头与程序化骨架同轴，直接使用
// ---------------------------------------------------------------------------
const _euler = new THREE.Euler();

function applySkeletonPose(hero, p) {
  const info = hero.skeletonInfo;
  const { bones, restQ, delta } = info;
  const betaL = info.armBetaL ?? HALF_PI;
  const betaR = info.armBetaR ?? HALF_PI;
  const axisL = info.axisL || new THREE.Vector3(0, 1, 0);
  const axisR = info.axisR || new THREE.Vector3(0, 1, 0);

  const setQ = (name, fn) => {
    const b = bones[name];
    if (!b) return;
    let q = delta.get(b);
    if (!q) {
      q = new THREE.Quaternion();
      delta.set(b, q);
    }
    fn(q);
  };
  const setD = (name, x, y, z) => {
    _euler.set(x, y, z, 'XYZ');
    setQ(name, (q) => q.setFromEuler(_euler));
  };

  // 躯干
  setD('Hips', p.bodyRotX + p.hipsRotX, p.bodyRotY + p.hipsRotY, p.bodyRotZ + p.hipsRotZ);
  setD('Spine', p.spineRotX * 0.45, p.spineRotY * 0.45, p.spineRotZ * 0.45);
  setD('Spine1', p.spineRotX * 0.35, p.spineRotY * 0.35, p.spineRotZ * 0.35);
  setD('Spine2', p.spineRotX * 0.2, p.spineRotY * 0.2, p.spineRotZ * 0.2);
  setD('Neck', p.headRotX * 0.35, p.headRotY * 0.35, p.headRotZ * 0.35);
  setD('Head', p.headRotX * 0.65, p.headRotY * 0.65, p.headRotZ * 0.65);

  // 手臂：以实测静置下垂角 β 做共轭映射（兼容 T-Pose / A-Pose 绑定）
  setD('LeftArm', p.armL.x, p.armL.y, p.armL.z - betaL);
  setD('RightArm', p.armR.x, p.armR.y, p.armR.z + betaR);
  // 屈肘 / 腕：绕各自铰链轴旋转（左臂前屈为负，右臂前屈为负，方向对称）
  setQ('LeftForeArm', (q) => q.setFromAxisAngle(axisL, -p.armL.elbow));
  setQ('RightForeArm', (q) => q.setFromAxisAngle(axisR, -p.armR.elbow));
  setQ('LeftHand', (q) => q.setFromAxisAngle(axisL, p.armL.wrist));
  setQ('RightHand', (q) => q.setFromAxisAngle(axisR, p.armR.wrist));

  // 腿
  setD('LeftUpLeg', p.legL.x, p.legL.y, p.legL.z);
  setD('LeftLeg', p.legL.knee, 0, 0);
  setD('LeftFoot', p.legL.ankle, 0, 0);
  setD('RightUpLeg', p.legR.x, p.legR.y, p.legR.z);
  setD('RightLeg', p.legR.knee, 0, 0);
  setD('RightFoot', p.legR.ankle, 0, 0);

  // 沿骨骼层级累乘增量并回写局部四元数
  const hips = bones.Hips;
  const walk = (bone, parentC, parentRest) => {
    const d = delta.get(bone);
    const C = parentC.clone();
    if (d) C.multiply(d);
    const restB = restQ.get(bone) || IDENT;
    if (d && restQ.has(bone)) {
      const Wp = parentC.clone().multiply(parentRest);
      const Wb = C.clone().multiply(restB);
      bone.quaternion.copy(Wp.invert().multiply(Wb));
    }
    for (const ch of bone.children) {
      if (ch.isBone && restQ.has(ch)) walk(ch, C, restB);
    }
  };
  walk(hips, IDENT, IDENT);
}

// 旧的整体律动映射（无骨骼回退）
function applyBodyPose(hero, p) {
  const b = hero.body;
  b.position.set(p.bodyX, p.bodyY, p.bodyZ);
  const pitch = (p.bodyRotX + p.spineRotX * 0.8 + p.hipsRotX * 0.3 + p.headRotX * 0.25) * 1.5;
  const yaw = (p.bodyRotY + p.hipsRotY * 0.9 + p.spineRotY * 0.35 + p.headRotY * 0.2) * 1.35;
  const roll =
    (p.bodyRotZ + p.hipsRotZ * 0.9 + p.spineRotZ * 0.55 + p.headRotZ * 0.3) * 2.8 - p.bodyX * 1.0;
  b.rotation.set(pitch, yaw, roll);
}

export function applyHeroPose(hero, p, t = 0) {
  if (hero.skeletonInfo) {
    // 位移仍由 body 承担；旋转全部交给骨骼（含 bodyRot 叠加到 Hips）
    hero.body.position.set(p.bodyX, p.bodyY, p.bodyZ);
    hero.body.rotation.set(0, 0, 0);
    applySkeletonPose(hero, p);
  } else {
    applyBodyPose(hero, p);
  }

  const s = hero.sets;
  if (s.holo?.suit?.uniforms?.uTime) s.holo.suit.uniforms.uTime.value = t;
  if (s.ghost?.suit?.uniforms?.uTime) s.ghost.suit.uniforms.uTime.value = t;
  if (hero.scan) hero.scan.uTime.value = t;
}
