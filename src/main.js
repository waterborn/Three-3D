import * as THREE from 'three';
import './style.css';

// 容器
const container = document.getElementById('app');

// 场景
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1220);

// 相机
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.set(3.2, 2.6, 4.2);
camera.lookAt(-0.6, 0, 0); // 略微偏转，让立方体位于首页目录右侧

// 渲染器
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

// 灯光
scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x1a2340, 1.1));
scene.add(new THREE.AmbientLight(0xffffff, 0.25));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(5, 8, 6);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x35c8ff, 1.2);
rimLight.position.set(-6, -3, -5);
scene.add(rimLight);

// 立方体
const geometry = new THREE.BoxGeometry(1.6, 1.6, 1.6);
const material = new THREE.MeshStandardMaterial({
  color: 0x049ef4,
  metalness: 0.25,
  roughness: 0.3,
});
const cube = new THREE.Mesh(geometry, material);
scene.add(cube);

// 边缘线框，增强立体感
const edges = new THREE.LineSegments(
  new THREE.EdgesGeometry(geometry),
  new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.6 })
);
cube.add(edges);

// 自适应窗口
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 动画循环
const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const delta = clock.getDelta();
  cube.rotation.x += delta * 0.6;
  cube.rotation.y += delta * 0.9;
  renderer.render(scene, camera);
});
