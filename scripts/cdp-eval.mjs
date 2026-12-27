// 调试脚本：加载页面 → 等待 __show → 执行表达式并打印 JSON（CDP）
// 用法：node scripts/cdp-eval.mjs <url> "<js expression (async ok)>" [waitReadyMs]
import { spawn } from 'node:child_process';

const [, , url, expr, waitArg] = process.argv;
const waitMs = parseInt(waitArg || '25000', 10);
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9400 + Math.floor(Math.random() * 400);
const userDir = `C:\\Users\\water\\AppData\\Local\\Temp\\t3d_cdp_${port}`;
const proc = spawn(chrome, [
  '--headless=new', '--enable-unsafe-swiftshader', '--remote-debugging-port=' + port,
  '--user-data-dir=' + userDir, '--window-size=800,500', '--no-first-run', '--disable-extensions', url,
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
try {
  let target = null;
  for (let i = 0; i < 80 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page' && t.url && t.url.includes('localhost'));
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
    else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXC ' + String(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text).slice(0, 500));
    }
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Runtime.enable');
  const t0 = Date.now();
  while (Date.now() - t0 < waitMs) {
    const r = await send('Runtime.evaluate', { expression: '!!window.__show', returnByValue: true });
    if (r.result?.result?.value) break;
    await sleep(350);
  }
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) console.log('ERR', JSON.stringify(r.result.exceptionDetails).slice(0, 800));
  console.log(JSON.stringify(r.result?.result?.value, null, 1));
  if (logs.length) console.log(logs.join('\n'));
} catch (e) {
  console.log('FAIL', String(e && e.stack || e));
} finally {
  try { ws?.close(); } catch {}
  try { proc.kill(); } catch {}
}
