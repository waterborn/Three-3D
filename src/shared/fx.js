// 场景特效通用工具：渲染器 / 后期辉光 / 棚拍环境 / 发光贴图 / 体积光束 / 星空
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createRenderer({ exposure = 1.05, shadows = false } = {}) {
  const container = document.getElementById('app');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  container.appendChild(renderer.domElement);
  return renderer;
}

export function createComposer(renderer, scene, camera, { strength = 0.8, radius = 0.55, threshold = 0.2 } = {}) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    strength,
    radius,
    threshold
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return { composer, bloom };
}

// 摄影棚式环境反射（RoomEnvironment）
export function studioEnvironment(renderer, scene, intensity = 0.5) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const env = pmrem.fromScene(envScene, 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = intensity;
  pmrem.dispose();
  return env;
}

let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

// 发光光晕 Sprite
export function makeGlowSprite(color = 0x66ccff, size = 1, opacity = 0.8) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(size);
  return sprite;
}

// 地面发光圆斑（贴地平面）
export function makeFloorGlow(color = 0x66ccff, size = 4, opacity = 0.5) {
  const mat = new THREE.MeshBasicMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}

let _blobTex = null;
function shadowBlobTexture() {
  if (_blobTex) return _blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _blobTex = new THREE.CanvasTexture(c);
  return _blobTex;
}

// 贴地柔和投影（伪接触阴影）
export function makeShadowBlob(size = 1.4, opacity = 0.4) {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowBlobTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.008;
  mesh.renderOrder = 1;
  return mesh;
}

// 体积光束：返回一个 pivot（顶点在原点，光束沿 +Z 方向射出，lookAt 目标点即可）
export function createBeam(color = 0x66ccff, { height = 7, radius = 1.2, opacity = 0.5 } = {}) {
  const geo = new THREE.ConeGeometry(radius, height, 30, 1, true);
  geo.translate(0, -height / 2, 0); // 顶点移到 y=0，锥体向 -Y 延伸
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float a = (0.10 + 0.90 * pow(vUv.y, 2.4)) * uOpacity;
        gl_FragColor = vec4(uColor * (0.5 + 0.5 * vUv.y), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2; // 光束改为沿 +Z
  const pivot = new THREE.Group();
  pivot.add(mesh);
  pivot.userData.mat = mat;
  return pivot;
}

// 圆形发光点纹理的星空 / 粒子点云
export function createStarfield({
  count = 3000,
  rMin = 25,
  rMax = 75,
  size = 0.32,
  opacity = 0.9,
  palette = [0xffffff, 0xcfd8ff, 0x9cc8ff, 0xffe2b0],
} = {}) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1;
    const phi = Math.random() * Math.PI * 2;
    const r = rMin + Math.random() * (rMax - rMin);
    const s = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(phi) * s * r;
    pos[i * 3 + 1] = u * r;
    pos[i * 3 + 2] = Math.sin(phi) * s * r;
    c.set(palette[(Math.random() * palette.length) | 0]);
    const dim = 0.45 + Math.random() * 0.55;
    col[i * 3] = c.r * dim;
    col[i * 3 + 1] = c.g * dim;
    col[i * 3 + 2] = c.b * dim;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size,
    map: glowTexture(),
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

// 科幻网格背景材质（透明叠加，可随 uScan 上下扫描）
export function makeGridMaterial({ color = 0x2ab8ff, opacity = 0.7, cellsX = 16, cellsY = 10 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uScan: { value: -1 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uScan;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 f = fract(vUv * vec2(${cellsX}.0, ${cellsY}.0));
        vec2 edge = min(f, 1.0 - f);
        float line = 1.0 - smoothstep(0.0, 0.05, min(edge.x, edge.y));
        float vig = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x)
                  * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.52, vUv.y);
        float scan = 0.0;
        if (uScan >= 0.0) {
          float d = (vUv.y - uScan) * 10.0;
          scan = exp(-d * d);
        }
        float flicker = 0.04 * sin(vUv.y * 55.0 - uTime * 2.2);
        float glow = 0.42 + flicker + scan * 0.7;
        gl_FragColor = vec4(uColor * glow * uOpacity, (line * 0.85 + 0.05 + scan * 0.16) * vig * uOpacity);
      }
    `,
  });
}
