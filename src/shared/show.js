// 统一 10 秒视频播放器：HUD、进度条、淡入淡出、暂停/重播/跳转
import { clamp01, seg, DURATION } from './timeline.js';
import './action-ui.css';

/**
 * @param {object} opts
 * @param {string} opts.title    右上角标题
 * @param {(t:number, dt:number)=>void} opts.render  每帧渲染回调，t ∈ [0, 10)
 * @param {(w:number, h:number)=>void} [opts.resize] 窗口尺寸变化回调
 * @param {boolean} [opts.fade=true] 首尾黑场淡入淡出
 */
export function createShow({ title, render, resize, fade = true, lightUi = false }) {
  if (lightUi) document.body.classList.add('light-ui');
  // HUD
  const hud = document.createElement('div');
  hud.id = 'hud';
  hud.innerHTML = `
    <a class="back-link" href="/index.html">← 返回目录</a>
    <div class="case-title">${title}</div>
    <div class="hint">10s 循环 · 点击画面暂停 / 继续 · R 重播 · ←/→ 快退快进</div>
    <div class="progress"><span id="progress-bar"></span></div>
  `;
  document.body.appendChild(hud);
  const fadeEl = document.createElement('div');
  fadeEl.id = 'fade';
  document.body.appendChild(fadeEl);
  const bar = hud.querySelector('#progress-bar');

  // 支持 ?at=4.2&paused=1 定格到指定时间（便于截图 / 调试）
  const params = new URLSearchParams(location.search);
  let t = parseFloat(params.get('at') ?? '0');
  if (!Number.isFinite(t)) t = 0;
  t = ((t % DURATION) + DURATION) % DURATION;
  let paused = params.get('paused') === '1' || params.get('paused') === 'true';
  // still=1：低帧率重绘模式（每 450ms 重绘一帧），供无头截图 / 软件渲染高面数模型使用
  const still = params.get('still') === '1';
  let last = 0;
  let lastPaint = -1e9;

  function update(dt = 0) {
    render(t, dt);
    if (bar) bar.style.width = `${(t / DURATION) * 100}%`;
    if (fadeEl) {
      const a = fade ? Math.max(1 - seg(t, 0, 0.35), seg(t, 9.65, 10)) : 0;
      fadeEl.style.opacity = clamp01(a).toFixed(3);
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (still) {
      if (now - lastPaint >= 450) {
        lastPaint = now;
        update(0);
      }
    } else {
      if (!paused) t = (t + dt) % DURATION;
      update(dt);
    }
    requestAnimationFrame(frame);
  }

  // 交互
  document.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    paused = !paused;
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      paused = !paused;
    } else if (e.key === 'r' || e.key === 'R') {
      t = 0;
      paused = false;
    } else if (e.code === 'ArrowRight') {
      t = (t + 1) % DURATION;
      update(0);
    } else if (e.code === 'ArrowLeft') {
      t = (t - 1 + DURATION) % DURATION;
      update(0);
    }
  });
  window.addEventListener('resize', () => {
    resize?.(window.innerWidth, window.innerHeight);
    update(0);
  });

  // 调试 / 截图接口
  window.__show = {
    duration: DURATION,
    get time() {
      return t;
    },
    get paused() {
      return paused;
    },
    seek(v) {
      t = ((v % DURATION) + DURATION) % DURATION;
      update(0);
    },
    pause() {
      paused = true;
    },
    play() {
      paused = false;
    },
  };

  last = performance.now();
  requestAnimationFrame(frame);
}
