// 把 pixelfx（patch-gg/pixelfx，MIT，ES module）用到的檔打包成一個普通 script：js/vendor/pixelfx.js（掛 window.PIXELFX）
//   遊戲用 <script src> 載入、可以用 file:// 開，ES module 會被瀏覽器擋，所以不能直接 import
//   node pixelfx_bundle.js            照 js/vendor/pixelfx/src 重新打包
//   node pixelfx_bundle.js <原始碼>   先從 pixelfx 的資料夾抄用到的檔（src/core 全部、FX 列的效果和那類的 _lib.js、LICENSE、NOTICE.md）再打包
//   要加效果：FX 加一行（'類/名'），帶原始碼資料夾跑一次
//   PATCHED：自己改過的檔。重抄時留自己的版本，內容要有 mark（少了＝被原版蓋掉，直接停）
'use strict';
const fs = require('fs');
const path = require('path');

const FX = [
  'impacts/hit-spark', 'impacts/crit-hit', 'impacts/ground-slam', 'impacts/hit-flash', 'impacts/blunt-hit',
  'spawn/poof', 'explosions/implosion', 'lightning/electrified', 'lightning/zap-hit',
  'status/cursed', 'ice/ice-shatter', 'arcane/spell-charge',
];
const PATCHED = { 'fx/impacts/ground-slam.js': 'if (o.wave)' };
const VENDOR = path.join(__dirname, '..', 'js', 'vendor');
const SRC = path.join(VENDOR, 'pixelfx', 'src');

function checkPatched() {
  for (const [f, mark] of Object.entries(PATCHED)) if (!fs.existsSync(path.join(SRC, f)) || !fs.readFileSync(path.join(SRC, f), 'utf8').includes(mark)) throw new Error(`js/vendor/pixelfx/src/${f} 不是自己改過的版本（少了 ${mark}）：從 git 救回來`);
}
checkPatched();

const from = process.argv[2];
if (from) {
  const copy = (rel, base = 'src') => { const to = path.join(VENDOR, 'pixelfx', base === 'src' ? 'src' : '', rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(from, base === 'src' ? 'src' : '', rel), to); };
  const mine = Object.keys(PATCHED).map(f => [f, fs.readFileSync(path.join(SRC, f))]);
  fs.rmSync(path.join(VENDOR, 'pixelfx'), { recursive: true, force: true });
  for (const f of fs.readdirSync(path.join(from, 'src', 'core'))) if (f.endsWith('.js')) copy(`core/${f}`);
  for (const cat of new Set(FX.map(f => f.split('/')[0]))) if (fs.existsSync(path.join(from, 'src', 'fx', cat, '_lib.js'))) copy(`fx/${cat}/_lib.js`);
  for (const f of FX) copy(`fx/${f}.js`);
  for (const [f, buf] of mine) { fs.writeFileSync(path.join(SRC, f), buf); console.log(`${f}：留自己改過的版本，沒有用原始碼那份`); }
  copy('LICENSE', ''); copy('NOTICE.md', '');
}

// 一個檔 → 一個函式（自己的範圍）：import 換成 __r 拿、export 收在最後掛到 __e
function wrap(id) {
  const dir = path.posix.dirname(id), out = [], tail = [];
  const res = p => path.posix.normalize(path.posix.join(dir, p));
  const names = s => s.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(/\s+as\s+/); return [a.trim(), (b || a).trim()]; });
  for (const line of fs.readFileSync(path.join(SRC, id), 'utf8').split(/\r?\n/)) {
    let m;
    if ((m = line.match(/^import\s*\{([^}]*)\}\s*from\s*"([^"]+)";?\s*$/))) out.push(`const { ${names(m[1]).map(([a, b]) => (a === b ? a : `${a}: ${b}`)).join(', ')} } = __r(${JSON.stringify(res(m[2]))});`);
    else if ((m = line.match(/^export\s*\*\s*from\s*"([^"]+)";?\s*$/))) out.push(`Object.assign(__e, __r(${JSON.stringify(res(m[1]))}));`);
    else if ((m = line.match(/^export\s*\{([^}]*)\}\s*from\s*"([^"]+)";?\s*$/))) out.push(`{ const __m = __r(${JSON.stringify(res(m[2]))}); ${names(m[1]).map(([a, b]) => `__e.${b} = __m.${a};`).join(' ')} }`);
    else if ((m = line.match(/^export\s*\{([^}]*)\};?\s*$/))) { for (const [a, b] of names(m[1])) tail.push(`__e.${b} = ${a};`); }
    else if ((m = line.match(/^export\s+(const|let|function|class)\s+([A-Za-z_$][\w$]*)/))) { out.push(line.replace(/^export\s+/, '')); tail.push(`__e.${m[2]} = ${m[2]};`); }
    else if (/^\s*(import|export)\b/.test(line)) throw new Error(`${id}：看不懂的 import/export：${line}`);
    else out.push(line);
  }
  return `__defs[${JSON.stringify(id)}] = function (__e) {\n${out.join('\n')}\n${tail.join('\n')}\n};`;
}

const ids = [];
for (const f of fs.readdirSync(path.join(SRC, 'core')).sort()) if (f.endsWith('.js')) ids.push(`core/${f}`);
for (const cat of fs.readdirSync(path.join(SRC, 'fx')).sort()) for (const f of fs.readdirSync(path.join(SRC, 'fx', cat)).sort()) ids.push(`fx/${cat}/${f}`);
const missing = FX.filter(f => !ids.includes(`fx/${f}.js`));
if (missing.length) throw new Error(`js/vendor/pixelfx/src 沒有：${missing.join('、')}（帶 pixelfx 原始碼資料夾跑一次）`);

const code = `// pixelfx (https://github.com/patch-gg/pixelfx) MIT License，署名見 js/vendor/pixelfx/LICENSE、NOTICE.md
// 自動產生（tests/pixelfx_bundle.js），不要手改：改 js/vendor/pixelfx/src 或重跑腳本
(function () {
'use strict';
const __defs = {}, __done = {}, __busy = {};
function __r(id) {
  if (__done[id]) return __done[id];
  if (__busy[id]) throw new Error('pixelfx: 循環引用 ' + id);
  if (!__defs[id]) throw new Error('pixelfx: 沒有打包 ' + id);
  __busy[id] = 1; const e = {}; __defs[id](e); __done[id] = e; return e;
}
${ids.map(wrap).join('\n')}
const fx = {};
${FX.map(f => `fx[${JSON.stringify(f)}] = __r(${JSON.stringify(`fx/${f}.js`)});`).join('\n')}
(typeof window !== 'undefined' ? window : globalThis).PIXELFX = { core: __r('core/index.js'), fx };
})();
`;
fs.writeFileSync(path.join(VENDOR, 'pixelfx.js'), code);
console.log(`js/vendor/pixelfx.js：${ids.length} 個檔、${FX.length} 個效果、${(code.length / 1024).toFixed(0)} KB`);
