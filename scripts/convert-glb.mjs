// ---------------------------------------------------------------------------
// 将 meshopt 压缩的 GLB（EXT_meshopt_compression + KHR_mesh_quantization）转换为 Mixamo 可上传的 ZIP
//   - Mixamo 只接受 FBX / OBJ / ZIP（不认 GLB），因此输出 OBJ + MTL + 贴图的 ZIP
//   - 自动解码 meshopt 缓冲并把量化属性（int8/int16 等）反量化为浮点
//   - 面数超过 TARGET_TRIS 时用 three 自带 meshopt 简化器（带 UV 属性权重）减面；低模直接使用
//   - 归一化：面向 +Z、脚底 y=0、水平居中、身高 1.72m
//   - 产物：exports/woman_superhero_mixamo.zip
// 用法：node scripts/convert-glb.mjs
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src', 'resouces', 'woman_superhero_19162040.glb');
const OUT_DIR = path.join(ROOT, 'exports');
const STAGE_DIR = path.join(OUT_DIR, '_mixamo_stage');
const TARGET_TRIS = 120000;
const HERO_HEIGHT = 1.72;

await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;

// ---------------- 1. 解析 GLB ----------------
const file = fs.readFileSync(SRC);
if (file.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a glb');
let offset = 12;
let gltf = null;
let bin = null;
while (offset < file.length) {
  const len = file.readUInt32LE(offset);
  const type = file.toString('ascii', offset + 4, offset + 8);
  const data = file.subarray(offset + 8, offset + 8 + len);
  if (type.startsWith('JSON')) gltf = JSON.parse(data.toString('utf8'));
  else if (type.startsWith('BIN')) bin = data;
  offset += 8 + len;
}
console.log('source:', path.basename(SRC), (file.length / 1048576).toFixed(2) + ' MB');
console.log('extensionsRequired:', gltf.extensionsRequired || null);

// ---------------- 2. 读取（必要时用 MeshoptDecoder 解码）bufferView ----------------
function readView(bvIndex) {
  const bv = gltf.bufferViews[bvIndex];
  const ext = bv.extensions?.EXT_meshopt_compression;
  if (ext) {
    const src = bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength);
    const dst = new Uint8Array(bv.byteLength);
    MeshoptDecoder.decodeGltfBuffer(dst, ext.count, ext.byteStride, src, ext.mode, ext.filter || 'NONE');
    return { data: dst, stride: ext.byteStride || bv.byteStride || 0 };
  }
  const start = bv.byteOffset || 0;
  return { data: bin.subarray(start, start + bv.byteLength), stride: bv.byteStride || 0 };
}

// 通用属性读取：按 accessor 的 componentType/normalized/stride 反量化为 float32
function readAttr(acc, comps) {
  const { data, stride } = readView(acc.bufferView);
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const ct = acc.componentType;
  const cs = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[ct];
  const st = stride || cs * comps;
  const base = acc.byteOffset || 0;
  const out = new Float32Array(acc.count * comps);
  for (let i = 0; i < acc.count; i++) {
    const row = base + i * st;
    for (let c = 0; c < comps; c++) {
      const o = row + c * cs;
      let v;
      switch (ct) {
        case 5126: v = dv.getFloat32(o, true); break;
        case 5120: v = dv.getInt8(o) / (acc.normalized ? 127 : 1); break;
        case 5121: v = dv.getUint8(o) / (acc.normalized ? 255 : 1); break;
        case 5122: v = dv.getInt16(o, true) / (acc.normalized ? 32767 : 1); break;
        case 5123: v = dv.getUint16(o, true) / (acc.normalized ? 65535 : 1); break;
        case 5125: v = dv.getUint32(o, true); break;
        default: throw new Error('unsupported componentType ' + ct);
      }
      out[i * comps + c] = v;
    }
  }
  return out;
}

function readIndices(acc) {
  const { data } = readView(acc.bufferView);
  const base = acc.byteOffset || 0;
  const out = new Uint32Array(acc.count);
  if (acc.componentType === 5123) {
    const src = new Uint16Array(data.buffer, data.byteOffset + base, acc.count);
    out.set(src);
  } else if (acc.componentType === 5125) {
    out.set(new Uint32Array(data.buffer, data.byteOffset + base, acc.count));
  } else {
    throw new Error('unsupported index type ' + acc.componentType);
  }
  return out;
}

const prim = gltf.meshes[0].primitives[0];
const posAcc = gltf.accessors[prim.attributes.POSITION];
const count = posAcc.count;
const indicesIn = readIndices(gltf.accessors[prim.indices]);
const positionsIn = readAttr(posAcc, 3);

let normalsIn = new Float32Array(count * 3);
if (prim.attributes.NORMAL !== undefined) {
  normalsIn = readAttr(gltf.accessors[prim.attributes.NORMAL], 3);
  for (let i = 0; i < count; i++) {
    const l = Math.hypot(normalsIn[i * 3], normalsIn[i * 3 + 1], normalsIn[i * 3 + 2]) || 1;
    normalsIn[i * 3] /= l;
    normalsIn[i * 3 + 1] /= l;
    normalsIn[i * 3 + 2] /= l;
  }
}

let uvsIn = new Float32Array(count * 2);
if (prim.attributes.TEXCOORD_0 !== undefined) {
  uvsIn = readAttr(gltf.accessors[prim.attributes.TEXCOORD_0], 2);
}
console.log(`decoded: vertices=${count}, indices=${indicesIn.length} (${indicesIn.length / 3} tris)`);

// ---------------- 3. 减面（仅当原始面数明显超过目标时） ----------------
let workIdx = indicesIn;
const origTris = indicesIn.length / 3;
if (origTris > TARGET_TRIS * 1.2) {
  console.log(`simplifying ${origTris} -> ~${TARGET_TRIS} tris ...`);
  const t0 = Date.now();
  for (const err of [0.02, 0.05, 0.1, 0.2, 0.5]) {
    const res = MeshoptSimplifier.simplifyWithAttributes(
      indicesIn, positionsIn, 3, uvsIn, 2, [1.0], null, TARGET_TRIS * 3, err, []
    );
    workIdx = res[0];
    console.log(`  target_error=${err} -> tris=${workIdx.length / 3} (err=${res[1]})`);
    if (workIdx.length <= TARGET_TRIS * 3 * 1.05) break;
  }
  console.log(`simplify done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
} else {
  console.log(`mesh is already low-poly (${origTris} tris), no simplification needed`);
}

// 压缩顶点（去掉未引用顶点）
const remap = new Int32Array(count).fill(-1);
const nPos = [];
const nNor = [];
const nUv = [];
const nIdx = new Uint32Array(workIdx.length);
let newCount = 0;
for (let i = 0; i < workIdx.length; i++) {
  const v = workIdx[i];
  let r = remap[v];
  if (r === -1) {
    r = newCount++;
    remap[v] = r;
    nPos.push(positionsIn[v * 3], positionsIn[v * 3 + 1], positionsIn[v * 3 + 2]);
    nNor.push(normalsIn[v * 3], normalsIn[v * 3 + 1], normalsIn[v * 3 + 2]);
    nUv.push(uvsIn[v * 2], uvsIn[v * 2 + 1]);
  }
  nIdx[i] = r;
}
const cPos = new Float32Array(nPos);
const cNor = new Float32Array(nNor);
const cUv = new Float32Array(nUv);
console.log(`compacted: vertices=${newCount}, tris=${nIdx.length / 3}`);

// ---------------- 4. 归一化（面向 +Z、脚底 y=0、居中、1.72m） ----------------
let minY0 = Infinity, maxY0 = -Infinity;
for (let i = 0; i < newCount; i++) {
  const y = cPos[i * 3 + 1];
  if (y < minY0) minY0 = y;
  if (y > maxY0) maxY0 = y;
}
const scale = HERO_HEIGHT / (maxY0 - minY0);
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
const tPos = new Float32Array(cPos.length);
const tNor = new Float32Array(cNor.length);
for (let i = 0; i < newCount; i++) {
  // 原模型面向 +X，绕 Y 轴旋转 -90° 后面向 +Z：(x, y, z) -> (-z, y, x)
  const nx = -cPos[i * 3 + 2];
  const ny = cPos[i * 3 + 1];
  const nz = cPos[i * 3];
  tPos[i * 3] = nx;
  tPos[i * 3 + 1] = ny;
  tPos[i * 3 + 2] = nz;
  if (nx < minX) minX = nx;
  if (nx > maxX) maxX = nx;
  if (nz < minZ) minZ = nz;
  if (nz > maxZ) maxZ = nz;
  const ox = cNor[i * 3], oy = cNor[i * 3 + 1], oz = cNor[i * 3 + 2];
  tNor[i * 3] = -oz;
  tNor[i * 3 + 1] = oy;
  tNor[i * 3 + 2] = ox;
}
const cx = (minX + maxX) / 2;
const cz = (minZ + maxZ) / 2;

// ---------------- 5. 提取贴图（按材质引用映射，扩展名跟随实际 mimeType） ----------------
fs.rmSync(STAGE_DIR, { recursive: true, force: true });
fs.mkdirSync(STAGE_DIR, { recursive: true });

const mat = gltf.materials[prim.material ?? 0] || {};
const texSrc = (info) => {
  if (!info) return -1;
  const tex = gltf.textures[info.index];
  return tex?.source ?? tex?.extensions?.EXT_texture_webp?.source ?? tex?.extensions?.EXT_texture_basisu?.source ?? -1;
};
const imgFor = (info) => {
  const src = texSrc(info);
  if (src < 0) return null;
  const img = gltf.images[src];
  const bv = gltf.bufferViews[img.bufferView];
  const ext = img.mimeType === 'image/png' ? 'png' : img.mimeType === 'image/jpeg' ? 'jpg' : 'png';
  return { data: bin.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength), ext };
};

const colorImg = imgFor(mat.pbrMetallicRoughness?.baseColorTexture);
const ormImg = imgFor(mat.pbrMetallicRoughness?.metallicRoughnessTexture);
const normalImg = imgFor(mat.normalTexture);

const files = {};
if (colorImg) {
  files.color = 'woman_color.' + colorImg.ext;
  fs.writeFileSync(path.join(STAGE_DIR, files.color), colorImg.data);
}
if (normalImg) {
  files.normal = 'woman_normal.' + normalImg.ext;
  fs.writeFileSync(path.join(STAGE_DIR, files.normal), normalImg.data);
}
if (ormImg) {
  files.orm = 'woman_orm.' + ormImg.ext;
  fs.writeFileSync(path.join(STAGE_DIR, files.orm), ormImg.data);
}

// ---------------- 6. 写出 OBJ / MTL ----------------
const fmt = (v) => {
  const s = v.toFixed(5);
  return s === '-0.00000' ? '0.00000' : s;
};
const vLines = new Array(newCount);
const vtLines = new Array(newCount);
const vnLines = new Array(newCount);
for (let i = 0; i < newCount; i++) {
  vLines[i] = `v ${fmt((tPos[i * 3] - cx) * scale)} ${fmt((tPos[i * 3 + 1] - minY0) * scale)} ${fmt((tPos[i * 3 + 2] - cz) * scale)}`;
  vtLines[i] = `vt ${fmt(cUv[i * 2])} ${fmt(1 - cUv[i * 2 + 1])}`;
  vnLines[i] = `vn ${fmt(tNor[i * 3])} ${fmt(tNor[i * 3 + 1])} ${fmt(tNor[i * 3 + 2])}`;
}
const fLines = new Array(nIdx.length / 3);
for (let i = 0; i < nIdx.length; i += 3) {
  const a = nIdx[i] + 1, b = nIdx[i + 1] + 1, c = nIdx[i + 2] + 1;
  fLines[i / 3] = `f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`;
}
const objBody = [
  '# Converted from woman_superhero_19162040.glb for Mixamo auto-rigging',
  'mtllib woman_superhero.mtl',
  'o woman_superhero',
  'usemtl tripo_material',
  's 1',
  ...vLines,
  ...vtLines,
  ...vnLines,
  ...fLines,
  '',
].join('\n');
fs.writeFileSync(path.join(STAGE_DIR, 'woman_superhero.obj'), objBody);

const mtlLines = [
  '# Material for Mixamo OBJ upload',
  'newmtl tripo_material',
  'Ka 0.000 0.000 0.000',
  'Kd 1.000 1.000 1.000',
  'Ks 0.150 0.150 0.150',
  'Ns 60.0',
  'd 1.0',
  'illum 2',
];
if (files.color) mtlLines.push(`map_Kd ${files.color}`);
if (files.normal) mtlLines.push(`map_Bump -bm 1.0 ${files.normal}`, `norm ${files.normal}`);
if (files.orm) mtlLines.push(`map_Pr ${files.orm}`, `map_Pm ${files.orm}`);
mtlLines.push('');
fs.writeFileSync(path.join(STAGE_DIR, 'woman_superhero.mtl'), mtlLines.join('\n'));

console.log(
  'staged Mixamo files:',
  fs.readdirSync(STAGE_DIR).map((f) => `${f} (${(fs.statSync(path.join(STAGE_DIR, f)).size / 1048576).toFixed(2)}MB)`).join(', ')
);
console.log('next: zip exports/_mixamo_stage/* -> exports/woman_superhero_mixamo.zip');
