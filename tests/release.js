'use strict';
// 上傳前檢查（從 space_rogue 的 release.js 簡化來的）：只印摘要，失敗才印細節
//   node release.js          只檢查（不提交、不上傳）
//   node release.js --push   全部通過才推上 GitHub（yang8629/card_rogue）
// 檢查項目：模擬層的測試、要上傳的內容沒有私人資訊（檔案、提交訊息、提交者）、提交訊息沒有 Claude 署名
//   會開 Chrome、要網路的（shot.mjs、coop*.mjs）太慢，不在這裡跑：改到畫面或連線時自己跑
const fs = require('fs');
const path = require('path');
const { spawnSync, spawn } = require('child_process');

const REPO = path.join(__dirname, '..');
const push = process.argv.includes('--push');
const LOG = path.join(__dirname, 'out', 'release_last.log');
fs.mkdirSync(path.dirname(LOG), { recursive: true });
fs.writeFileSync(LOG, `release.js ${process.argv.slice(2).join(' ')}　${new Date().toLocaleString()}\n`);
let fails = 0;
const ok = (c, msg, detail = '') => {
  console.log(`${c ? 'ok  ' : 'FAIL'} ${msg}`);
  fs.appendFileSync(LOG, `${c ? 'ok  ' : 'FAIL'} ${msg}\n`);
  if (!c) {
    fails++;
    if (detail) { console.log(String(detail).trim().split('\n').slice(-15).map(l => '       ' + l).join('\n')); fs.appendFileSync(LOG, String(detail) + '\n'); }
  }
};
// git：環境變數 GIT；Windows 預設 Program Files 裡的（有的電腦不在 PATH）
const GIT = process.env.GIT || (() => {
  const win = process.platform === 'win32' && path.join(process.env.ProgramFiles || '', 'Git', 'cmd', 'git.exe');
  return win && fs.existsSync(win) ? win : 'git';
})();
const git = (...a) => {
  const r = spawnSync(GIT, a, { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${a.join(' ')}：${r.stderr}`);
  return r.stdout;
};

// ---- 1. 測試（只跑模擬層的，約 1 分多） ----
const TESTS = [['systems.js'], ['cards.js'], ['tomb.js'], ['meta.js'], ['hut.js'], ['ult.js'], ['alt.js'], ['cellar.js'], ['queen.js'], ['golem.js'], ['priest.js'], ['walk.js'], ['power.js'], ['rules.js'], ['smoke.js', '--n=2', '--team=blade,alch,guard']];
const runTest = ([f, ...a]) => new Promise(done => {
  if (!fs.existsSync(path.join(__dirname, f))) return done();   // 換系統時測試檔可能改名
  const t0 = Date.now(), c = spawn(process.execPath, [f, ...a], { cwd: __dirname }), buf = [];
  c.stdout.on('data', d => buf.push(d)); c.stderr.on('data', d => buf.push(d)); c.on('error', e => { buf.push(Buffer.from('Error ' + e.message)); });
  c.on('close', (code, sig) => { const out = Buffer.concat(buf).toString('utf8'); ok(code === 0 && !/沒過|✗|Error|錯誤：/.test(out), `${f}（${((Date.now() - t0) / 1000).toFixed(0)} 秒）`, `${out}\n（結束碼 ${code}${sig ? '、被 ' + sig + ' 停掉' : ''}）`); done(); });
});
const lane = async L => { for (const t of L) await runTest(t); };   // 同時跑 2 支：smoke 最久自己一邊，其他一支接一支
Promise.all([lane(TESTS.filter(t => t[0] === 'smoke.js')), lane(TESTS.filter(t => t[0] !== 'smoke.js'))]).then(rest);

function rest() {
// ---- 2. 私人資訊：要上傳的檔案內容、提交訊息、提交者 ----
const PRIVATE = [
  [/[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|\d+\.\d)[\w-]+\.[\w.]+/i, 'email'],
  [/[A-Za-z]:\\\\?[\w$]/, '磁碟路徑'],
  [/[\\/]Users[\\/]/, '使用者資料夾'],   // 大寫 Users（Windows 的使用者資料夾）；不分大小寫會誤抓 /users\.noreply
];
// 真名、電腦名稱、帳號寫在本機的 tests/private_words.txt（一行一個；不上傳，每台電腦自己建）
try {
  for (const w of fs.readFileSync(path.join(__dirname, 'private_words.txt'), 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean))
    PRIVATE.push([new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '本機私人字詞']);
} catch (e) { console.log('（沒有 tests/private_words.txt：只掃 email、磁碟路徑、使用者資料夾）'); }
git('add', '-A');
const files = git('ls-files', '--cached', '-z').split('\0').filter(f => f && !/package-lock\.json$|\.(png|gif)$/.test(f));   // -z：不加的話中文檔名會變成跳脫字，讀不到檔、整個 docs/ 都沒掃
const hits = [];
for (const f of files) {
  let txt = '';
  try { txt = fs.readFileSync(path.join(REPO, f), 'utf8'); } catch (e) { if (fs.existsSync(path.join(REPO, f)) || git('ls-files', '--deleted', '-z').split('\0').indexOf(f) < 0) hits.push(`${f}（讀不到，沒掃）`); continue; }
  txt.split('\n').forEach((l, i) => { for (const [re, label] of PRIVATE) if (re.test(l)) hits.push(`${f}:${i + 1}（${label}）：${l.trim().slice(0, 100)}`); });
}
// 提交訊息和提交者：掃還沒上傳的提交（GitHub 上已經有的不用再擋）
const log = git('log', '--all', '--not', '--remotes', '--format=%an <%ae>|%cn <%ce>|%B');
for (const l of log.split('\n')) for (const [re, label] of PRIVATE) if (re.test(l)) hits.push(`提交（${label}）：${l.trim().slice(0, 100)}`);
const who = [...new Set(git('log', '--all', '--not', '--remotes', '--format=%ae\n%ce').split('\n').filter(Boolean))];
ok(who.every(e => /users\.noreply\.github\.com$/.test(e)), `提交者都是 GitHub noreply（${who.join('、')}）`, '用 git config user.email 設成 yang8629@users.noreply.github.com；舊提交要改寫（見 docs/換電腦.md）');
ok(!hits.length, `私人資訊掃描（${files.length} 個檔案＋所有提交）`, hits.slice(0, 15).join('\n'));
const signed = log.split('\n').filter(l => /^\s*(Co-Authored-By:.*Claude|Claude-Session:)/i.test(l));
ok(!signed.length, '提交訊息沒有 Claude 署名', signed[0] || '');

// ---- 3. 上傳 ----
console.log(fails ? `\n${fails} 項沒通過，不上傳（細節：tests/out/release_last.log）` : '\n全部通過');
if (fails) { git('reset', '-q'); process.exit(1); }
if (!push) { git('reset', '-q'); console.log('（只檢查；加 --push 才會上傳）'); process.exit(0); }
if (git('diff', '--cached', '--name-only').trim()) { git('reset', '-q'); console.log('還有沒提交的改動：先提交再上傳'); process.exit(1); }
const branch = git('rev-parse', '--abbrev-ref', 'HEAD').trim();
git('push', '-u', 'origin', branch);
console.log(`已上傳：${git('log', '--oneline', '-1').trim()}`);
}
