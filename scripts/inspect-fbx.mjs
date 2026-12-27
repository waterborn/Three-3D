// 临时调试脚本：解析二进制 FBX 结构（骨骼、网格、蒙皮、动画、贴图）
import fs from 'node:fs';

const file = process.argv[2];
const buf = fs.readFileSync(file);
const ver = buf.readUInt32LE(23);
const wide = ver >= 7500;
console.log('fbx version:', ver, 'wide offsets:', wide);

let pos = 27;
const readU32 = () => { const v = buf.readUInt32LE(pos); pos += 4; return v; };
const readU64 = () => { const v = Number(buf.readBigUInt64LE(pos)); pos += 8; return v; };

function readProperty() {
  const t = String.fromCharCode(buf[pos++]);
  switch (t) {
    case 'Y': { const v = buf.readInt16LE(pos); pos += 2; return v; }
    case 'C': return buf[pos++] !== 0;
    case 'I': { const v = buf.readInt32LE(pos); pos += 4; return v; }
    case 'F': { const v = buf.readFloatLE(pos); pos += 4; return v; }
    case 'D': { const v = buf.readDoubleLE(pos); pos += 8; return v; }
    case 'L': { const v = buf.readBigInt64LE(pos); pos += 8; return v; }
    case 'S': case 'R': {
      const len = readU32();
      const data = buf.subarray(pos, pos + len);
      pos += len;
      return t === 'S' ? data.toString('utf8') : { raw: len };
    }
    case 'f': case 'd': case 'l': case 'i': case 'b': {
      const count = readU32();
      const encoding = readU32();
      const compLen = readU32();
      pos += compLen;
      return { array: t, count, encoding, compLen };
    }
    default:
      throw new Error('unknown property type ' + t + ' at ' + (pos - 1));
  }
}

function readNode() {
  const endOffset = wide ? readU64() : readU32();
  const numProps = wide ? readU64() : readU32();
  const propLen = wide ? readU64() : readU32();
  const nameLen = buf[pos++];
  const name = buf.toString('utf8', pos, pos + nameLen);
  pos += nameLen;
  if (endOffset === 0) return null;
  const props = [];
  for (let i = 0; i < numProps; i++) props.push(readProperty());
  const startPos = pos;
  const children = [];
  const propsLenBytes = propLen; // property list length already consumed
  while (pos < endOffset) {
    // 检查空记录（本层结束）
    const save = pos;
    const isNull = wide
      ? (buf.readBigUInt64LE(pos) === 0n)
      : (buf.readUInt32LE(pos) === 0);
    if (isNull) {
      const zlen = wide ? 25 : 13;
      // 空记录可能带 name? 实际空记录为全零 13/25 字节
      if (endOffset - save <= zlen) { pos = save + zlen; break; }
    }
    const child = readNode();
    if (!child) break;
    children.push(child);
    if (pos >= endOffset) break;
  }
  pos = Math.max(pos, endOffset);
  return { name, props, children };
}

const roots = [];
while (pos < buf.length - 13) {
  const before = pos;
  const node = readNode();
  if (!node) break;
  roots.push(node);
  if (pos <= before) break;
}
console.log('root nodes:', roots.map((n) => n.name).join(', '));

const byName = (nodes, n) => nodes.filter((x) => x.name === n);
const top = (n) => roots.find((r) => r.name === n);

// 统计 Objects
const objects = top('Objects')?.children || [];
const models = objects.filter((o) => o.name === 'Model');
const geometries = objects.filter((o) => o.name === 'Geometry');
const deformers = objects.filter((o) => o.name === 'Deformer');
const poses = objects.filter((o) => o.name === 'Pose');
const materials = objects.filter((o) => o.name === 'Material');
const textures = objects.filter((o) => o.name === 'Texture');
const videos = objects.filter((o) => o.name === 'Video');
const animStacks = objects.filter((o) => o.name === 'AnimationStack');
const animCurveNodes = objects.filter((o) => o.name === 'AnimationCurveNode');
const animCurves = objects.filter((o) => o.name === 'AnimationCurve');
const animLayers = objects.filter((o) => o.name === 'AnimationLayer');

console.log(`Objects: Models=${models.length} Geometries=${geometries.length} Deformers=${deformers.length} Poses=${poses.length} Materials=${materials.length} Textures=${textures.length} Videos=${videos.length} AnimStack=${animStacks.length} AnimCurveNode=${animCurveNodes.length} AnimCurve=${animCurves.length} AnimLayer=${animLayers.length}`);

const names = models.map((m) => m.props[1]);
console.log('Model names:', names.join(', '));
const meshModels = models.filter((m) => m.props[2] === 'Mesh');
const limbModels = models.filter((m) => m.props[2] === 'LimbNode');
console.log('Mesh models:', meshModels.map((m) => m.props[1]).join(', '), '| LimbNode count:', limbModels.length);

geometries.forEach((g) => {
  const verts = g.children.find((c) => c.name === 'Vertices')?.props[0];
  const idx = g.children.find((c) => c.name === 'PolygonVertexIndex')?.props[0];
  console.log('Geometry', g.props[1], 'vertices:', verts?.count, 'polygonIndices:', idx?.count);
});

const skins = deformers.filter((d) => d.props[1] === 'Skin');
const clusters = deformers.filter((d) => d.props[1] === 'Cluster');
console.log('Skins:', skins.length, 'Clusters:', clusters.length, 'Cluster sample:', clusters.slice(0, 5).map((c) => c.props[1]).join(', '));

materials.forEach((m) => console.log('Material:', m.props[1], 'props:', m.props.slice(2).map(String).join(',')));
textures.forEach((t) => console.log('Texture:', t.props[1], 'file:', t.children.find((c) => c.name === 'FileName')?.props[0] || t.children.find((c) => c.name === 'RelativeFilename')?.props[0]));
videos.forEach((v) => console.log('Video:', v.props[1], 'content:', v.children.find((c) => c.name === 'Content')?.props[0]?.raw || 0));

animStacks.forEach((s) => console.log('AnimStack:', s.props[1], s.props.slice(2).map(String)));
animLayers.forEach((s) => console.log('AnimLayer:', s.props[1]));

// GlobalSettings
const gs = top('GlobalSettings')?.children.find((c) => c.name === 'Properties70');
if (gs) {
  const want = ['UpAxis', 'UpAxisSign', 'FrontAxis', 'FrontAxisSign', 'CoordAxis', 'CoordAxisSign', 'UnitScaleFactor', 'OriginalUnitScaleFactor'];
  gs.children.forEach((p) => { if (want.includes(p.props[0])) console.log('Setting', p.props[0], '=', p.props[4]); });
}
