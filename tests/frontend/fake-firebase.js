// 가짜 Firebase — 브라우저 검사(smoke.mjs)가 만두 클래스 화면(class/teacher.html · class/student.html)과
// 메신저 앱의 로그인한 화면을 인터넷·진짜 Firebase 없이 띄우려고 진짜 SDK(firebase-app-compat.js) 대신 넣는다(감사 CQ-02, B-12, ST-01).
// 화면이 쓰는 만큼만 흉내 낸다: 로그인(익명·이메일·구글 단추), Firestore 문서·목록 읽기/쓰기(batch 포함)/실시간 받기.
// 보안 규칙은 흉내 내지 않는다 — 규칙은 tests/firestore-rules.test.mjs 가 본다.
//
// 처음 데이터: 페이지보다 먼저 window.__FAKE_FB = { docs: { 'classes/123456': {...} }, failGet: ['경로'] } 를 넣는다(page.addInitScript).
//   값 {__ts: 밀리초} 는 Firestore 시각(Timestamp)으로 바뀐다. 이메일 로그인은 아무 이메일·비밀번호나 받는다.
// 화면이 쓴 내용은 window.__FAKE_FB_WRITES 에 [종류, 경로, 값] 으로 쌓인다(검사에서 확인용).
// 지금 실시간으로 받고 있는 곳의 수는 window.__FAKE_FB_LISTENING('경로') — 받기를 제때 끊는지 보는 데 쓴다(감사 PF-02·CQ-03).
// 쓰기가 안 되는 때: window.__FAKE_FB_BLOCK = { re: '경로 모양', how: 'deny' | 'hold' } — 둘 다 진짜 SDK처럼 화면에는 먼저 보이고(서버 시각 칸은 null),
//   deny(거절)는 곧 되돌리며 오류를, hold(느린 인터넷)는 window.__FAKE_FB_RELEASE() 를 부를 때까지 답을 주지 않는다(감사 ST-01).
//   여러 문서를 한 번에 쓰면(batch) 하나만 걸려도 모두 저장되지 않는다(진짜와 같다, 감사 PF-01).
// 읽기가 안 되는 때(인터넷 연결 없음): window.__FAKE_FB_OFFLINE = true — 읽기(get)가 진짜 SDK처럼 'unavailable' 로 실패한다. false 로 바꾸면 다시 된다(감사 ST-03).
// 가짜 서버가 문서를 넣을 때는 window.__FAKE_FB_SERVER_WRITE('경로', 값) — 화면이 쓴 기록에는 남지 않는다(수업 만들기, 감사 SC-02).
(function () {
  'use strict';
  const cfg = window.__FAKE_FB || {};
  const writes = window.__FAKE_FB_WRITES = [];
  const later = fn => setTimeout(fn, 0);
  const fbErr = (code, message) => Object.assign(new Error(message || code), { code });
  let seq = 0;
  const newId = () => 'fake' + (++seq).toString(36).padStart(4, '0');

  // ── 시각·특수 값 ───────────────────────────────────
  class Timestamp {
    constructor(ms) { this._ms = ms; }
    toMillis() { return this._ms; }
    toDate() { return new Date(this._ms); }
    get seconds() { return Math.floor(this._ms / 1000); }
    get nanoseconds() { return (this._ms % 1000) * 1e6; }
    static fromMillis(ms) { return new Timestamp(ms); }
    static fromDate(d) { return new Timestamp(d.getTime()); }
    static now() { return new Timestamp(Date.now()); }
  }
  const SPECIAL = Symbol('fieldValue');
  const FieldValue = {
    serverTimestamp: () => ({ [SPECIAL]: 'ts' }),
    delete: () => ({ [SPECIAL]: 'delete' }),
    increment: n => ({ [SPECIAL]: 'inc', n }),
    arrayUnion: (...a) => ({ [SPECIAL]: 'union', a }),
    arrayRemove: (...a) => ({ [SPECIAL]: 'remove', a }),
  };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Timestamp) && !v[SPECIAL];
  // 처음 데이터(JSON)의 {__ts: ms} → Timestamp
  const revive = v => {
    if (Array.isArray(v)) return v.map(revive);
    if (v && typeof v === 'object') {
      if (typeof v.__ts === 'number' && Object.keys(v).length === 1) return new Timestamp(v.__ts);
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]));
    }
    return v;
  };
  const clone = v => {
    if (Array.isArray(v)) return v.map(clone);
    if (v instanceof Timestamp) return v._ms === Infinity ? null : new Timestamp(v._ms);   // Infinity = 아직 저장되지 않은 서버 시각
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)]));
    return v;
  };
  // 쓰기 값 적용: 서버 시각·지우기·더하기
  let pendingTs = false;
  const held = [];
  window.__FAKE_FB_RELEASE = () => held.splice(0).forEach(done => done());
  const applyValue = (old, v) => {
    if (v && v[SPECIAL] === 'ts') return pendingTs ? new Timestamp(Infinity) : Timestamp.now();
    if (v && v[SPECIAL] === 'inc') return (typeof old === 'number' ? old : 0) + v.n;
    if (v && v[SPECIAL] === 'union') return [...(Array.isArray(old) ? old : []), ...v.a.filter(x => !(old || []).includes(x))];
    if (v && v[SPECIAL] === 'remove') return (Array.isArray(old) ? old : []).filter(x => !v.a.includes(x));
    return clone(v);
  };
  const merge = (target, src) => {   // set(..., {merge:true}) — 객체는 안쪽까지 합친다
    for (const [k, v] of Object.entries(src)) {
      if (v && v[SPECIAL] === 'delete') delete target[k];
      else if (isObj(v)) target[k] = merge(isObj(target[k]) ? target[k] : {}, v);
      else target[k] = applyValue(target[k], v);
    }
    return target;
  };
  const replace = src => merge({}, src);
  const setPath = (target, dotted, v) => {   // update({'u.abc': ...}) — 점으로 이은 칸
    const keys = dotted.split('.');
    let o = target;
    for (const k of keys.slice(0, -1)) { if (!isObj(o[k])) o[k] = {}; o = o[k]; }
    const last = keys[keys.length - 1];
    if (v && v[SPECIAL] === 'delete') delete o[last];
    else o[last] = isObj(v) ? replace(v) : applyValue(o[last], v);
  };

  // ── 저장소 ─────────────────────────────────────────
  const docs = new Map(Object.entries(cfg.docs || {}).map(([p, d]) => [p, revive(d)]));
  const failGet = new Set(cfg.failGet || []);
  const listeners = new Set();
  window.__FAKE_FB_LISTENING = p => [...listeners].filter(l => l.path === p).length;
  // 서버가 쓴 것처럼 넣기(화면이 쓴 기록 __FAKE_FB_WRITES 에는 남기지 않는다) — 수업 만들기는 서버가 한다(감사 SC-02)
  window.__FAKE_FB_SERVER_WRITE = (path, data) => { docs.set(path, revive(data)); notify(path); };
  const parentOf = path => path.split('/').slice(0, -1).join('/');
  // 검사가 고른 문서·목록은 답을 늦게 준다(window.__FAKE_FB_SLOW = {re, ms, n, alone} — n 이 있으면 처음 n번만). 진짜 Firestore 는 휴대폰에 받아 둔
  // 문서를 먼저, 처음 보는 문서는 서버에서 늦게 준다 — 답이 오는 차례에 기대는 코드를 잡으려고(만두 클래스 학기 과목, 감사 B-20)
  const inflight = new Map();   // 늦게 답하는 중인 목록 읽기(조건 → 답)
  const isSlow = p => { const w = window.__FAKE_FB_SLOW; if (!w || !new RegExp(w.re).test(p)) return false; return w.n == null || w.n-- > 0; };
  const notify = path => later(() => listeners.forEach(l => { if (l.path === path || l.path === parentOf(path)) l.fire(); }));

  const field = (d, f) => f.split('.').reduce((o, k) => o == null ? undefined : o[k], d);
  const docSnap = path => {
    const d = docs.get(path);
    const id = path.split('/').pop();
    return {
      id, ref: docRef(path), exists: d !== undefined,
      metadata: { fromCache: false, hasPendingWrites: false },
      data: () => d === undefined ? undefined : clone(d),
      get: f => d === undefined ? undefined : field(d, f),
    };
  };
  const cmp = (a, b) => {
    const x = a instanceof Timestamp ? a._ms : a, y = b instanceof Timestamp ? b._ms : b;
    return x === y ? 0 : x == null ? -1 : y == null ? 1 : x < y ? -1 : 1;
  };

  function query(coll, wheres = [], orders = [], lim = 0) {   // lim: 앞에서 n개, 음수면 뒤에서 n개(limitToLast)
    const run = () => {
      let list = [...docs.keys()].filter(p => parentOf(p) === coll);
      for (const [f, op, v] of wheres) {
        list = list.filter(p => {
          const x = field(docs.get(p), f);
          if (op === '==') return cmp(x, v) === 0;
          if (op === '!=') return cmp(x, v) !== 0;
          if (op === '<') return cmp(x, v) < 0;
          if (op === '<=') return cmp(x, v) <= 0;
          if (op === '>') return cmp(x, v) > 0;
          if (op === '>=') return cmp(x, v) >= 0;
          if (op === 'in') return v.some(y => cmp(x, y) === 0);
          if (op === 'array-contains') return Array.isArray(x) && x.includes(v);
          throw fbErr('invalid-argument', '가짜 Firebase: 모르는 조건 ' + op);
        });
      }
      list.sort((a, b) => {
        for (const [f, dir] of orders) { const c = cmp(field(docs.get(a), f), field(docs.get(b), f)); if (c) return dir === 'desc' ? -c : c; }
        return a < b ? -1 : a > b ? 1 : 0;
      });
      if (orders.length) list = list.filter(p => orders.every(([f]) => field(docs.get(p), f) !== undefined));
      return lim < 0 ? list.slice(lim) : lim ? list.slice(0, lim) : list;
    };
    const snapOf = (paths, changes) => {
      const ds = paths.map(p => docSnap(p));
      return {
        docs: ds, size: ds.length, empty: !ds.length, metadata: { fromCache: false, hasPendingWrites: false },
        forEach: fn => ds.forEach(fn), docChanges: () => changes || ds.map((doc, i) => ({ type: 'added', doc, oldIndex: -1, newIndex: i })),
      };
    };
    const q = {
      where: (f, op, v) => query(coll, [...wheres, [f, op, v]], orders, lim),
      orderBy: (f, dir) => query(coll, wheres, [...orders, [f, dir || 'asc']], lim),
      limit: n => query(coll, wheres, orders, n),
      limitToLast: n => query(coll, wheres, orders, -n),
      get: () => {
        // 늦게 답하는 목록은 물어본 때의 답을 준다(그 사이에 생긴 문서는 안 보인다). 그동안 같은 조건으로 또 읽으면 같은 답 —
        // 진짜 Firestore 도 같은 목록을 읽던 중인 앞 요청이 있으면 그 답을 함께 준다
        const key = coll + JSON.stringify([wheres, orders, lim]);
        if (inflight.has(key)) return inflight.get(key);
        if (!failGet.has(coll) && isSlow(coll)) {
          const then = run(), alone = window.__FAKE_FB_SLOW.alone;   // alone: 같이 주지 않는다(뒤에 읽은 것이 먼저 끝난다)
          const p = new Promise(res => setTimeout(() => { if (!alone) inflight.delete(key); res(snapOf(then)); }, window.__FAKE_FB_SLOW.ms));
          if (!alone) inflight.set(key, p);
          return p;
        }
        return new Promise((res, rej) => later(() => failGet.has(coll) ? rej(fbErr('permission-denied')) : res(snapOf(run()))));
      },
      onSnapshot(...args) {
        const { next, error } = observer(args);
        let prev = null;   // 지난번에 보낸 문서 [경로, 내용 글]
        const l = {
          path: coll,
          fire() {
            if (failGet.has(coll)) { error && error(fbErr('permission-denied')); return; }
            const now = run(), body = p => JSON.stringify(docs.get(p)), first = !prev;
            const changes = [];
            if (!first) {
              prev.forEach(([p], i) => { if (!now.includes(p)) changes.push({ type: 'removed', doc: docSnap(p), oldIndex: i, newIndex: -1 }); });
              now.forEach((p, i) => {
                const j = prev.findIndex(([x]) => x === p);
                if (j < 0) changes.push({ type: 'added', doc: docSnap(p), oldIndex: -1, newIndex: i });
                else if (prev[j][1] !== body(p)) changes.push({ type: 'modified', doc: docSnap(p), oldIndex: j, newIndex: i });
              });
              if (!changes.length) return;
            }
            prev = now.map(p => [p, body(p)]);
            next(snapOf(now, first ? null : changes));
          },
        };
        listeners.add(l); later(() => listeners.has(l) && l.fire());
        return () => listeners.delete(l);
      },
    };
    return q;
  }
  // onSnapshot(콜백) / (콜백, 오류) / (옵션, 콜백[, 오류]) / ({next, error})
  function observer(args) {
    if (args[0] && typeof args[0] === 'object' && typeof args[0].next !== 'function') args = args.slice(1);
    if (args[0] && typeof args[0] === 'object') return { next: args[0].next.bind(args[0]), error: args[0].error && args[0].error.bind(args[0]) };
    return { next: args[0], error: args[1] };
  }
  function collRef(path) {
    return Object.assign(query(path), {
      id: path.split('/').pop(), path,
      doc: id => docRef(path + '/' + (id || newId())),
      add: data => { const r = docRef(path + '/' + newId()); return r.set(data).then(() => r); },
    });
  }
  // 쓰기 한 번 = ops [[종류, 경로, 적용하는 함수], …] — 문서 하나면 하나, batch 면 여러 개. 하나라도 안 되면 모두 되돌린다
  const commit = ops => new Promise((res, rej) => {
    const put = () => { const old = ops.map(([, p]) => [p, docs.get(p)]); try { ops.forEach(([, , fn]) => fn()); } catch (e) { undo(old); throw e; } return old; };
    const undo = old => old.reverse().forEach(([p, d]) => { if (d === undefined) docs.delete(p); else docs.set(p, d); });
    const tell = () => new Set(ops.map(([, p]) => p)).forEach(notify);
    const done = () => { try { put(); ops.forEach(([kind, p]) => writes.push([kind, p])); tell(); res(); } catch (e) { rej(e); } };
    const block = window.__FAKE_FB_BLOCK;
    if (!block || !ops.some(([, p]) => new RegExp(block.re).test(p))) return later(done);
    let old;   // 저장되기 전에 화면에 먼저 보이는 모습
    pendingTs = true; try { old = put(); } finally { pendingTs = false; }
    tell();
    if (block.how === 'hold') { held.push(done); return; }
    setTimeout(() => { undo(old); rej(fbErr('permission-denied')); tell(); }, 50);
  });
  function docRef(path) {
    const op = {   // 종류마다: 저장소에 적용하는 함수
      set: (data, opt) => () => docs.set(path, opt && opt.merge ? merge(clone(docs.get(path) || {}), data) : replace(data)),
      update: data => () => {
        if (!docs.has(path)) throw fbErr('not-found', '가짜 Firebase: 없는 문서를 고치려 함 ' + path);
        const d = clone(docs.get(path));
        Object.entries(data).forEach(([k, v]) => setPath(d, k, v));
        docs.set(path, d);
      },
      delete: () => () => docs.delete(path),
    };
    return {
      id: path.split('/').pop(), path,
      get parent() { return collRef(parentOf(path)); },
      collection: name => collRef(path + '/' + name),
      get: () => new Promise((res, rej) => later(() => window.__FAKE_FB_OFFLINE ? rej(fbErr('unavailable', 'Failed to get document because the client is offline.')) : failGet.has(path) ? rej(fbErr('permission-denied')) : res(docSnap(path)))),
      set: (data, opt) => commit([['set', path, op.set(data, opt)]]),
      update: data => commit([['update', path, op.update(data)]]),
      delete: () => commit([['delete', path, op.delete()]]),
      _op: (kind, ...a) => [kind, path, op[kind](...a)],   // batch 용
      onSnapshot(...args) {
        const { next, error } = observer(args);
        const l = { path, fire() { if (failGet.has(path)) { error && error(fbErr('permission-denied')); return; } next(docSnap(path)); } };
        listeners.add(l); (isSlow(path) ? f => setTimeout(f, window.__FAKE_FB_SLOW.ms) : later)(() => listeners.has(l) && l.fire());
        return () => listeners.delete(l);
      },
    };
  }
  function batch() {
    const ops = [], b = { commit: () => commit(ops) };
    for (const kind of ['set', 'update', 'delete']) b[kind] = (ref, ...a) => { ops.push(ref._op(kind, ...a)); return b; };
    return b;
  }
  const firestore = { collection: collRef, doc: docRef, batch, settings() {}, enablePersistence: () => Promise.resolve() };

  // ── 로그인 ─────────────────────────────────────────
  const makeUser = u => Object.assign({   // 메신저 앱은 이메일 로그인 회원(uid 'teacher-…')도 그대로 쓴다
    uid: newId(), email: null, displayName: null, emailVerified: false, isAnonymous: false, providerData: [],
    getIdToken: () => Promise.resolve('fake-id-token'), reload: () => Promise.resolve(),
  }, u);
  function makeAuth() {
    let user = null;
    const subs = new Set();
    const set = u => new Promise(res => later(() => { user = u; subs.forEach(cb => cb(user)); res({ user }); }));
    return {
      get currentUser() { return user; },
      onAuthStateChanged(cb) { subs.add(cb); later(() => subs.has(cb) && cb(user)); return () => subs.delete(cb); },
      signInAnonymously: () => set(makeUser({ isAnonymous: true })),
      signInWithEmailAndPassword: (email, pw) => email && pw
        ? set(makeUser({ uid: 'teacher-' + email.split('@')[0], email, displayName: '테스트 교수', emailVerified: true }))
        : Promise.reject(fbErr('auth/invalid-email')),
      signInWithPopup: () => Promise.reject(fbErr('auth/popup-blocked')),
      signOut: () => set(null),
      useEmulator() {}, setPersistence: () => Promise.resolve(),
    };
  }

  // ── 앱 ────────────────────────────────────────────
  const apps = [];
  const appNamed = name => {
    const a = apps.find(x => x.name === name);
    if (!a) throw fbErr('app/no-app', `Firebase: No Firebase App '${name}' has been created`);
    return a;
  };
  const firebase = {
    SDK_VERSION: 'fake',
    apps,
    initializeApp(options, name) {
      name = name || '[DEFAULT]';
      if (apps.some(x => x.name === name)) throw fbErr('app/duplicate-app', `Firebase: Firebase App named '${name}' already exists`);
      const a = { name, options, _auth: makeAuth(), auth() { return this._auth; }, firestore() { return firestore; } };
      apps.push(a);
      return a;
    },
    app: name => appNamed(name || '[DEFAULT]'),
    auth: Object.assign(app => (app || appNamed('[DEFAULT]')).auth(), { GoogleAuthProvider: function GoogleAuthProvider() {} }),
    firestore: Object.assign(app => (app || appNamed('[DEFAULT]')).firestore(), { FieldValue, Timestamp }),
  };
  window.firebase = firebase;
})();
