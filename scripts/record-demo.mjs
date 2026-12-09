// Records konekt-demo.mp4: a vertical product demo of the real app running in ?demo=1 (sample data, no network).
//
//   node scripts/record-demo.mjs
//
// Needs (not saved to package.json, so Vercel installs stay light):
//   npm install --no-save playwright ffmpeg-static
// The browser is the installed Microsoft Edge. Starts `vite` on :5173 unless something already serves it.
//
// Frames are full-resolution screenshots taken back to back at 2x device resolution (780x1688, exactly the 390x844
// viewport doubled, so the app fills the whole frame), timed against one clock and encoded to H.264 by ffmpeg.
// Playwright's recordVideo and the browser screencast both stay at 1x, which makes Hebrew text soft on a phone.

import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(root, 'demo-raw');
const OUT = join(root, 'konekt-demo.mp4');
const URL = 'http://localhost:5173/?demo=1';
const TOTAL_S = 67;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- dev server
async function serving() {
  try {
    return (await fetch('http://localhost:5173/')).ok;
  } catch {
    return false;
  }
}
let server = null;
async function startServer() {
  if (await serving()) return console.log('dev server already running on :5173');
  console.log('starting vite …');
  server = spawn('npm', ['run', 'dev', '--', '--port', '5173', '--strictPort'], { cwd: root, shell: true, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    if (await serving()) return console.log('vite is up');
    await sleep(500);
  }
  throw new Error('vite did not start');
}
function stopServer() {
  if (server?.pid) spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); // only the dev server we started
}

// ---------------------------------------------------------------- on-screen finger (the OS cursor is not recorded)
const FINGER = `
  (() => {
    if (document.getElementById('demo-finger')) return;
    const s = document.createElement('style');
    s.textContent = '#demo-finger{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;z-index:10000;pointer-events:none;' +
      'background:rgba(255,255,255,.55);border:2px solid rgba(2,132,199,.9);box-shadow:0 2px 10px rgba(15,23,42,.35);transform:translate(195px,640px);opacity:0;' +
      'transition:transform .6s cubic-bezier(.4,0,.2,1),opacity .3s}' +
      '.demo-ripple{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;z-index:10000;pointer-events:none;border:3px solid rgba(2,132,199,.85);' +
      'animation:demoRipple .6s ease-out forwards}@keyframes demoRipple{from{transform:scale(.6);opacity:1}to{transform:scale(2.2);opacity:0}}';
    document.head.appendChild(s);
    const f = document.createElement('div');
    f.id = 'demo-finger';
    document.body.appendChild(f);
    window.__finger = (x, y) => { f.style.opacity = '1'; f.style.transform = 'translate(' + x + 'px,' + y + 'px)'; };
    window.__ripple = (x, y) => {
      const r = document.createElement('div');
      r.className = 'demo-ripple'; r.style.left = x + 'px'; r.style.top = y + 'px';
      document.body.appendChild(r); setTimeout(() => r.remove(), 700);
    };
  })();
`;

// ---------------------------------------------------------------- recording
async function record() {
  rmSync(RAW, { recursive: true, force: true });
  mkdirSync(RAW, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    return await run(browser);
  } finally {
    await browser.close().catch(() => undefined);
  }
}

async function run(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    permissions: ['geolocation', 'notifications'],
    geolocation: { latitude: 32.1133, longitude: 34.8044, accuracy: 15 }, // Tel Aviv University
  });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('konekt-privacy-ack-v1', '1'); // the first-run notice is out of scope for the pitch
      localStorage.setItem('konekt_install_dismissed', String(Date.now()));
    } catch { /* noop */ }
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.warn('page error:', e.message));

  // ---- capture: full-resolution screenshots (clip scale 2 = 780x1688), three lanes in parallel (~30+ fps), each stamped with its time
  const cdp = await context.newCDPSession(page);
  const frames = []; // { t (ms, wall clock), file }
  const clip = { x: 0, y: 0, width: 390, height: 844, scale: 2 };
  let capturing = true;
  let n = 0;
  const lane = async () => {
    while (capturing) {
      const before = Date.now();
      try {
        const shot = await Promise.race([
          cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, fromSurface: true, clip }),
          sleep(4000).then(() => { throw new Error('capture timeout'); }),
        ]);
        const file = join(RAW, `f${String(n++).padStart(6, '0')}.jpg`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        frames.push({ t: (before + Date.now()) / 2, file });
      } catch {
        if (capturing) await sleep(30);
      }
    }
  };
  const loop = Promise.all([lane(), lane(), lane()]);

  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.__setDemoCaption === 'function');
  await page.evaluate(FINGER);
  await page.getByText('נועה').first().waitFor({ timeout: 20000 }); // the radar found people
  await sleep(700);

  // ---- timeline helpers: everything is pinned to seconds on one clock
  const t0 = Date.now();
  const at = async (s) => {
    const wait = t0 + s * 1000 - Date.now();
    if (wait > 0) await sleep(wait);
  };
  const caption = (title, sub) => {
    console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${title}`);
    return page.evaluate(([a, b]) => window.__setDemoCaption(a, b), [title, sub]);
  };
  const center = async (locator) => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error('no box for ' + locator);
    return [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
  };
  const tap = async (locator) => {
    const [x, y] = await center(locator);
    await page.evaluate(([px, py]) => window.__finger(px, py), [x, y]);
    await sleep(650); // the finger glides there
    await page.evaluate(([px, py]) => window.__ripple(px, py), [x, y]);
    await page.mouse.click(x, y);
  };
  const glideTo = async (locator, ms = 900) => {
    const box = await locator.boundingBox();
    if (!box) return;
    await page.evaluate(([px, py]) => window.__finger(px, py), [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)]);
    await sleep(ms);
  };
  const scrollBy = (dy) => page.evaluate((d) => window.scrollBy({ top: d, behavior: 'smooth' }), dy);
  const backdrop = () => page.mouse.click(195, 30); // tapping the dimmed area closes a sheet
  const dialog = page.locator('[role=dialog]');
  const nav = (label) => page.locator('nav').getByText(label, { exact: true });

  // ---- Scene 1 (0-9s): the radar, and typing the live status
  await caption('1. גלו מי סביבכם בקמפוס בזמן אמת', 'רדיוס 400 מ׳ · סטודנטים גלויים ופעילים בלבד');
  await at(1.4);
  await tap(page.locator('#intent-input'));
  await at(2.3);
  await page.keyboard.type('מחפש שותף טכנולוגי למיזם', { delay: 85 });
  await at(4.9);
  await tap(page.getByRole('button', { name: 'שמור', exact: true }));
  await at(6.6);
  await scrollBy(260);
  await at(8.3);
  await scrollBy(-260);

  // ---- Scene 2 (9-15s): context before approaching
  await at(9);
  await caption('2. יודעים בדיוק על מה לדבר לפני שניגשים', 'תחומי עניין וסטטוס חי ("מה הקטע שלך כרגע?")');
  await at(9.6);
  await tap(page.locator('li', { hasText: 'נועה' }).locator('button').first());
  await dialog.waitFor();
  await at(12);
  await glideTo(dialog.getByText('Full-Stack').first(), 1000);
  await at(13.6);
  await glideTo(dialog.getByText('מחפשת שותפים להאקתון הקרוב').first(), 1000);

  // ---- Scene 3 (15-21s): the LinkedIn link stays hidden behind a request
  await at(15);
  await caption('3. פרטיות מלאה — לינקדאין נחשף רק באישור הדדי', 'בלי ספאם ובלי חשיפת פרטים ללא הסכמה');
  await at(16);
  await tap(dialog.locator('button', { hasText: 'LinkedIn' }).first());
  await dialog.getByText('ממתין').first().waitFor({ timeout: 5000 });

  // ---- Scene 4 (21-29s): a 1-on-1 chat request with an icebreaker
  await at(21);
  await caption('4. פותחים שיחה עם משפט פתיחה', 'בקשת צ׳אט עם הודעה ראשונה — הצד השני מחליט, ו-24 שעות בלבד');
  await at(21.8);
  await tap(dialog.getByRole('button', { name: 'בקשת צ׳אט' }));
  await dialog.locator('textarea').waitFor();
  await at(23);
  await page.keyboard.type('היי! ראיתי שאת ב-AI, בא לך קפה בפקולטה?', { delay: 62 });
  await at(26);
  await tap(dialog.getByRole('button', { name: 'שליחת בקשת צ׳אט' }));
  await at(28.3);
  await backdrop();
  await dialog.waitFor({ state: 'detached' });

  // ---- Scene 5 (29-41s): an incoming request, and the mutual approval
  await at(29.2);
  await caption('5. אישור הדדי בלחיצה — והקשר המקצועי פתוח', 'אישור ושיתוף דו-כיווני תוך שניות');
  await at(29.6);
  await page.evaluate(() => window.__demoIncoming()); // Noa asks for Alon's LinkedIn: the badge appears
  await at(31.4);
  await tap(nav('בקשות'));
  await page.getByRole('button', { name: /אשר ושתף גם את שלי/ }).waitFor();
  await at(34);
  await tap(page.getByRole('button', { name: /אשר ושתף גם את שלי/ }));
  await at(36.2);
  await tap(page.getByText('חיבורים פעילים', { exact: true }).first());
  await at(38.6);
  await tap(nav('סביבי'));
  await page.locator('a[href*="noa-levy-tau"]').first().waitFor();

  // ---- Scene 6 (41-50s): the chat opens
  await at(41.6);
  await caption('6. שיחה אישית שנמחקת אחרי 24 שעות', 'הצ׳אט נפתח רק אחרי אישור, בלי ספאם');
  await at(42);
  await page.evaluate(() => window.__demoChatAccepted()); // Noa approved the chat request and answered
  await at(43.6);
  await tap(nav('צ׳אטים'));
  await at(45.2);
  await tap(page.locator('main').getByText('נועה').first());
  await page.locator('p', { hasText: 'ב-4 בקפה של הפקולטה' }).first().waitFor();
  await at(49.2);
  await page.evaluate(() => history.back()); // the chat closes like the phone's back button would

  // ---- Scene 7 (50-60s): rooms and the QR invite (kept open > 4 s)
  await at(50.3);
  await caption('7. חדרי הרצאות, כנסים והאקתונים בלחיצה', 'סורקים ברקוד QR וכל המשתתפים בחדר מחוברים');
  await at(50.8);
  await tap(page.getByText('קבוצות וחדרים').first());
  await at(52.2);
  await tap(page.getByText('מועדון יזמות ת״א').first());
  await page.getByText('הזמנה / QR').first().waitFor();
  await at(53.6);
  await page.evaluate(() => {
    const room = '00000000-0000-4000-8000-000000000100';
    const m = (k, content, kind) => ({ id: '00000000-0000-4000-8000-0000000009' + k, group_id: room, sender_id: '00000000-0000-4000-8000-000000000025', content, kind, poll_id: null, created_at: new Date().toISOString() });
    window.__demoEmit('group_messages', 'INSERT', m(10, 'תמר כאן: מעצבת מוצר, אשמח להצטרף לצוות מוקדם 🙌', 'text'));
    setTimeout(() => window.__demoEmit('group_messages', 'INSERT', m(11, 'שיתף/ה את ה-LinkedIn', 'linkedin')), 800);
  });
  await at(55.4);
  await tap(page.getByText('הזמנה / QR').first());
  await dialog.locator('svg').first().waitFor();
  await at(60.9); // the QR stays on screen for about 5 seconds

  // ---- Scene 8 (60-66s): closing, back on the radar
  await caption('KONEKT — הופכים נוכחות פיזית בקמפוס לנטוורקינג אמיתי', 'פשוט · פרטי · מבוסס מיקום');
  await backdrop();
  await at(61.4);
  await page.evaluate(() => history.back());
  await at(61.8);
  await tap(nav('סביבי'));
  await page.evaluate(() => window.scrollTo({ top: 0 }));
  await page.evaluate(() => window.__finger(195, 790));
  await at(TOTAL_S + 0.6);

  capturing = false;
  await Promise.race([loop, sleep(6000)]);
  await context.close();
  frames.sort((a, b) => a.t - b.t); // lanes finish out of order
  return { frames, t0 };
}

// ---------------------------------------------------------------- export
function toMp4({ frames, t0 }) {
  const ffmpeg = require('ffmpeg-static');
  if (!ffmpeg || !existsSync(ffmpeg)) throw new Error('ffmpeg-static binary missing: npm install --no-save ffmpeg-static');
  const end = t0 + TOTAL_S * 1000;
  let first = frames.findLastIndex((f) => f.t <= t0);
  if (first < 0) first = 0;
  const list = [];
  for (let i = first; i < frames.length; i++) {
    const start = Math.max(frames[i].t, t0);
    const stop = Math.min(frames[i + 1]?.t ?? end, end);
    if (start >= end) break;
    if (stop - start <= 0) continue;
    list.push({ file: frames[i].file, dur: (stop - start) / 1000 });
  }
  const esc = (p) => p.replace(/\\/g, '/').replace(/'/g, "'\\''");
  const text = list.map((e) => `file '${esc(e.file)}'\nduration ${e.dur.toFixed(4)}`).join('\n') + `\nfile '${esc(list[list.length - 1].file)}'\n`;
  const listFile = join(RAW, 'frames.txt');
  writeFileSync(listFile, text);
  console.log(`${frames.length} frames captured, ${list.length} used`);

  rmSync(OUT, { force: true });
  const r = spawnSync(
    ffmpeg,
    ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-t', String(TOTAL_S), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-movflags', '+faststart', '-an', OUT],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) throw new Error('ffmpeg failed');
  const probe = spawnSync(ffmpeg, ['-i', OUT], { encoding: 'utf8' });
  const dur = /Duration: (\d+:\d+:\d+\.\d+)/.exec(probe.stderr ?? '')?.[1];
  const dim = /, (\d{3,4}x\d{3,4})/.exec(probe.stderr ?? '')?.[1];
  console.log(`\nwrote ${OUT}\n  duration ${dur}  size ${dim}  ${(statSync(OUT).size / 1e6).toFixed(1)} MB`);
}

try {
  await startServer();
  toMp4(await record());
} finally {
  stopServer();
  try {
    rmSync(RAW, { recursive: true, force: true });
  } catch {
    console.warn('could not remove', RAW);
  }
}
