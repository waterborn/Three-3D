// 时间轴 / 插值 / 相机关键帧通用工具（10 秒视频脚本共用）

export const DURATION = 10;
export const TAU = Math.PI * 2;

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const lerp = (a, b, k) => a + (b - a) * k;

// t 在 [a, b] 区间内的归一化进度 0..1
export const seg = (t, a, b) => clamp01((t - a) / (b - a));

export const smoothstep = (x) => {
  const v = clamp01(x);
  return v * v * (3 - 2 * v);
};

export const easeInOutCubic = (x) => {
  x = clamp01(x);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);

export const easeInCubic = (x) => {
  x = clamp01(x);
  return x * x * x;
};

export const easeInQuad = (x) => {
  x = clamp01(x);
  return x * x;
};

export const easeOutQuad = (x) => 1 - (1 - clamp01(x)) * (1 - clamp01(x));

// 归一化区间 + 缓动
export const segEase = (t, a, b, ease = easeInOutCubic) => ease(seg(t, a, b));

// 以 center 为中心、width 为半宽的钟形脉冲（峰值 1）
export const pulse = (t, center, width) => {
  const x = (t - center) / width;
  return Math.exp(-x * x * 3.2);
};

// 相机关键帧采样：keys = [{ t, pos:[x,y,z], look:[x,y,z], fov, ease? }]
export function camKeys(t, keys) {
  if (t <= keys[0].t) return { ...keys[0] };
  const last = keys[keys.length - 1];
  if (t >= last.t) return { ...last };
  let i = 0;
  while (i < keys.length - 2 && t >= keys[i + 1].t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const ease = b.ease || smoothstep;
  const k = ease(seg(t, a.t, b.t));
  const mix3 = (p, q) => [
    lerp(p[0], q[0], k),
    lerp(p[1], q[1], k),
    lerp(p[2], q[2], k),
  ];
  if (!a.pos || !b.pos) return { ...a, ...b, t };
  return {
    pos: mix3(a.pos, b.pos),
    look: mix3(a.look, b.look),
    fov: lerp(a.fov ?? 40, b.fov ?? 40, k),
  };
}
