// node build.js  -> index.html + Zorans_Doom_Shooter_V<x>.html (identical single self-contained files)
const fs = require('fs'), path = require('path');
const S = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
global.window = undefined;
const GAME_NAME = "Zoran's Doom shooter";
const FILE_BASE = 'Zorans_Doom_Shooter';
const LABEL = "based on Val's idea with Grok agent";
const VERSION = /const VERSION = '([^']+)'/.exec(S('engine.js'))[1];
const js = ['levels.js', 'engine.js', 'textures.js', 'sprites.js', 'render.js', 'audio.js', 'game.js'].map(f => `/* ---- ${f} ---- */\n` + S(f)).join('\n');
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#1a0804">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="description" content="${GAME_NAME}: an original retro first-person shooter for phone and desktop. All art and sound generated in code.">
<title>${GAME_NAME}</title>
<meta property="og:title" content="${GAME_NAME}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#2a0804"/><path d="M32 6c6 12 18 16 14 32-2 8-8 14-14 14s-12-6-14-14c-2-8 2-12 6-16 0 6 2 9 5 10-2-10 1-18 3-26z" fill="#ff7a1a"/><path d="M32 30c3 6 8 8 6 14-1 4-3 6-6 6s-5-2-6-6c-1-5 3-8 6-14z" fill="#ffe36a"/></svg>')}">
<style>
${S('style.css')}
</style>
</head>
<body>
${S('body.html').split('{{NAME}}').join(GAME_NAME).split('{{LABEL}}').join(LABEL)}
<script>
${js}
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
const out = `${FILE_BASE}_${VERSION}.html`;
fs.writeFileSync(path.join(__dirname, out), html);
fs.writeFileSync(path.join(__dirname, 'app.json'), JSON.stringify({ VERSION, NAME: GAME_NAME, LABEL, FILE: out, SAVE_KEY: 'brimstoneOutpostV1' }, null, 2));
console.log('built', out, html.length, 'bytes');
