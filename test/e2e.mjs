import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import puppeteer from 'puppeteer-core';

const PORT = 8099;
const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'test', 'out');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SAMPLE = process.argv[2] || 'D:\\xwechat_files\\D623591498_e98e\\temp\\RWTemp\\2026-12\\b95984d0045607a694c3eeee05046254.jpg';

try { fs.rmSync(OUT, { recursive: true, force: true }); } catch (e) { console.log('清理旧产物跳过:', e.code); }
fs.mkdirSync(OUT, { recursive: true });

// 1. 启动本地静态服务
const srv = spawn(process.execPath, ['fnos/server.cjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', SITE_ROOT: path.join(ROOT, 'dist') },
  stdio: ['ignore', 'pipe', 'pipe']
});
srv.stdout.on('data', d => process.stdout.write('[srv] ' + d));
srv.stderr.on('data', d => process.stderr.write('[srv!] ' + d));

const sleep = ms => new Promise(r => setTimeout(r, ms));
await sleep(1200);

// 2. 手动拉起 Edge（本机 msedge 启动器不写 DevToolsActivePort，puppeteer.launch 会失败）
const DEBUG_PORT = 9341;
const profile = path.join(os.tmpdir(), 'psplit-edge-' + Date.now());
try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { }
const edgeProc = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
  '--window-size=1600,1000', 'about:blank'
], { detached: true, stdio: 'ignore' });
edgeProc.unref();

let browserURL = null;
for (let i = 0; i < 40; i++) {
  await sleep(500);
  try {
    const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
    if (r.ok) { browserURL = `http://127.0.0.1:${DEBUG_PORT}`; break; }
  } catch (e) { /* 等待启动 */ }
}
if (!browserURL) throw new Error('Edge 调试端口未就绪');
console.log('Edge 已就绪:', browserURL);

const browser = await puppeteer.connect({ browserURL, defaultViewport: { width: 1600, height: 1000 } });

const results = [];

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT });

  page.on('console', m => console.log('[console.' + m.type() + ']', m.text()));
  page.on('dialog', async d => { console.log('[dialog]', d.message()); await d.accept(); });
  page.on('pageerror', e => console.log('[pageerror]', e.message));

  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle0' });
  console.log('title:', await page.title());

  // 上传 A3 图片
  const input = await page.$('#fileInput');
  await input.uploadFile(SAMPLE);
  await page.waitForSelector('#canvasWrapper canvas', { timeout: 20000 });
  await sleep(1500);
  console.log('pageInfo:', await page.$eval('#pageInfo', el => el.textContent));
  console.log('colsSelect value:', await page.$eval('#colsSelect', el => el.value));

  // 2. 两栏检查
  let lines2 = await page.$$eval('.split-line.split', els => els.map(e => e.style.left));
  console.log('2栏 split lines:', lines2);
  results.push({ case: '2栏-切割线数量', expect: 1, actual: lines2.length });

  // 3. 切到三栏
  await page.select('#colsSelect', '3');
  await sleep(800);
  let lines3 = await page.$$eval('.split-line.split', els => els.map(e => e.style.left));
  let labels3 = await page.$$eval('.split-line.split', els => els.map(e => e.dataset.label));
  console.log('3栏 split lines:', lines3, 'labels:', labels3);
  results.push({ case: '3栏-切割线数量', expect: 2, actual: lines3.length });
  results.push({ case: '3栏-切割线初始位置', expect: '自动识别约 33-35% / 64-67%', actual: lines3.join(' / ') });
  console.log('exportSummary:', await page.$eval('#exportSummary', el => el.textContent));

  const canvasInfo = await page.evaluate(() => { const c = document.querySelector('#canvasWrapper canvas'); return c ? { w: c.width, h: c.height, n: document.querySelectorAll('#canvasWrapper canvas').length } : null; });
  console.log('canvas:', JSON.stringify(canvasInfo));
  await page.click('#detectSplitsBtn');
  await sleep(900);
  console.log('按钮识别后:', JSON.stringify(await page.$$eval('.split-line.split', els => els.map(e => e.style.left))));
  await page.screenshot({ path: path.join(OUT, 'screen-3col.png') });

  // 4. 拖动第二条切割线，验证夹紧逻辑（拖到最左不应越过第一条）
  const box = await page.$eval('#canvasWrapper', el => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const line2 = await page.$$('.split-line.split');
  const b2 = await line2[1].boundingBox();
  await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 5, b2.y + b2.height / 2, { steps: 12 });
  await page.mouse.up();
  await sleep(500);
  let afterDrag = await page.$$eval('.split-line.split', els => els.map(e => e.style.left));
  console.log('拖动第二条线到最左后:', afterDrag);
  results.push({ case: '切割线互不穿越', expect: '第2条 > 第1条', actual: afterDrag.join(' / ') });

  // 复位到等分，便于导出验证
  await page.select('#colsSelect', '2');
  await sleep(300);
  await page.select('#colsSelect', '3');
  await sleep(500);

  // 5. 导出三栏 PDF
  await page.click('#exportBtn');
  await sleep(9000);

  const pdfs = fs.readdirSync(OUT).filter(f => f.endsWith('.pdf'));
  console.log('导出文件:', pdfs);
  results.push({ case: '导出三栏 PDF', expect: pdfs.length, actual: 1 });

  if (pdfs.length) {
    const buf = fs.readFileSync(path.join(OUT, pdfs[0]));
    const text = buf.toString('latin1');
    const pages = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
    console.log('PDF 页数:', pages, '大小:', buf.length);
    results.push({ case: '三栏输出页数', expect: 3, actual: pages });
  }

  // 6. 两栏回归
  await page.select('#colsSelect', '2');
  await sleep(500);
  await page.click('#exportBtn');
  await sleep(8000);
  const pdfs2 = fs.readdirSync(OUT).filter(f => f.endsWith('.pdf'));
  console.log('两栏导出:', pdfs2);
  if (pdfs2.length) {
    const text = fs.readFileSync(path.join(OUT, pdfs2[0])).toString('latin1');
    const pages = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
    console.log('两栏 PDF 页数:', pages);
    results.push({ case: '两栏回归页数', expect: 2, actual: pages });
  }
  await page.screenshot({ path: path.join(OUT, 'screen-2col.png') });
} finally {
  try { await browser.disconnect(); } catch (e) { }
  srv.kill();
  try { process.kill(edgeProc.pid); } catch (e) { }
  // 清掉测试用的浏览器进程
  spawn('taskkill', ['/F', '/T', '/PID', String(edgeProc.pid)], { stdio: 'ignore' });
}

console.log('\n==== 校验结果 ====');
let fail = 0;
for (const r of results) {
  const ok = String(r.expect) === String(r.actual);
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.case}  期望=${r.expect} 实际=${r.actual}`);
}
console.log(fail === 0 ? '\n全部通过' : `\n${fail} 项未通过`);
