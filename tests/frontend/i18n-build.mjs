// i18n.js(화면 문구 원본, 19개 언어) → 앱이 실제로 받는 파일로 나누기 (감사 PF-01: 첫 화면 용량)
//   i18n/core.js   : 한국어·영어 문구 + i18n.js 의 function 들과 _i18n 로 시작하는 변수 + 언어 파일 버전(I18N_PACKS)
//   i18n/<언어>.js : 나머지 언어 각각 — I18N_PACK('ja',{UI_T,GUEST_T,L_T})
// 사용: cd tests/frontend && node i18n-build.mjs
//   i18n.js 를 고칠 때마다 돌린다. core.js 가 바뀌면 index.html 의 i18n/core.js?v= 숫자도 알아서 1 올린다.
//   check.mjs(자동 검사)가 buildI18n() 결과와 실제 파일이 같은지 본다 — 안 돌리면 검사가 실패한다.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import * as acorn from 'acorn';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CORE_LANGS = ['ko', 'en'];
const TABLES = ['UI_T', 'GUEST_T', 'L_T'];
const HEAD = '// ⚠ 자동으로 만든 파일 — 직접 고치지 마세요. 원본: i18n.js → 다시 만들기: cd tests/frontend && node i18n-build.mjs\n';

// 키 하나에 한 줄 — 문구가 바뀌면 git 에서 그 줄만 바뀌어 보인다
const ser = obj => {
  const keys = Object.keys(obj);
  return keys.length ? '{\n' + keys.map(k => JSON.stringify(k) + ':' + JSON.stringify(obj[k])).join(',\n') + '\n}' : '{}';
};

/** @returns {{files: Record<string,string>, langs: string[]}} 상대 경로 → 내용 */
export function buildI18n() {
  const src = fs.readFileSync(path.join(ROOT, 'i18n.js'), 'utf8');
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script' });
  // 1) 원본을 그대로 실행해 문구 표를 합친 최종 결과를 얻는다 (함수는 정의만 되고 실행되지 않는다)
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + '\n;globalThis.__i18n={UI_T,GUEST_T,L_T};', ctx, { filename: 'i18n.js' });
  const T = {};
  for (const t of TABLES) {
    T[t] = {};
    for (const [lang, m] of Object.entries(ctx.__i18n[t] || {})) {
      T[t][lang] = {};
      for (const [k, v] of Object.entries(m || {})) {
        if (typeof v !== 'string') throw new Error(`i18n.js ${t}.${lang}["${k}"] 값이 글자가 아니에요`);
        T[t][lang][k] = v;
      }
    }
  }
  const langs = [...new Set(TABLES.flatMap(t => Object.keys(T[t])))];
  const packLangs = langs.filter(l => !CORE_LANGS.includes(l));
  for (const l of packLangs) if (!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(l)) throw new Error(`언어 코드 모양이 이상해요: ${l}`);

  // 2) 언어 파일
  const files = {};
  const versions = {};
  for (const l of packLangs) {
    const body = `I18N_PACK(${JSON.stringify(l)},{\n` + TABLES.map(t => `${JSON.stringify(t)}:${ser(T[t][l] || {})}`).join(',\n') + '\n});\n';
    files[`i18n/${l}.js`] = HEAD + body;
    versions[l] = crypto.createHash('sha256').update(body).digest('hex').slice(0, 10);
  }

  // 3) core.js: 한국어·영어 표 + 언어 파일 버전 + 원본의 함수·_i18n 변수(앞에 붙은 // 설명 줄 포함) + 시작 호출
  const lines = src.split('\n');
  const lineOf = off => src.slice(0, off).split('\n').length - 1;   // 0부터
  const code = ast.body.filter(n => n.type === 'FunctionDeclaration' ||
    (n.type === 'VariableDeclaration' && n.declarations.every(d => d.id.type === 'Identifier' && d.id.name.startsWith('_i18n'))))
    .map(n => {
      let first = lineOf(n.start);
      while (first > 0 && /^\s*\/\//.test(lines[first - 1])) first--;
      return lines.slice(first, lineOf(n.end) + 1).join('\n');
    });
  const table = t => `const ${t}={` + CORE_LANGS.filter(l => T[t][l]).map(l => `\n${JSON.stringify(l)}:${ser(T[t][l])}`).join(',') + (CORE_LANGS.some(l => T[t][l]) ? '\n' : '') + '};\n';
  files['i18n/core.js'] = HEAD +
    '// 한국어·영어 화면 문구와 화면 언어 함수. 다른 언어 문구는 i18n/<언어>.js 를 그 기기에 필요한 것만 받는다(I18N_PACKS: 언어 파일 버전).\n' +
    TABLES.map(table).join('') +
    `const I18N_PACKS=${JSON.stringify(versions)};\n\n` +
    code.join('\n\n') + '\n\n' +
    '// 페이지를 여는 순간 이 기기에서 쓸 언어 파일을 미리 받는다\n_i18nStart();\n';
  return { files, langs };
}

// 직접 실행했을 때: 파일 쓰기 + 남은 옛 언어 파일 지우기 + core.js 가 바뀌면 index.html ?v= 올리기
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { files, langs } = buildI18n();
  const dir = path.join(ROOT, 'i18n');
  fs.mkdirSync(dir, { recursive: true });
  const changed = [];
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(ROOT, rel);
    const old = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
    if (old !== content) { fs.writeFileSync(full, content); changed.push(rel); }
  }
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.js') && !files['i18n/' + f]) { fs.unlinkSync(path.join(dir, f)); changed.push('i18n/' + f + ' (삭제)'); }
  if (changed.includes('i18n/core.js')) {
    const ip = path.join(ROOT, 'index.html');
    const html = fs.readFileSync(ip, 'utf8');
    const next = html.replace(/(src="i18n\/core\.js\?v=)(\d+)"/, (m, a, n) => `${a}${Number(n) + 1}"`);
    if (next !== html) { fs.writeFileSync(ip, next); changed.push('index.html (i18n/core.js ?v= +1)'); }
  }
  console.log(`언어 ${langs.length}개 → i18n/core.js(ko·en) + 언어 파일 ${Object.keys(files).length - 1}개`);
  console.log(changed.length ? '바뀐 파일:\n - ' + changed.join('\n - ') : '바뀐 것 없음 (이미 최신)');
}
