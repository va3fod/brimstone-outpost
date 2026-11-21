// E2E: node tests/e2e.js [url]   (playwright-core + system Chrome)
// Desktop 1280x800, phone landscape 915x412 and portrait 412x915 (touch). With a URL it runs against that URL (e.g. live Pages) without screenshots.
const { chromium } = require('../node_modules/playwright-core');
const path = require('path'), fs = require('fs');
const APP = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8'));
const URL = process.argv[2] || 'file://' + path.join(__dirname, '..', 'index.html');
const SHOOT = !process.argv[2]; const SHOTS = path.join(__dirname, '..', 'shots'); if (SHOOT) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const fails = [], notes = [];
function check(name, cond, extra) { if (cond) pass++; else { fail++; fails.push(name + (extra ? ' :: ' + extra : '')); } console.log((cond ? '  ✓ ' : '  ✗ ') + name + (extra && !cond ? '  [' + extra + ']' : '')); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
async function shot(p, name) { if (SHOOT) await p.screenshot({ path: path.join(SHOTS, name + '.png') }); }
async function newPage(browser, kind, opts = {}) {
  const phone = kind !== 'desktop';
  const vp = kind === 'desktop' ? { width: 1280, height: 800 } : kind === 'landscape' ? { width: 915, height: 412 } : { width: 412, height: 915 };
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: phone ? 2.625 : 1, isMobile: phone, hasTouch: phone, userAgent: opts.ua || (phone ? PHONE_UA : undefined) });
  const p = await ctx.newPage(); const errors = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push(String(e)));
  if (opts.init) await p.addInitScript(opts.init);
  await p.goto(URL); await p.waitForFunction(() => window.__game && __game.state === 'title');
  return { p, ctx, errors };
}
const info = p => p.evaluate(() => __game.info());
async function touch(p, type, points) { if (!p.__cdp) p.__cdp = await p.context().newCDPSession(p); await p.__cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((q, i) => ({ x: q[0], y: q[1], id: q[2] != null ? q[2] : i })) }); }
async function startViaMenu(p, diffIdx, touchMode) {
  if (touchMode) await p.tap('#b-new'); else await p.click('#b-new');
  await p.waitForSelector('#s-diff:not(.hidden)');
  const sel = `#diff-list .btn[data-diff="${diffIdx}"]`; if (touchMode) await p.tap(sel); else await p.click(sel);
  await p.waitForFunction(() => __game.state === 'play');
}
async function fps(p, ms) { await sleep(ms); return p.evaluate(() => ({ fps: __game.fps(), cpu: Math.round(__game.cpu() * 10) / 10, buf: __game.buffer(), scale: Math.round(__game.scale() * 100) / 100 })); }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--enable-gpu-rasterization'] });
  try {
  /* ================= DESKTOP ================= */
  console.log('\n# Desktop 1280x800');
  { const { p, errors } = await newPage(browser, 'desktop');
    check('title screen visible with logo and credit', await p.isVisible('#s-title .logo') && (await p.textContent('#s-title .credit')).includes('Made by Val, VA3FOD'));
    check('continue hidden on first run', !(await p.isVisible('#b-continue')));
    check('in-app browser tip hidden in a normal browser', !(await p.isVisible('#browser-tip')));
    await sleep(800); await shot(p, 'desktop-title');
    const NAME = "Zoran's Doom shooter", LABEL = "based on Val's idea with Grok agent";
    check('page <title> is the new name', (await p.title()) === NAME);
    check('meta description and og:title use the new name', (await p.getAttribute('meta[name=description]', 'content')).startsWith(NAME) && (await p.getAttribute('meta[property="og:title"]', 'content')) === NAME);
    check('title screen shows the name (exact casing) and the label', (await p.innerText('#s-title .logo')).replace(/\s+/g, ' ').trim() === NAME && (await p.textContent('#title-based')).trim() === LABEL && await p.isVisible('#title-based'));
    check('old name is gone from user-facing text', !(await p.evaluate(() => document.body.innerText + document.title)).match(/Brimstone Outpost/i));
    await p.click('#b-help'); check('How to play screen: heading names the game, label shown', (await p.textContent('#help-title')).trim() === 'How to play ' + NAME && (await p.textContent('#s-help')).includes(LABEL) && await p.isVisible('#s-help'));
    const helpTxt = await p.textContent('#s-help'); check('How to play explains goal, desktop and phone controls', /keycards/.test(helpTxt) && /W A S D/.test(helpTxt) && /joystick/.test(helpTxt));
    await shot(p, 'desktop-howtoplay'); await p.click('#s-help [data-back]');
    await p.click('#b-about'); const about = await p.textContent('#s-about');
    check('About heading names the game and shows the label', (await p.textContent('#s-about h2')).trim() === 'About ' + NAME && about.includes(LABEL));
    check('About shows version V1.0', about.includes('Version') && (await p.textContent('#ver')) === APP.VERSION);
    check('About has the tip line and credit, no other email', about.includes('Interac e-Transfer to aschiuta@gmail.com') && about.includes('Made by Val, VA3FOD') && (about.match(/@/g) || []).length === 1);
    await shot(p, 'desktop-about'); await p.click('#s-about [data-back]');
    await p.click('#b-levels'); const lv = await p.$$eval('#level-list .btn', bs => bs.map(b => b.disabled));
    check('level select: level 1 open, 2-5 locked', lv.length === 5 && !lv[0] && lv.slice(1).every(Boolean)); await p.click('#s-levels [data-back]');
    await p.click('#b-options'); await p.uncheck('#o-sound'); check('options: mute persists', (await p.evaluate(() => __game.save().settings.mute)) === true); await p.check('#o-sound'); await p.click('#b-options-back');
    await startViaMenu(p, 1, false);
    check('New Game → Soldier → level 1 starts', (await info(p)).level === 0 && (await p.evaluate(() => __game.save().cur.level)) === 0);
    await sleep(600); await shot(p, 'desktop-level1-start');
    // keyboard movement
    let a = await info(p); await p.keyboard.down('KeyW'); await sleep(500); await p.keyboard.up('KeyW'); let b = await info(p);
    check('W moves forward', b.x - a.x > 1.0, `${a.x.toFixed(2)} → ${b.x.toFixed(2)}`);
    await p.keyboard.down('KeyD'); await sleep(300); await p.keyboard.up('KeyD'); const c = await info(p); check('D strafes right', c.y - b.y > 0.3);
    await p.keyboard.down('ArrowLeft'); await sleep(300); await p.keyboard.up('ArrowLeft'); const d = await info(p); check('Left arrow turns', Math.abs(d.a - c.a) > 0.4);
    await p.mouse.move(640, 400); await p.mouse.down(); await sleep(250); await p.mouse.up(); const e = await info(p);
    check('mouse click fires the sidearm (ammo used)', e.ammo.bullets < 50, String(e.ammo.bullets));
    await p.keyboard.press('Tab'); check('Tab opens the automap', (await info(p)).map === true); await sleep(200); await shot(p, 'desktop-automap'); await p.keyboard.press('Tab'); check('Tab closes the automap', (await info(p)).map === false);
    await p.keyboard.press('Digit1'); await sleep(450); check('1 selects the fist', (await info(p)).weapon === 0); await p.keyboard.press('Digit2'); await sleep(450); check('2 selects the sidearm', (await info(p)).weapon === 1);
    await p.keyboard.press('Digit3'); await sleep(450); check('3 does nothing without the scattergun', (await info(p)).weapon === 1);
    // walk to the door and open it: start (3.5,2.5) door at (7,3) east
    await p.evaluate(() => { const W = __game.world(); W.player.x = 6.4; W.player.y = 3.5; W.player.a = 0; });
    await p.keyboard.press('KeyE'); await sleep(700); check('E opens the door in front', (await info(p)).doors[0] > 0.9);
    await p.keyboard.down('KeyW'); await sleep(450); await p.keyboard.up('KeyW'); check('walk through the open door', (await info(p)).x > 7.5);
    await p.keyboard.press('Escape'); check('pause help heading names the game', (await p.textContent('#s-pause .help-h')).trim() === "How to play Zoran's Doom shooter"); check('Esc pauses', (await p.evaluate(() => __game.state)) === 'paused' && await p.isVisible('#s-pause')); await shot(p, 'desktop-pause');
    await p.click('#b-resume'); check('Resume returns to play', (await p.evaluate(() => __game.state)) === 'play');
    // visibility auto-pause
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    check('hiding the tab auto-pauses', (await p.evaluate(() => __game.state)) === 'paused');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); }); await p.click('#b-resume');
    // death and retry
    await p.evaluate(() => { const W = __game.world(); const { damagePlayer } = window.BO; damagePlayer(W, 999); });
    await p.waitForSelector('#s-dead:not(.hidden)', { timeout: 5000 }); check('death screen appears', true); await shot(p, 'desktop-dead');
    await p.keyboard.press('Enter'); await sleep(200); const rr = await info(p); check('Enter restarts the level at full health', rr.hp === 100 && rr.level === 0 && !rr.dead);
    // real-time autopilot for fps
    await p.evaluate(() => { __game.cheats({ god: true, ammo: true }); __game.autopilot(true); });
    const f1 = await fps(p, 4000); notes.push(`desktop 1280x800 fps ${f1.fps}, cpu ${f1.cpu} ms/frame, buffer ${f1.buf.join('x')}`); check('desktop fps ≥ 50 in headless', f1.fps >= 50, JSON.stringify(f1));
    await shot(p, 'desktop-action-l1');
    // full playthrough through the UI: each level then the stats screen then Next
    let ok = true;
    for (let lvl = 0; lvl < 5; lvl++) {
      const cur = await info(p); if (cur.level !== lvl) { ok = false; break; }
      if (lvl > 0) { await sleep(1800); await shot(p, `desktop-level${lvl + 1}`); }
      const r = await p.evaluate(() => __game.fastForward(300)); if (!r || !r.done) { ok = false; console.log('level', lvl, r); break; }
      if (lvl < 4) { await p.waitForSelector('#s-done:not(.hidden)'); if (lvl === 0) await shot(p, 'desktop-stats'); const st = await p.textContent('#done-stats'); check(`level ${lvl + 1} stats screen shows kills/items/secrets/time`, /Kills/.test(st) && /Items/.test(st) && /Secrets/.test(st) && /Time/.test(st)); await p.click('#b-next'); await p.waitForFunction(() => __game.state === 'play'); }
      else { await p.waitForSelector('#s-victory:not(.hidden)'); await shot(p, 'desktop-victory'); const vt = await p.textContent('#s-victory'); check("victory text names Zoran's Doom shooter and keeps the credit", vt.includes("You beat Zoran's Doom shooter") && vt.includes('Made by Val, VA3FOD')); }
    }
    check('autopilot played all 5 levels through the real UI to the victory screen', ok);
    const sv = await p.evaluate(() => __game.save()); check('progress saved: all levels unlocked, best times recorded', sv.unlocked === 4 && Object.keys(sv.best).length === 5 && sv.cur === null);
    await p.click('#b-vic-title'); await p.click('#b-levels'); check('all levels selectable after finishing', (await p.$$eval('#level-list .btn', bs => bs.filter(b => !b.disabled).length)) === 5);
    // start each level from level select, render, no errors
    for (let lvl = 0; lvl < 5; lvl++) {
      if (lvl > 0) { await p.evaluate(() => { document.querySelector('#s-pause #b-quit').click(); }); await p.click('#b-levels'); }
      await p.click(`#level-list .btn[data-level="${lvl}"]`); await p.click('#diff-list .btn[data-diff="2"]'); await p.waitForFunction(() => __game.state === 'play');
      await sleep(400); const i2 = await info(p); check(`level ${lvl + 1} starts from level select with the standard kit`, i2.level === lvl && i2.hp === 100 && (lvl < 1 || i2.ammo.shells > 0));
      await p.keyboard.press('Escape');
    }
    await p.click('#b-quit');
    // corrupt save
    await p.evaluate(k => localStorage.setItem(k, '{{{garbage'), APP.SAVE_KEY); await p.reload(); await p.waitForFunction(() => window.__game && __game.state === 'title');
    check('corrupt save: game still starts, warns, and keeps a backup', await p.isVisible('#toast') && (await p.evaluate(k => localStorage.getItem(k + '_corrupt'), APP.SAVE_KEY)) === '{{{garbage');
    await startViaMenu(p, 0, false); check('fresh game after corrupt save', (await info(p)).level === 0);
    check('desktop: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    check('desktop: no runtime errors in the game loop', (await p.evaluate(() => __game.lastErr())) === null);
    await p.context().close(); }

  /* ================= PHONE LANDSCAPE ================= */
  console.log('\n# Phone landscape 915x412 (touch)');
  { const { p, errors } = await newPage(browser, 'landscape');
    check('touch device detected', await p.evaluate(() => __game.touch()));
    await shot(p, 'phone-landscape-title');
    check('phone landscape: title name and label visible, logo fits the screen', await p.isVisible('#title-based') && (await p.evaluate(() => { const r = document.querySelector('#s-title .logo').getBoundingClientRect(); return r.width <= innerWidth && r.left >= 0; })));
    await p.tap('#b-help'); check('phone: How to play opens', (await p.textContent('#help-title')).includes("Zoran's Doom shooter")); await shot(p, 'phone-landscape-howtoplay'); await p.tap('#s-help [data-back]');
    await startViaMenu(p, 1, true);
    check('touch controls visible in play', await p.isVisible('#t-fire') && await p.isVisible('#t-use') && await p.isVisible('#t-wpn'));
    check('no rotate hint in landscape', !(await p.isVisible('#rotate-hint')));
    // joystick drag forward
    const a = await info(p);
    await touch(p, 'touchStart', [[120, 280, 1]]); for (let k = 1; k <= 6; k++) { await touch(p, 'touchMove', [[120, 280 - k * 10, 1]]); await sleep(30); }
    await sleep(500); await touch(p, 'touchEnd', []); await sleep(200);
    const b = await info(p); check('left-thumb joystick moves the player forward', b.x - a.x > 0.8, `${a.x.toFixed(2)} → ${b.x.toFixed(2)}`);
    // look drag on right side
    await touch(p, 'touchStart', [[600, 200, 2]]); for (let k = 1; k <= 8; k++) { await touch(p, 'touchMove', [[600 + k * 12, 200, 2]]); await sleep(20); } await touch(p, 'touchEnd', []); await sleep(100);
    const c = await info(p); check('right-side drag turns the view', Math.abs(c.a - b.a) > 0.3, `${b.a.toFixed(2)} → ${c.a.toFixed(2)}`);
    // two fingers at once: move + look
    await touch(p, 'touchStart', [[120, 280, 3], [600, 200, 4]]); for (let k = 1; k <= 5; k++) { await touch(p, 'touchMove', [[120, 280 - k * 10, 3], [600 + k * 10, 200, 4]]); await sleep(30); } await sleep(300); await touch(p, 'touchEnd', []);
    const c2 = await info(p); check('multi-touch: move and turn at the same time', Math.hypot(c2.x - c.x, c2.y - c.y) > 0.4 && Math.abs(c2.a - c.a) > 0.2);
    const ammo0 = (await info(p)).ammo.bullets; await p.tap('#t-fire'); await sleep(150); check('FIRE button shoots', (await info(p)).ammo.bullets < ammo0);
    await p.evaluate(() => { const W = __game.world(); W.player.x = 6.4; W.player.y = 3.5; W.player.a = 0; });
    await p.tap('#t-use'); await sleep(700); check('USE button opens the door', (await info(p)).doors[0] > 0.9);
    await p.evaluate(() => { const W = __game.world(); W.player.owned[2] = true; W.player.ammo.shells = 10; });
    const w0 = (await info(p)).weapon; await p.tap('#t-wpn'); await sleep(450); check('WPN button cycles weapons', (await info(p)).weapon !== w0);
    await p.tap('#t-map'); check('MAP button toggles the automap', (await info(p)).map === true); await shot(p, 'phone-landscape-automap'); await p.tap('#t-map');
    await p.evaluate(() => { __game.cheats({ god: true, ammo: true }); __game.autopilot(true); });
    const f = await fps(p, 4000); notes.push(`phone landscape 915x412 @2.6x DPR fps ${f.fps}, cpu ${f.cpu} ms, buffer ${f.buf.join('x')} (scale ${f.scale})`); check('phone landscape fps ≥ 50 in headless', f.fps >= 50, JSON.stringify(f));
    await shot(p, 'phone-landscape-play');
    await p.evaluate(() => { __game.autopilot(false); __game.start(2, 1); __game.cheats({ god: true, ammo: true }); __game.autopilot(true); }); await sleep(5000); await shot(p, 'phone-landscape-foundry');
    await p.evaluate(() => { __game.start(4, 1); __game.cheats({ god: true, ammo: true }); __game.autopilot(true); }); await sleep(7000); await shot(p, 'phone-landscape-core');
    // throttled CPU to imitate a slower phone: adaptive resolution should step in
    const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 10 });
    const before = await p.evaluate(() => __game.scale()); const ft = await fps(p, 6000); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    notes.push(`phone landscape with 10x CPU throttle: fps ${ft.fps}, cpu ${ft.cpu} ms, render scale ${before.toFixed(2)} → ${ft.scale}`);
    check('adaptive resolution lowers render scale under CPU throttle (or keeps 50+ fps)', ft.scale < before || ft.fps >= 50, JSON.stringify(ft));
    await p.tap('#t-pause'); check('pause button pauses', (await p.evaluate(() => __game.state)) === 'paused'); await shot(p, 'phone-landscape-pause');
    await p.tap('#b-resume'); check('resume by tap', (await p.evaluate(() => __game.state)) === 'play');
    // orientation change mid-game
    await p.setViewportSize({ width: 412, height: 915 }); await sleep(400);
    check('rotating to portrait shows the rotate hint and keeps playing', await p.isVisible('#rotate-hint') && (await p.evaluate(() => __game.state)) === 'play');
    await p.setViewportSize({ width: 915, height: 412 }); await sleep(400); check('back to landscape hides the hint', !(await p.isVisible('#rotate-hint')));
    const scroll = await p.evaluate(() => { window.scrollTo(0, 500); return window.scrollY; }); check('page does not scroll during play', scroll === 0);
    check('viewport blocks pinch zoom', (await p.getAttribute('meta[name=viewport]', 'content')).includes('user-scalable=no'));
    check('phone landscape: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    check('phone landscape: no loop errors', (await p.evaluate(() => __game.lastErr())) === null);
    await p.context().close(); }

  /* ================= PHONE PORTRAIT ================= */
  console.log('\n# Phone portrait 412x915 (touch)');
  { const { p, errors } = await newPage(browser, 'portrait');
    await shot(p, 'phone-portrait-title');
    await startViaMenu(p, 0, true);
    check('portrait shows the rotate hint', await p.isVisible('#rotate-hint'));
    const a = await info(p); await touch(p, 'touchStart', [[80, 500, 1]]); for (let k = 1; k <= 6; k++) { await touch(p, 'touchMove', [[80, 500 - k * 10, 1]]); await sleep(30); } await sleep(400); await touch(p, 'touchEnd', []);
    check('portrait joystick moves', (await info(p)).x - a.x > 0.5);
    await p.evaluate(() => { __game.cheats({ god: true, ammo: true }); __game.autopilot(true); });
    const f = await fps(p, 3500); notes.push(`phone portrait 412x915 fps ${f.fps}, cpu ${f.cpu} ms, buffer ${f.buf.join('x')}`); check('portrait fps ≥ 50', f.fps >= 50, JSON.stringify(f));
    await shot(p, 'phone-portrait-play');
    check('phone portrait: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await p.context().close(); }

  /* ================= IN-APP BROWSER ================= */
  console.log('\n# In-app browser (WhatsApp UA)');
  { const { p, errors } = await newPage(browser, 'portrait', { ua: PHONE_UA + ' WhatsApp/2.24.1' });
    check('WhatsApp in-app browser shows the open-in-browser tip', await p.isVisible('#browser-tip'));
    await shot(p, 'phone-whatsapp-tip');
    await p.tap('#browser-tip-close'); check('tip can be dismissed', !(await p.isVisible('#browser-tip')));
    check('in-app: no console errors', errors.length === 0, errors.join(' | '));
    await p.context().close(); }
  } catch (err) { fail++; fails.push('EXCEPTION ' + (err && err.stack || err)); console.log(err); }
  await browser.close();
  console.log('\n' + notes.map(n => '  · ' + n).join('\n'));
  console.log(`\nE2E: ${pass} passed, ${fail} failed`); if (fails.length) console.log('Failures:\n - ' + fails.join('\n - '));
  fs.writeFileSync(path.join(__dirname, '..', SHOOT ? 'e2e_results.json' : 'e2e_live_results.json'), JSON.stringify({ url: URL, pass, fail, fails, notes, at: new Date().toISOString() }, null, 2));
  process.exit(fail ? 1 : 0);
})();
