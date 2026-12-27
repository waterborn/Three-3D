// 调试脚本：同一场景按多个时间点截图（CDP 实机等待；配合 ?still=1 低频重绘）
// 用法：node scripts/shots.mjs <url> <namePrefix> <timesCsv> [outDir]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [, , url, namePrefix, timesCsv, outDirArg] = process.argv;
const times = (timesCsv || '1').split(',').map(Number);
const outDir = outDirArg || 'C:\\Users\\water\\AppData\\Local\\Temp\\t3d_shots';
fs.mkdirSync(outDir, { recursive: true });
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9400 + Math.floor(Math.random() * 400);
const userDir = `C:\\Users\\water\\AppData\\Local\\Temp\\t3d_cdp_${port}`;
const proc = spawn(chrome, [
  '--headless=new', '--hide-scrollbars', '--enable-unsafe-swiftshader',
  '--remote-debugging-port=' + port, '--user-data-dir=' + userDir,
  '--window-size=' + (process.env.WIN_SIZE || '1000,620'), '--no-first-run', '--disable-extensions',
  url,
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws;
try {
  let target = null;
  for (let i = 0; i < 80 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page' && t.url && /localhost|127\.0\.0\.1/.test(t.url));
    } catch {}
    if (!target) await sleep(250);
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const logs = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      if (['error', 'warning', 'assert'].includes(msg.params.type)) logs.push(`[${msg.params.type}] ${text.slice(0, 500)}`);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      logs.push('[exception] ' + String(d.exception?.description || d.text).slice(0, 700));
    }
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');

  const t0 = Date.now();
  let ready = false;
  while (Date.now() - t0 < 25000) {
    const r = await send('Runtime.evaluate', { expression: '!!window.__show', returnByValue: true });
    if (r.result?.result?.value) { ready = true; break; }
    await sleep(400);
  }
  if (!ready) {
    console.log(namePrefix, 'NOT_READY', logs.join(' || '));
  } else {
    const loadMs = Date.now() - t0;
    for (const tt of times) {
      await send('Runtime.evaluate', { expression: `window.__show.seek(${tt})`, returnByValue: true });
      await sleep(parseInt(process.env.EXTRA_WAIT || '1300', 10));
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      const file = path.join(outDir, `${namePrefix}_t${String(tt).replace('.', '')}.jpg`);
      if (shot.result?.data) fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
    }
    console.log(namePrefix, 'OK loadMs:', loadMs, 'shots:', times.length, 'logs:', logs.length ? logs.slice(0, 4).join(' || ') : 'none');
  }
} catch (e) {
  console.log(namePrefix, 'FAIL', String(e && e.stack || e));
} finally {
  try { ws?.close(); } catch {}
  try { proc.kill(); } catch {}
}
