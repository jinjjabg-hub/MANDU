import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, addDoc, collection, serverTimestamp, increment, arrayUnion, arrayRemove, query, where, orderBy, getDocs, deleteField, deleteDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';

const env = await initializeTestEnvironment({ projectId: 'mandu-test',
  firestore: { rules: readFileSync(process.argv[2], 'utf8'), host: '127.0.0.1', port: 8080 } });
const db = (uid) => env.authenticatedContext(uid).firestore();
const seed = async (path, data) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), path), data));
let pass = 0, fail = 0;
async function t(name, p) { try { await p; pass++; console.log('  ✅', name); } catch (e) { fail++; console.log('  ❌', name, '-', (e.message||'').slice(0,160)); } }
const ok = (name, p) => t(name, assertSucceeds(p));
const no = (name, p) => t('[차단] ' + name, assertFails(p));

await seed('users/A', { uid:'A', displayName:'Alice', email:'a@x.com', fcmToken:'tok', plan:'free' });
await seed('users/H', { uid:'H', displayName:'Host', email:'h@x.com', fcmToken:'tok' });
await seed('public_profiles/H', { displayName:'Host', photoURL:'', manduid:'host', isGuest:false,
  store:{ greetOn:true, greeting:'어서오세요', awayOn:true, awayMsg:'잠시 자리 비움', quick:[], staff:['S'],
    welcomeOn:true, welcome:'앱을 받아 보세요', welcomeBtn:'앱 받기', welcomeUrl:'https://play.google.com/store/apps/details?id=com.tm.mandu' } });

console.log('== users (개인정보)');
await ok('본인 문서 읽기', getDoc(doc(db('A'), 'users/A')));
await no('남의 문서 읽기(이메일·토큰)', getDoc(doc(db('B'), 'users/A')));
await no('익명 손님이 회원 문서 읽기', getDoc(doc(db('G'), 'users/H')));
await ok('본인 정보 수정(merge)', setDoc(doc(db('A'), 'users/A'), { fcmToken:'t2', mutedRooms:[] }, { merge:true }));
await no('본인 요금제 직접 바꾸기', setDoc(doc(db('A'), 'users/A'), { plan:'business' }, { merge:true }));

console.log('== 카드북 연결 (cardbook_index)');
const mail = (uid, email, email_verified = true) => env.authenticatedContext(uid, { email, email_verified }).firestore();
const guest = env.authenticatedContext('G2', { firebase:{ sign_in_provider:'anonymous' } }).firestore();
await seed('users/K', { uid:'K', email:'Kim@Example.com', emailLower:'kim@example.com', cardbookConsent:true, fcmToken:'tok', plan:'pro', manduid:'kimmandu' });
await seed('manduid_index/kimmandu', { uid:'K' });
await seed('manduid_index/leemandu', { uid:'L' });
await no('동의자 목록을 users에서 통째로 조회(익명)', getDocs(query(collection(guest, 'users'), where('cardbookConsent','==',true))));
await no('동의자를 이메일로 users에서 조회', getDocs(query(collection(guest, 'users'), where('cardbookConsent','==',true), where('emailLower','in',['kim@example.com']))));
await no('동의자 문서(이메일·토큰) 직접 읽기', getDoc(doc(guest, 'users/K')));
await ok('동의 켜기: 내 이메일·내 만두 ID로 등록', setDoc(doc(mail('K','Kim@Example.com'), 'cardbook_index/kim@example.com'), { uid:'K', manduid:'kimmandu', updatedAt: serverTimestamp() }));
await no('인증 안 된 이메일로 등록(남의 이메일로 가입한 경우)', setDoc(doc(mail('K','Kim@Example.com',false), 'cardbook_index/kim@example.com'), { uid:'K', manduid:'kimmandu' }));
await no('남의 이메일로 등록', setDoc(doc(mail('K','Kim@Example.com'), 'cardbook_index/lee@example.com'), { uid:'K', manduid:'kimmandu' }));
await no('남의 만두 ID로 등록', setDoc(doc(mail('K','Kim@Example.com'), 'cardbook_index/kim@example.com'), { uid:'K', manduid:'leemandu' }));
await no('이메일·토큰 같은 다른 칸 넣기', setDoc(doc(mail('K','Kim@Example.com'), 'cardbook_index/kim@example.com'), { uid:'K', manduid:'kimmandu', email:'Kim@Example.com' }));
await no('이메일 없는 익명 계정이 등록', setDoc(doc(guest, 'cardbook_index/kim@example.com'), { uid:'G2', manduid:'kimmandu' }));
await ok('카드북(익명)이 이메일 하나로 조회', getDoc(doc(guest, 'cardbook_index/kim@example.com')));
await no('카드북 동의자 목록 훑기', getDocs(collection(guest, 'cardbook_index')));
await no('로그인 없이 조회', getDoc(doc(env.unauthenticatedContext().firestore(), 'cardbook_index/kim@example.com')));
await no('남이 내 등록 지우기', deleteDoc(doc(mail('L','lee@example.com'), 'cardbook_index/kim@example.com')));
await ok('동의 끄기: 내 등록 지우기', deleteDoc(doc(mail('K','Kim@Example.com'), 'cardbook_index/kim@example.com')));

console.log('== public_profiles');
await ok('누구나 공개 프로필 읽기', getDoc(doc(env.unauthenticatedContext().firestore(), 'public_profiles/H')));
await ok('앱의 공개 프로필 저장 모양', setDoc(doc(db('A'), 'public_profiles/A'), { displayName:'Alice', photoURL:'', manduid:'alice', isGuest:false,
  store:{ greetOn:false, greeting:'', awayOn:false, awayMsg:'', quick:['네'], staff:[] }, updatedAt: serverTimestamp() }));
await ok('손님 첫 화면 안내 저장', setDoc(doc(db('A'), 'public_profiles/A'), { displayName:'Alice', photoURL:'', manduid:'alice', isGuest:false,
  store:{ greetOn:false, greeting:'', awayOn:false, awayMsg:'', quick:[], staff:[], welcomeOn:true, welcome:'MANDU 앱을 받아 보세요', welcomeBtn:'앱 받기', welcomeUrl:'https://play.google.com/store/apps/details?id=com.tm.mandu' }, updatedAt: serverTimestamp() }));
await no('첫 화면 링크에 javascript: 넣기', setDoc(doc(db('A'), 'public_profiles/A'), { displayName:'Alice', photoURL:'', manduid:'alice',
  store:{ welcomeOn:true, welcome:'x', welcomeUrl:'javascript:alert(1)' }, updatedAt: serverTimestamp() }));
await ok('예전 앱 모양(3칸)도 허용', setDoc(doc(db('A'), 'public_profiles/A'), { displayName:'Alice', photoURL:'', manduid:'alice', updatedAt: serverTimestamp() }));
await no('공개 프로필에 이메일 넣기', setDoc(doc(db('A'), 'public_profiles/A'), { displayName:'A', photoURL:'', manduid:'', email:'a@x.com' }));
await no('남의 공개 프로필 쓰기', setDoc(doc(db('B'), 'public_profiles/A'), { displayName:'X', photoURL:'', manduid:'' }));

console.log('== 1:1 방 (startDM → 메시지 → 읽음)');
const dm = 'rooms/A_B';
await ok('DM 만들기(set merge)', setDoc(doc(db('A'), dm), { type:'direct', members:['A','B'], memberNames:{A:'Alice',B:'Bob'}, memberPhotos:{A:'',B:''}, lastMessage:'', lastMessageTime: serverTimestamp() }, { merge:true }));
await ok('상대가 방 읽기', getDoc(doc(db('B'), dm)));
await no('방 밖 사람이 읽기', getDoc(doc(db('E'), dm)));
await ok('채팅 목록 쿼리', getDocs(query(collection(db('B'), 'rooms'), where('members','array-contains','B'))));
await ok('메시지 보내기', addDoc(collection(db('A'), dm + '/messages'), { text:'hi', uid:'A', displayName:'Alice', createdAt: serverTimestamp() }));
await ok('파일 메시지', addDoc(collection(db('A'), dm + '/messages'), { text:'', fileUrl:'https://res.cloudinary.com/dei44zkfy/raw/upload/v1/a.pdf', fileName:'a.pdf', fileSize:'1KB', uid:'A', displayName:'Alice', createdAt: serverTimestamp() }));
await ok('마지막 메시지 갱신', setDoc(doc(db('A'), dm), { lastMessage:'hi', lastMessageTime: serverTimestamp(), lastMessageUid:'A' }, { merge:true }));
await no('남의 안 읽음 수 올리기(이제 서버가 함)', setDoc(doc(db('A'), dm), { unreadCount:{ B: increment(1) } }, { merge:true }));
await ok('내 읽음 표시(markRead)', setDoc(doc(db('B'), dm), { readBy:{ B: serverTimestamp() }, unreadCount:{ B:0 } }, { merge:true }));
await no('남의 읽음 표시 조작', setDoc(doc(db('B'), dm), { readBy:{ A: serverTimestamp() } }, { merge:true }));
await no('2000자 넘는 메시지', addDoc(collection(db('A'), dm + '/messages'), { text:'가'.repeat(2001), uid:'A', displayName:'Alice', createdAt: serverTimestamp() }));
await no('남인 척 메시지(uid 위조)', addDoc(collection(db('B'), dm + '/messages'), { text:'x', uid:'A', createdAt: serverTimestamp() }));
await no('uid 없는 가짜 공지', addDoc(collection(db('B'), dm + '/messages'), { text:'결제 오류! 링크 클릭', displayName:'MANDU 고객센터', createdAt: serverTimestamp() }));
await ok('시스템 안내 메시지', addDoc(collection(db('A'), dm + '/messages'), { type:'system', text:'Bob 님이 들어왔어요', createdAt: serverTimestamp() }));
await no('시스템 메시지에 이름 붙이기', addDoc(collection(db('A'), dm + '/messages'), { type:'system', text:'x', displayName:'운영자', createdAt: serverTimestamp() }));
await no('방 밖 사람이 남을 멤버로 넣은 방 수정', setDoc(doc(db('E'), dm), { members:['A','B','E'] }, { merge:true }));
await no('첫 방문 확인: 없는 방 읽기는 거부(앱이 이것으로 판단)', getDoc(doc(db('A'), 'rooms/none_room')));

console.log('== 그룹 방');
const g = 'rooms/G1';
await ok('그룹 만들기', setDoc(doc(db('A'), g), { type:'group', name:'팀', members:['A','B','C'], memberNames:{A:'a',B:'b',C:'c'}, memberPhotos:{}, lastMessage:'', lastMessageTime: serverTimestamp() }));
await ok('멤버 추가(update+arrayUnion)', updateDoc(doc(db('A'), g), { type:'group', members: arrayUnion('D'), 'memberNames.D':'d', 'memberPhotos.D':'' }));
await no('다른 멤버 내보내기', updateDoc(doc(db('A'), g), { members:['A','B'] }));
// 미리보기는 바꾼 본인 이름으로만 / 방 이름은 각자 자기 화면에만(공용 name 은 바꿀 수 없음)
await ok('미리보기 갱신(보낸 사람 = 나)', setDoc(doc(db('B'), g), { lastMessage:'안녕', lastMessageTime: serverTimestamp(), lastMessageUid:'B' }, { merge:true }));
await no('남의 이름으로 가짜 미리보기', setDoc(doc(db('B'), g), { lastMessage:'계좌 바뀌었어요', lastMessageUid:'A' }, { merge:true }));
await no('보낸 사람 그대로 두고 미리보기만 바꾸기', setDoc(doc(db('A'), g), { lastMessage:'가짜' }, { merge:true }));
await ok('그룹 공용 이름 바꾸기(회원)', updateDoc(doc(db('B'), g), { name:'우리 팀' }));
await no('그룹 공용 이름 31자 이상', updateDoc(doc(db('B'), g), { name:'가'.repeat(31) }));
await no('그룹 공용 이름 비우기', updateDoc(doc(db('B'), g), { name:'' }));
await ok('이 방에서 내 별명', setDoc(doc(db('B'), g), { memberNicks:{ B:'비 대표' }, memberNames:{ B:'비 대표' } }, { merge:true }));
await no('남의 별명 바꾸기', setDoc(doc(db('B'), g), { memberNicks:{ A:'가짜' } }, { merge:true }));
await no('별명 31자 이상', setDoc(doc(db('B'), g), { memberNicks:{ B:'가'.repeat(31) } }, { merge:true }));
await ok('내 화면에만 방 이름(users.roomNames)', setDoc(doc(db('B'), 'users/B'), { roomNames:{ GRPX:'우리 팀' } }, { merge:true }));
await no('남의 방 이름 설정 바꾸기', setDoc(doc(db('A'), 'users/B'), { roomNames:{ GRPX:'x' } }, { merge:true }));
await ok('본인 나가기', updateDoc(doc(db('C'), g), { members:['A','B','D'] }));
await ok('100명 방 만들기', setDoc(doc(db('A'), 'rooms/BIG100'), { type:'group', members:['A', ...Array.from({length:99},(_,i)=>'u'+i)] }));
await no('100명 넘는 방 만들기', setDoc(doc(db('A'), 'rooms/BIG'), { type:'group', members:['A', ...Array.from({length:100},(_,i)=>'u'+i)] }));

console.log('== 매장(손님) 방');
const gr = 'rooms/guest_G_H';
await ok('익명 손님이 손님방 만들기(openStoreRoom)', setDoc(doc(db('G'), gr), { type:'group', name:'손님', members:['G','H','S'], memberNames:{G:'손님',H:'Host',S:'직원'}, memberPhotos:{G:'',H:'',S:''},
  lastMessageTime: serverTimestamp(), storeUid:'H', customerUid:'G', staff:['S'], lastMessage:'', isGuestRoom:true }, { merge:true }));
await ok('자동 인사말(저장된 인사말과 같음)', addDoc(collection(db('G'), gr + '/messages'), { text:'어서오세요', asUid:'H', auto:'greeting', displayName:'Host', createdAt: serverTimestamp() }));
await ok('자동 부재 응답', addDoc(collection(db('G'), gr + '/messages'), { text:'잠시 자리 비움', asUid:'H', auto:'away', displayName:'Host', createdAt: serverTimestamp() }));
const W = { text:'앱을 받아 보세요', asUid:'H', auto:'welcome', displayName:'Host', link:'https://play.google.com/store/apps/details?id=com.tm.mandu', linkText:'앱 받기', createdAt: serverTimestamp() };
await ok('첫 화면 안내 메시지(링크 버튼 포함)', addDoc(collection(db('G'), gr + '/messages'), W));
await no('안내 메시지 링크 바꿔치기', addDoc(collection(db('G'), gr + '/messages'), { ...W, link:'https://evil.example/pay' }));
await no('인사말에 링크 끼워 넣기', addDoc(collection(db('G'), gr + '/messages'), { text:'어서오세요', asUid:'H', auto:'greeting', displayName:'Host', link:'https://play.google.com/store/apps/details?id=com.tm.mandu', linkText:'앱 받기', createdAt: serverTimestamp() }));
await no('안내 메시지 글 바꿔치기', addDoc(collection(db('G'), gr + '/messages'), { ...W, text:'계좌 바뀌었어요' }));
await ok('부재 시각 기록(awayAt)', setDoc(doc(db('G'), gr), { awayAt: serverTimestamp() }, { merge:true }));
await no('주인 이름으로 가짜 자동 메시지', addDoc(collection(db('G'), gr + '/messages'), { text:'계좌 바뀌었어요: 123-456', asUid:'H', auto:'greeting', displayName:'Host', createdAt: serverTimestamp() }));
await ok('다시 열기 + 1:1로 되돌리기(직원 빼기)', setDoc(doc(db('G'), gr), { type:'direct', members:['G','H'], memberNames:{G:'손님',H:'Host'}, memberPhotos:{G:'',H:''},
  lastMessageTime: serverTimestamp(), storeUid:'H', customerUid:'G', staff:[] }, { merge:true }));
await no('손님이 주인을 방에서 빼기', setDoc(doc(db('G'), gr), { members:['G'] }, { merge:true }));
await no('매장 방 주인 바꿔치기', setDoc(doc(db('G'), gr), { storeUid:'X' }, { merge:true }));
await no('남을 손님으로 꾸민 손님방(guest_V_H)', setDoc(doc(db('E'), 'rooms/guest_V_H'), { members:['E','V','H'], storeUid:'H', customerUid:'V', isGuestRoom:true }));
await no('방 ID와 안 맞는 가짜 손님방', setDoc(doc(db('E'), 'rooms/fake'), { members:['E','H'], storeUid:'H', customerUid:'E', isGuestRoom:true }));
await ok('가입 손님 매장 방(store_)', setDoc(doc(db('B'), 'rooms/store_B_H'), { type:'direct', members:['B','H'], storeUid:'H', customerUid:'B', staff:[], lastMessageTime: serverTimestamp() }, { merge:true }));

console.log('== 만두 클래스 (classes/)');
const anon = (uid) => env.authenticatedContext(uid, { firebase:{ sign_in_provider:'anonymous' } }).firestore();
const C = 'classes/482913';
// 서버(mandu-server /api/class/create)가 만드는 모양 그대로 — 교수님 이름 없음, 시각은 서버 시각, 지울 날짜 30일 뒤
const srvCls = { owner:'P', title:'운영체제', status:'ready', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  expireAt: new Date(Date.now() + 30 * 864e5) };
const cls = { ...srvCls, ownerName:'김교수' };   // 예전 화면이 만든 수업(교수님 이름이 들어 있음)
// 수업 만들기는 서버만(감사 SC-02, B-14) — 서버가 교수 명단을 확인하고 만든다. 화면에서 직접 만들기는 누구든 막힌다
// (예전에는 명단에 없는 가입자도 여기서 수업을 열고 학생들에게 가짜 '자막'을 띄울 수 있었다)
await no('교수님 화면이 직접 수업 만들기(서버만 만든다)', setDoc(doc(db('P'), C), srvCls));
await no('저장 허용을 끈 채로 직접 수업 만들기', setDoc(doc(db('P'), 'classes/482914'), { ...srvCls, allowSave:false }));
await no('교수님 이름이 든 수업 만들기(예전 화면, 감사 SC-03)', setDoc(doc(db('P'), 'classes/482917'), cls));
await no('익명 손님이 수업 만들기', setDoc(doc(anon('S1'), 'classes/111111'), { ...srvCls, owner:'S1' }));
await no('남 이름으로 수업 만들기', setDoc(doc(db('A'), 'classes/222222'), srvCls));
await no('6자리가 아닌 코드', setDoc(doc(db('P'), 'classes/abc'), srvCls));
await seed(C, cls);   // 예전 화면이 만든 수업(이름 있음) — 아래에서 시작·종료와 이름 지우기·막기를 본다
await no('남의 수업 덮어쓰기(같은 코드)', setDoc(doc(db('A'), C), { ...srvCls, owner:'A' }));
await ok('학생(익명)이 수업 읽기', getDoc(doc(anon('S1'), C)));
await no('로그인 없이 수업 읽기', getDoc(doc(env.unauthenticatedContext().firestore(), C)));
await no('수업 목록 훑기', getDocs(collection(anon('S1'), 'classes')));
await ok('교수님이 시작', updateDoc(doc(db('P'), C), { status:'live', updatedAt: serverTimestamp() }));
await no('학생이 수업 종료시키기', updateDoc(doc(anon('S1'), C), { status:'ended' }));
await no('교수님이 주인 바꾸기', updateDoc(doc(db('P'), C), { owner:'A' }));
// 학생 자막 저장 허용(allowSave) — 교수님만 바꾼다 (감사 UX-01, B-7)
await ok('교수님이 학생 자막 저장 끄기', updateDoc(doc(db('P'), C), { allowSave:false }));
await ok('교수님이 학생 자막 저장 다시 켜기', updateDoc(doc(db('P'), C), { allowSave:true }));
await no('학생이 자막 저장 허용 바꾸기', updateDoc(doc(anon('S1'), C), { allowSave:false }));
await no('다른 가입자가 자막 저장 허용 바꾸기', updateDoc(doc(db('A'), C), { allowSave:false }));
await no('자막 저장 허용에 참/거짓이 아닌 값', updateDoc(doc(db('P'), C), { allowSave:'no' }));
// 교수님 이름(ownerName)은 더 이상 저장하지 않는다(감사 SC-03) — 서버는 이름 없이 만들고, 교수님 화면은 상태·저장 허용을 바꿀 때
// 예전 수업에 남은 이름을 지운다. 남은 이름은 그대로 두거나 지우기만 된다(새로 넣거나 바꾸기는 막힘)
await no('교수님 이름 바꾸기', updateDoc(doc(db('P'), C), { ownerName:'다른 이름' }));
await ok('상태를 바꾸며 예전 수업의 교수님 이름 지우기', updateDoc(doc(db('P'), C), { status:'live', updatedAt: serverTimestamp(), ownerName: deleteField() }));
await no('이름이 지워진 수업에 교수님 이름 다시 넣기', updateDoc(doc(db('P'), C), { ownerName:'김교수' }));
await ok('이름이 지워진 수업에서 저장 허용 바꾸기(이름 지우기를 또 보내도)', updateDoc(doc(db('P'), C), { allowSave:true, ownerName: deleteField() }));
// 서버가 만든 수업으로 교수님 흐름 전체(감사 SC-02 완료 확인): 시작 → 일시정지 → 저장 허용 끄기 → 다시 시작 → 종료 — 모두 허용
const S = 'classes/482918';
await seed(S, { ...srvCls, title:'가'.repeat(60) });   // 제목은 서버가 규칙과 같은 기준(60칸)으로 자른다
for (const [what, f] of [['시작', { status:'live' }], ['일시정지', { status:'paused' }], ['다시 시작', { status:'live' }], ['종료', { status:'ended' }]])
  await ok(`서버가 만든 수업: 교수님이 ${what}`, updateDoc(doc(db('P'), S), { ...f, updatedAt: serverTimestamp(), ownerName: deleteField() }));
await ok('서버가 만든 수업: 학생 자막 저장 끄기', updateDoc(doc(db('P'), S), { allowSave:false, ownerName: deleteField() }));
await no('서버가 만든 수업에 교수님 이름 넣기', updateDoc(doc(db('P'), S), { ownerName:'김교수' }));
await no('다른 가입자가 서버가 만든 수업 시작', updateDoc(doc(db('A'), S), { status:'live', updatedAt: serverTimestamp() }));
await no('학생이 서버가 만든 수업 시작', updateDoc(doc(anon('S1'), S), { status:'live', updatedAt: serverTimestamp() }));
// 두 창 동시 송출 막기(감사 UX-05 ②, B-16): [시작]할 때 그 창 번호(castTab, 16자리)를 함께 적는다 — 먼저 창은 번호가 바뀐 것을 보고 멈춘다.
// 교수님만, 번호 모양(0-9a-f 16자리)만 — 학생·다른 가입자가 번호를 바꿔 교수님 화면을 멈추게 하거나, 긴 글·다른 값을 넣지 못한다
const T = 'classes/482919';
await seed(T, srvCls);
await ok('교수님이 [시작]하며 창 번호 적기', updateDoc(doc(db('P'), T), { status:'live', castTab:'0123456789abcdef', updatedAt: serverTimestamp(), ownerName: deleteField() }));
await ok('다른 창(같은 교수님)이 [시작]하며 창 번호 바꾸기', updateDoc(doc(db('P'), T), { status:'live', castTab:'fedcba9876543210', updatedAt: serverTimestamp(), ownerName: deleteField() }));
await ok('창 번호가 있는 수업 일시정지·저장 허용 바꾸기(번호는 그대로)', updateDoc(doc(db('P'), T), { status:'paused', allowSave:false, updatedAt: serverTimestamp(), ownerName: deleteField() }));
await no('학생이 창 번호 바꾸기(교수님 화면 멈추게 하기)', updateDoc(doc(anon('S1'), T), { castTab:'1111111111111111' }));
await no('다른 가입자가 창 번호 바꾸기', updateDoc(doc(db('A'), T), { castTab:'1111111111111111' }));
await no('창 번호에 글자가 아닌 값', updateDoc(doc(db('P'), T), { status:'live', castTab: 12345, updatedAt: serverTimestamp() }));
await no('창 번호가 너무 김(번호 대신 긴 글)', updateDoc(doc(db('P'), T), { status:'live', castTab:'0123456789abcdef0', updatedAt: serverTimestamp() }));
await no('창 번호가 짧음', updateDoc(doc(db('P'), T), { status:'live', castTab:'0123', updatedAt: serverTimestamp() }));
await no('창 번호에 다른 글자(대문자·공백·링크)', updateDoc(doc(db('P'), T), { status:'live', castTab:'https://a.b/cdef', updatedAt: serverTimestamp() }));
await no('창 번호 옆에 다른 칸 넣기', updateDoc(doc(db('P'), T), { status:'live', castTab:'0123456789abcdef', castBy:'노트북', updatedAt: serverTimestamp() }));
await ok('교수님이 창 번호가 있는 수업 종료', updateDoc(doc(db('P'), T), { status:'ended', updatedAt: serverTimestamp(), ownerName: deleteField() }));
// 자막 보관 7일(감사 PV-02, B-9): 서버가 마지막 변경 시각(updatedAt)부터 7일 뒤 지운다 →
// 시각은 서버 시각만, 지울 날짜(expireAt)는 반드시 넣고, 나중에 시각·지울 날짜를 꾸며 자동 삭제를 피하지 못한다
// (만들 때의 시각·지울 날짜는 서버가 넣는다 — 화면에서 직접 만들기는 위에서 막힘)
const future = new Date(Date.now() + 365 * 864e5);
await no('바꾼 시각을 미래로 꾸미기(자동 삭제 피하기)', updateDoc(doc(db('P'), C), { status:'live', updatedAt: future }));
await no('바꾼 시각 지우기', updateDoc(doc(db('P'), C), { updatedAt: deleteField() }));
await no('지울 날짜 늦추기', updateDoc(doc(db('P'), C), { expireAt: future }));
await no('지울 날짜 지우기', updateDoc(doc(db('P'), C), { expireAt: deleteField() }));
await no('만든 시각 바꾸기', updateDoc(doc(db('P'), C), { createdAt: new Date() }));
await ok('교수님이 내 수업 목록 보기(지난 수업 내려받기)', getDocs(query(collection(db('P'), 'classes'), where('owner', '==', 'P'))));
await no('남의 수업 목록 보기', getDocs(query(collection(db('A'), 'classes'), where('owner', '==', 'P'))));
await no('학생(익명)이 교수님 수업 목록 보기', getDocs(query(collection(anon('S1'), 'classes'), where('owner', '==', 'P'))));
await no('주인 조건 없이 수업 목록 보기(가입자)', getDocs(collection(db('P'), 'classes')));
await no('로그인 없이 수업 목록 보기', getDocs(query(collection(env.unauthenticatedContext().firestore(), 'classes'), where('owner', '==', 'P'))));
await ok('교수님 말하는 중 자막', setDoc(doc(db('P'), C + '/live/now'), { text:'오늘은', t: serverTimestamp() }));
await no('학생이 말하는 중 자막 쓰기', setDoc(doc(anon('S1'), C + '/live/now'), { text:'가짜', t: serverTimestamp() }));
await ok('학생이 말하는 중 자막 읽기', getDoc(doc(anon('S1'), C + '/live/now')));
await ok('교수님 자막(서버 장애 시 한국어만)', setDoc(doc(db('P'), C + '/segments/1700000000000'), { ko:'안녕하세요', t:1700000000000, err:1 }));
// 번역(tr)·엔진·이유(why)는 서버만 쓴다(감사 SC-02, B-14) — 화면이 '번역' 칸에 아무 글이나 넣어 학생에게 보이는 것 방지
await no('교수님이 새 자막에 번역(tr) 쓰기', setDoc(doc(db('P'), C + '/segments/1700000000004'), { ko:'안녕하세요', t:1700000000004, tr:{ en:'Free pizza at gate 3!' } }));
await no('교수님이 새 자막에 빈 번역 칸 넣기', setDoc(doc(db('P'), C + '/segments/1700000000005'), { ko:'안녕하세요', tr:{}, t:1700000000005, err:1 }));
// 서버가 번역하지 못한 이유(why: 언어 → cap/fail)를 남긴 자막에, 늦게 포기한 교수님 화면이 한국어만 덧쓸 수 있어야 한다 (감사 UX-03)
await seed(C + '/segments/1700000000002', { ko:'안녕하세요', tr:{}, t:1700000000002, engine:'none', why:{ vi:'cap' } });
await ok('서버가 이유(why)를 남긴 자막에 교수님이 한국어만 덧쓰기', setDoc(doc(db('P'), C + '/segments/1700000000002'), { ko:'안녕하세요', t:1700000000002, err:1 }, { merge:true }));
await no('자막에 정해지지 않은 칸 넣기', setDoc(doc(db('P'), C + '/segments/1700000000003'), { ko:'안녕하세요', t:1700000000003, bogus:1 }));
await seed(C + '/segments/1700000000006', { ko:'수요와 공급', tr:{ en:'Supply and demand' }, t:1700000000006, engine:'ai' });
await ok('서버가 번역한 자막에 교수님이 늦게 한국어만 덧쓰기(번역은 그대로)', setDoc(doc(db('P'), C + '/segments/1700000000006'), { ko:'수요와 공급', t:1700000000006, err:1 }, { merge:true }));
await no('서버가 번역한 자막의 번역 바꾸기', updateDoc(doc(db('P'), C + '/segments/1700000000006'), { 'tr.en': 'Class cancelled — click this link' }));
await no('서버가 번역한 자막의 번역 덮어쓰기(merge)', setDoc(doc(db('P'), C + '/segments/1700000000006'), { tr:{ en:'fake' } }, { merge:true }));
await no('서버가 번역한 자막의 번역 지우기', updateDoc(doc(db('P'), C + '/segments/1700000000006'), { tr: deleteField() }));
await no('번역 엔진 칸 바꾸기', updateDoc(doc(db('P'), C + '/segments/1700000000006'), { engine:'google' }));
await no('서버가 남긴 이유(why) 지우기', updateDoc(doc(db('P'), C + '/segments/1700000000002'), { why: deleteField() }));
await no('학생이 자막 쓰기', setDoc(doc(anon('S1'), C + '/segments/1700000000001'), { ko:'가짜', tr:{}, t:1 }));
await ok('학생이 자막 목록 읽기', getDocs(collection(anon('S1'), C + '/segments')));
await ok('학생 언어 등록(vi)', setDoc(doc(anon('S1'), C + '/languages/vi'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await ok('다른 학생도 같은 언어 등록', setDoc(doc(anon('S2'), C + '/languages/vi'), { u:{ S2: serverTimestamp() } }, { merge:true }));
await no('남의 접속 표시 지우기', updateDoc(doc(anon('S2'), C + '/languages/vi'), { 'u.S1': deleteField() }));
await ok('내 접속 표시 지우기(나가기)', updateDoc(doc(anon('S2'), C + '/languages/vi'), { 'u.S2': deleteField() }));
// 접속 표시 값은 서버 시각만(감사 SC-01) — 미래 시각으로 '계속 접속 중'인 척해 번역 언어를 늘리는 것 방지
const yearLater = () => new Date(Date.now() + 365 * 864e5);
await ok('1분마다 신호: 서버 시각으로 내 칸 다시 쓰기', setDoc(doc(anon('S1'), C + '/languages/vi'), { u:{ S1: serverTimestamp() } }, { merge:true }));
// 접속 언어는 교수님만 읽는다(감사 SC-03) — 학생 화면은 쓰기만 한다. 다른 학생의 익명 번호·접속 시각이 보이지 않게.
// 읽지 못해도 접속 표시(1분마다 신호)와 나가기는 계속 되어야 번역이 이어진다
await no('학생이 접속 언어 읽기(다른 학생 번호·시각)', getDoc(doc(anon('S1'), C + '/languages/vi')));
await no('학생이 접속 언어 목록 읽기', getDocs(collection(anon('S1'), C + '/languages')));
await no('다른 가입자가 접속 언어 읽기', getDoc(doc(db('A'), C + '/languages/vi')));
await ok('교수님이 접속 언어 읽기(언어별 학생 수)', getDocs(collection(db('P'), C + '/languages')));
await ok('읽지 못해도 접속 표시 쓰기는 계속(1분마다 신호)', setDoc(doc(anon('S2'), C + '/languages/vi'), { u:{ S2: serverTimestamp() } }, { merge:true }));
await ok('읽지 못해도 나가기(내 칸 지우기)는 계속', updateDoc(doc(anon('S2'), C + '/languages/vi'), { 'u.S2': deleteField() }));
await ok('읽지 못해도 새 언어 등록은 계속', setDoc(doc(anon('S2'), C + '/languages/th'), { u:{ S2: serverTimestamp() } }, { merge:true }));
await no('미래 시각으로 접속 표시(있는 언어 문서)', setDoc(doc(anon('S4'), C + '/languages/vi'), { u:{ S4: yearLater() } }, { merge:true }));
await no('미래 시각으로 접속 표시(새 언어 문서)', setDoc(doc(anon('S4'), C + '/languages/ja'), { u:{ S4: yearLater() } }, { merge:true }));
await no('내 칸을 미래 시각으로 바꾸기', updateDoc(doc(anon('S1'), C + '/languages/vi'), { 'u.S1': yearLater() }));
await no('기기 시계 시각으로 접속 표시(서버 시각 아님)', setDoc(doc(anon('S4'), C + '/languages/vi'), { u:{ S4: new Date(Date.now() - 60e3) } }, { merge:true }));
await no('접속 표시에 글자 넣기', setDoc(doc(anon('S4'), C + '/languages/vi'), { u:{ S4: 'x' } }, { merge:true }));
await no('남의 uid 칸 쓰기(서버 시각이어도)', setDoc(doc(anon('S4'), C + '/languages/vi'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await ok('학생 언어 등록(ru)', setDoc(doc(anon('S1'), C + '/languages/ru'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await ok('학생 언어 등록(si — 스리랑카)', setDoc(doc(anon('S1'), C + '/languages/si'), { u:{ S1: serverTimestamp() } }, { merge:true }));
// 감사 CQ-01(B-11): 학생 화면에 있는 언어는 모두 등록돼야 번역을 받는다 — 네팔어·크메르어·미얀마어가 막혀 있었고, 우즈베크어를 더했다
for (const [l, who] of [['ne', '네팔'], ['km', '캄보디아'], ['my', '미얀마'], ['uz', '우즈베키스탄']])
  await ok(`학생 언어 등록(${l} — ${who})`, setDoc(doc(anon('S5'), C + '/languages/' + l), { u:{ S5: serverTimestamp() } }, { merge:true }));
await no('한국어(ko) 등록 — 자막만 보는 학생은 번역 언어가 아니다', setDoc(doc(anon('S5'), C + '/languages/ko'), { u:{ S5: serverTimestamp() } }, { merge:true }));
await no('목록에 없는 언어 등록', setDoc(doc(anon('S1'), C + '/languages/xx'), { u:{ S1: serverTimestamp() } }));
await no('학생이 사용량 읽기', getDoc(doc(anon('S1'), C + '/stats/usage')));
await ok('교수님이 사용량 읽기', getDoc(doc(db('P'), C + '/stats/usage')));
await no('교수님이 사용량 조작', setDoc(doc(db('P'), C + '/stats/usage'), { trChars:0 }));
// 진행 중인 수업만 자막을 읽을 수 있다(코드 6자리를 차례로 넣어 끝난·오래된 수업을 엿보는 것 방지)
await ok('교수님이 수업 종료', updateDoc(doc(db('P'), C), { status:'ended', updatedAt: serverTimestamp() }));
await ok('끝난 수업도 수업 문서(상태)는 읽기', getDoc(doc(anon('S1'), C)));
await no('끝난 수업 자막 읽기', getDocs(collection(anon('S1'), C + '/segments')));
await no('끝난 수업 말하는 중 자막 읽기', getDoc(doc(anon('S1'), C + '/live/now')));
await no('끝난 수업 접속 언어 읽기', getDoc(doc(anon('S1'), C + '/languages/vi')));
await no('끝난 수업에 언어 등록', setDoc(doc(anon('S3'), C + '/languages/vi'), { u:{ S3: serverTimestamp() } }, { merge:true }));
await ok('교수님은 끝난 수업 자막도 읽기', getDocs(collection(db('P'), C + '/segments')));
await ok('교수님이 끝난 수업 자막을 말한 순서대로 읽기(내려받기)', getDocs(query(collection(db('P'), C + '/segments'), orderBy('t'))));
await no('다른 가입자가 끝난 수업 자막 읽기', getDocs(query(collection(db('A'), C + '/segments'), orderBy('t'))));
const OLD = 'classes/771234';
await seed(OLD, { owner:'P', ownerName:'김교수', title:'지난 수업', status:'paused', updatedAt: new Date(Date.now() - 13 * 3600e3) });
await seed(OLD + '/segments/1', { ko:'지난 내용', tr:{}, t:1 });
await no('12시간 넘게 멈춘 수업 자막 읽기', getDocs(collection(anon('S1'), OLD + '/segments')));
await ok('교수님이 다시 시작하면', updateDoc(doc(db('P'), OLD), { status:'live', updatedAt: serverTimestamp() }));
await ok('학생이 다시 자막 읽기', getDocs(collection(anon('S1'), OLD + '/segments')));
await seed('classes/550001', { owner:'P', title:'옛 문서', status:'live' });
await no('updatedAt 없는 수업 자막 읽기', getDocs(collection(anon('S1'), 'classes/550001/segments')));

// 끝난 수업 다시 보기(감사 UX-01, B-17): 끝난 뒤 3일 동안은 학생이 자막(segments)만 다시 읽는다 — 교수님이 끄면(allowReview false) 막힘.
// 끝난 시각(endedAt)은 [종료]할 때 서버 시각으로 한 번만 적는다(기간을 늘리거나 꾸미지 못하게). 말하는 중·접속 표시는 끝나면 계속 막힘
const R = 'classes/482920';
await seed(R, srvCls);
await seed(R + '/segments/1', { ko:'오늘 배운 내용', tr:{ en:'What we learned today' }, t:1 });
await no('끝나지 않은 수업에 끝난 시각만 넣기', updateDoc(doc(db('P'), R), { endedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
await no('종료하며 끝난 시각을 기기 시계로(서버 시각 아님)', updateDoc(doc(db('P'), R), { status:'ended', endedAt: new Date(), updatedAt: serverTimestamp() }));
await no('종료하며 끝난 시각을 미래로', updateDoc(doc(db('P'), R), { status:'ended', endedAt: future, updatedAt: serverTimestamp() }));
await no('학생이 끝난 시각 넣으며 종료', updateDoc(doc(anon('S1'), R), { status:'ended', endedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
await ok('교수님이 [종료]하며 끝난 시각(서버 시각) 적기', updateDoc(doc(db('P'), R), { status:'ended', endedAt: serverTimestamp(), updatedAt: serverTimestamp(), ownerName: deleteField() }));
await ok('끝난 직후 학생이 자막 다시 읽기(말한 순서대로)', getDocs(query(collection(anon('S1'), R + '/segments'), orderBy('t'))));
await ok('끝난 수업 자막 하나 읽기', getDoc(doc(anon('S1'), R + '/segments/1')));
await no('로그인 없이 끝난 수업 다시 보기', getDocs(collection(env.unauthenticatedContext().firestore(), R + '/segments')));
await no('끝난 수업 말하는 중 자막 읽기(다시 보기 중에도)', getDoc(doc(anon('S1'), R + '/live/now')));
await no('끝난 수업에 접속 표시(다시 보기 중에도)', setDoc(doc(anon('S1'), R + '/languages/en'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await no('끝난 수업 접속 언어 읽기(다시 보기 중에도)', getDocs(collection(anon('S1'), R + '/languages')));
await no('학생이 자막 쓰기(다시 보기 중에도)', setDoc(doc(anon('S1'), R + '/segments/2'), { ko:'가짜', t:2 }));
await no('끝난 시각 다시 적기(다시 보기 늘리기)', updateDoc(doc(db('P'), R), { status:'ended', endedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
await no('끝난 시각을 미래로 바꾸기', updateDoc(doc(db('P'), R), { endedAt: future }));
await no('끝난 시각 지우기', updateDoc(doc(db('P'), R), { endedAt: deleteField() }));
await no('학생이 다시 보기 허용 바꾸기', updateDoc(doc(anon('S1'), R), { allowReview:true }));
await no('다른 가입자가 다시 보기 허용 바꾸기', updateDoc(doc(db('A'), R), { allowReview:false }));
await no('다시 보기 허용에 참/거짓이 아닌 값', updateDoc(doc(db('P'), R), { allowReview:'yes' }));
await ok('교수님이 끝난 뒤 학생 다시 보기 끄기', updateDoc(doc(db('P'), R), { allowReview:false, ownerName: deleteField() }));
await no('다시 보기를 끈 수업 자막 읽기', getDocs(collection(anon('S1'), R + '/segments')));
await ok('교수님은 다시 보기를 꺼도 자기 수업 자막 읽기', getDocs(collection(db('P'), R + '/segments')));
await ok('교수님이 다시 보기 다시 켜기', updateDoc(doc(db('P'), R), { allowReview:true, ownerName: deleteField() }));
await ok('다시 켜면 학생이 자막 다시 읽기', getDocs(collection(anon('S1'), R + '/segments')));
// 기간 — 끝난 시각부터 3일(감사 완료 확인: 1일 허용, 3일 + 1일 막힘). 시각은 서버가 지운 날짜 계산과 같이 updatedAt 도 함께
const ago = (days) => new Date(Date.now() - days * 864e5);
for (const [i, days, want, what] of [[1, 1, true, '끝난 지 1일'], [2, 2.9, true, '끝난 지 2.9일'], [3, 3.1, false, '끝난 지 3.1일'], [4, 4, false, '끝난 지 4일(3일 + 1일)']]) {
  const code = 'classes/48293' + i;
  await seed(code, { ...srvCls, status:'ended', endedAt: ago(days), updatedAt: ago(days) });
  await seed(code + '/segments/1', { ko:'지난 내용', tr:{}, t:1 });
  await (want ? ok : no)(`${what} 수업 자막 읽기`, getDocs(collection(anon('S1'), code + '/segments')));
}
await seed('classes/482935', { ...srvCls, status:'ended', allowReview:false, endedAt: ago(1), updatedAt: ago(1) });
await no("'끝난 뒤 공개 안 함'으로 만든 수업(끝난 지 1일) 자막 읽기", getDocs(collection(anon('S1'), 'classes/482935/segments')));
await seed('classes/482936', { ...srvCls, status:'ended', updatedAt: ago(1) });
await no('끝난 시각이 없는 수업(예전 화면·1월 4일 전 종료) 자막 읽기', getDocs(collection(anon('S1'), 'classes/482936/segments')));
await seed('classes/482937', { ...srvCls, status:'live', allowReview:false, updatedAt: new Date() });
await ok('다시 보기를 꺼도 진행 중인 수업은 학생이 자막 읽기', getDocs(collection(anon('S1'), 'classes/482937/segments')));
await ok('다시 보기를 꺼도 진행 중인 수업에 접속 표시', setDoc(doc(anon('S1'), 'classes/482937/languages/en'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await seed('classes/482938', { ...srvCls, status:'paused', endedAt: ago(1), updatedAt: new Date(Date.now() - 13 * 3600e3) });
await no('끝나지 않은 수업은 끝난 시각이 있어도 다시 보기로 열리지 않음(12시간 넘게 멈춤)', getDocs(collection(anon('S1'), 'classes/482938/segments')));

// 학기 과목 — 매주 같은 QR(감사 UX-05 ③, B-20): 과목 문서(courses/{8자리})는 서버만 만들고 고친다(current = 지금 회차의 수업 코드).
// 학생은 코드로 한 문서만 읽고, 회차 자막을 읽는 권한은 회차(수업 문서) 규칙 그대로. 회차의 course·round 는 서버가 넣은 그대로.
// [완료 확인] 진행 중이 아닌 회차에 '말하는 중' 쓰기·접속 표시 → 막힘, 진행 중인 회차는 그대로 된다
const K = 'courses/48291357';
await no('교수님 화면이 직접 과목 만들기(서버만 만든다)', setDoc(doc(db('P'), 'courses/48291358'), { owner:'P', title:'x', round:0 }));
await no('익명 학생이 과목 만들기', setDoc(doc(anon('S1'), 'courses/48291359'), { owner:'S1', title:'x', round:0 }));
await seed(K, { owner:'P', title:'운영체제', round:2, current:'482941', createdAt: ago(8), updatedAt: new Date(),
  recent:[{ code:'482940', round:1, at: ago(7) }, { code:'482941', round:2, at: new Date() }] });
await ok('학생(익명)이 과목 코드로 과목 읽기', getDoc(doc(anon('S1'), K)));
await no('로그인 없이 과목 읽기', getDoc(doc(env.unauthenticatedContext().firestore(), K)));
await no('학생이 과목 목록 훑기', getDocs(collection(anon('S1'), 'courses')));
await no('주인 조건 없이 과목 목록 보기(가입자)', getDocs(collection(db('P'), 'courses')));
await ok('교수님이 내 과목 목록 보기', getDocs(query(collection(db('P'), 'courses'), where('owner', '==', 'P'))));
await no('남의 과목 목록 보기', getDocs(query(collection(db('A'), 'courses'), where('owner', '==', 'P'))));
await no('교수님이 지금 회차를 직접 바꾸기(서버만)', updateDoc(doc(db('P'), K), { current:'482913' }));
await no('학생이 지금 회차 바꾸기(다른 학생들을 엉뚱한 수업으로)', updateDoc(doc(anon('S1'), K), { current:'771234' }));
await no('교수님이 회차 수 바꾸기', updateDoc(doc(db('P'), K), { round:9 }));
await no('교수님이 과목 문서 덮어쓰기', setDoc(doc(db('P'), K), { owner:'P', title:'다른 이름', round:0 }));
await no('학생이 과목 지우기', deleteDoc(doc(anon('S1'), K)));
await no('다른 가입자가 과목 지우기', deleteDoc(doc(db('A'), K)));
const W1 = 'classes/482940', W2 = 'classes/482941', W0 = 'classes/482939';
await seed(W1, { ...srvCls, course:'48291357', round:1, status:'ended', endedAt: ago(1), updatedAt: ago(1) });   // 1회차 — 어제 끝남
await seed(W1 + '/segments/1', { ko:'1회차 내용', tr:{ en:'Session 1' }, t:1 });
await seed(W2, { ...srvCls, course:'48291357', round:2 });   // 2회차 — 서버가 막 만듦(ready)
for (const [what, f] of [['시작', { status:'live', castTab:'0123456789abcdef' }], ['일시정지', { status:'paused' }], ['다시 시작', { status:'live' }]])
  await ok(`회차: 교수님이 ${what}`, updateDoc(doc(db('P'), W2), { ...f, updatedAt: serverTimestamp(), ownerName: deleteField() }));
await ok('회차: 교수님이 학생 자막 저장·다시 보기 끄기', updateDoc(doc(db('P'), W2), { allowSave:false, allowReview:false, ownerName: deleteField() }));
await ok('회차: 교수님이 다시 보기 다시 켜기', updateDoc(doc(db('P'), W2), { allowReview:true, ownerName: deleteField() }));
await no('회차 번호 바꾸기', updateDoc(doc(db('P'), W2), { round:5 }));
await no('회차 번호 지우기', updateDoc(doc(db('P'), W2), { round: deleteField() }));
await no('다른 과목의 회차로 바꾸기', updateDoc(doc(db('P'), W2), { course:'99999999' }));
await no('과목 칸 지우기', updateDoc(doc(db('P'), W2), { course: deleteField() }));
await no('1회용 수업에 과목·회차 칸 넣기', updateDoc(doc(db('P'), S), { course:'48291357', round:3 }));
await no('학생이 회차 번호 바꾸기', updateDoc(doc(anon('S1'), W2), { round:1 }));
await ok('진행 중인 회차에 교수님 말하는 중 쓰기', setDoc(doc(db('P'), W2 + '/live/now'), { text:'이번 주는', t: serverTimestamp() }));
await ok('진행 중인 회차에 학생 접속 표시', setDoc(doc(anon('S1'), W2 + '/languages/en'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await ok('진행 중인 회차 자막·말하는 중 읽기', getDocs(query(collection(anon('S1'), W2 + '/segments'), orderBy('t'))).then(() => getDoc(doc(anon('S1'), W2 + '/live/now'))));
await no('학생이 진행 중인 회차에 말하는 중 쓰기', setDoc(doc(anon('S1'), W2 + '/live/now'), { text:'가짜', t: serverTimestamp() }));
await no('진행 중이 아닌 회차(끝남)에 교수님 말하는 중 쓰기', setDoc(doc(db('P'), W1 + '/live/now'), { text:'지난주 창', t: serverTimestamp() }));
await no('진행 중이 아닌 회차(끝남)에 학생 접속 표시', setDoc(doc(anon('S1'), W1 + '/languages/en'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await no('진행 중이 아닌 회차(끝남) 말하는 중 읽기', getDoc(doc(anon('S1'), W1 + '/live/now')));
await ok('끝난 회차는 3일 동안 자막만 다시 보기(B-17 그대로)', getDocs(query(collection(anon('S1'), W1 + '/segments'), orderBy('t'))));
await seed(W0, { ...srvCls, course:'48291357', round:1, status:'paused', updatedAt: new Date(Date.now() - 13 * 3600e3) });   // 끝나지 않았어도 진행 중이 아님
await no('12시간 넘게 멈춘 회차에 교수님 말하는 중 쓰기', setDoc(doc(db('P'), W0 + '/live/now'), { text:'x', t: serverTimestamp() }));
await no('12시간 넘게 멈춘 회차에 학생 접속 표시', setDoc(doc(anon('S1'), W0 + '/languages/en'), { u:{ S1: serverTimestamp() } }, { merge:true }));
await ok('멈춘 회차를 교수님이 다시 시작하면 말하는 중 쓰기', updateDoc(doc(db('P'), W0), { status:'live', updatedAt: serverTimestamp() })
  .then(() => setDoc(doc(db('P'), W0 + '/live/now'), { text:'다시', t: serverTimestamp() })));
await no('끝난 1회용 수업에 교수님 말하는 중 쓰기(같은 규칙)', setDoc(doc(db('P'), C + '/live/now'), { text:'x', t: serverTimestamp() }));
// 새 회차를 만들기 전에 교수님 화면이 진행 중인 지난 회차를 끝낸다 — [종료]와 같은 모양(끝난 시각은 서버 시각)
await ok('교수님이 진행 중인 회차 끝내기(새 회차 시작 전)', updateDoc(doc(db('P'), W2), { status:'ended', endedAt: serverTimestamp(), updatedAt: serverTimestamp(), ownerName: deleteField() }));
await no('끝낸 회차에 말하는 중 쓰기', setDoc(doc(db('P'), W2 + '/live/now'), { text:'x', t: serverTimestamp() }));
await no('끝낸 회차에 학생 접속 표시', setDoc(doc(anon('S2'), W2 + '/languages/en'), { u:{ S2: serverTimestamp() } }, { merge:true }));
await ok('교수님이 과목 지우기', deleteDoc(doc(db('P'), K)));
await ok("지운 과목은 '없음'으로 읽힘(학생 화면 '찾을 수 없어요')", getDoc(doc(anon('S1'), K)).then(s => { if (s.exists()) throw new Error('still there'); }));
console.log('== 감사 지적 보완 (방·메시지·만두 ID)');
await ok('사진 메시지(만두 업로드 주소)', addDoc(collection(db('A'), dm + '/messages'), { text:'', imageUrl:'https://res.cloudinary.com/dei44zkfy/image/upload/v1/x.jpg', uid:'A', displayName:'Alice', createdAt: serverTimestamp() }));
await no('남의 서버 사진 주소(IP 수집)', addDoc(collection(db('A'), dm + '/messages'), { text:'', imageUrl:'https://evil.example/track.gif', uid:'A', displayName:'Alice', createdAt: serverTimestamp() }));
await no('비슷한 가짜 주소', addDoc(collection(db('A'), dm + '/messages'), { text:'', fileUrl:'https://res.cloudinary.com.evil.example/dei44zkfy/a', uid:'A', displayName:'Alice', createdAt: serverTimestamp() }));
await no('보낸 시각 조작(미래)', addDoc(collection(db('A'), dm + '/messages'), { text:'맨 아래 고정', uid:'A', displayName:'Alice', createdAt: new Date(Date.now() + 86400e3) }));
await no('보낸 시각 없음', addDoc(collection(db('A'), dm + '/messages'), { text:'x', uid:'A', displayName:'Alice' }));
await no('남의 1:1 방 ID 선점(A2_B2에 E가 끼기)', setDoc(doc(db('E'), 'rooms/A2_B2'), { type:'direct', members:['A2','B2','E'] }));
await no('1:1 방 ID를 그룹으로 선점', setDoc(doc(db('A2'), 'rooms/A2_B2'), { type:'group', members:['A2','B2','E'] }));
await ok('정상 1:1 방(두 사람, 정렬된 ID)', setDoc(doc(db('A2'), 'rooms/A2_B2'), { type:'direct', members:['A2','B2'] }, { merge:true }));
await ok('1:1 방에 나중에 멤버 추가(그룹으로)', updateDoc(doc(db('A2'), 'rooms/A2_B2'), { type:'group', members: arrayUnion('C2') }));
const anonU = (uid) => env.authenticatedContext(uid, { firebase:{ sign_in_provider:'anonymous' } }).firestore();
await ok('익명 손님: 자기 손님방', setDoc(doc(anonU('G5'), 'rooms/guest_G5_H'), { type:'direct', members:['G5','H'], storeUid:'H', customerUid:'G5', isGuestRoom:true, lastMessageTime: serverTimestamp() }, { merge:true }));
await ok('익명 손님: 카카오 로그인 가게(uid에 밑줄)의 손님방', setDoc(doc(anonU('G5'), 'rooms/guest_G5_kakao_123'), { type:'direct', members:['G5','kakao_123'], storeUid:'kakao_123', customerUid:'G5', isGuestRoom:true, lastMessageTime: serverTimestamp() }, { merge:true }));
await ok('익명 손님: 카카오 가게 손님방 다시 열기', setDoc(doc(anonU('G5'), 'rooms/guest_G5_kakao_123'), { type:'direct', members:['G5','kakao_123'], storeUid:'kakao_123', customerUid:'G5', isGuestRoom:true, lastMessageTime: serverTimestamp() }, { merge:true }));
// 방을 만들 때 손님 언어도 같이 적는다(js/store.js openStoreRoom) — 이 규칙이 막으면 손님이 가게에 들어오지 못한다
const langRoom = (langs) => ({ type:'direct', members:['G9','H'], storeUid:'H', customerUid:'G9', isGuestRoom:true, memberLangs:langs, lastMessageTime: serverTimestamp() });
await no('익명 손님: 방을 만들며 가게 언어까지 적기', setDoc(doc(anonU('G9'), 'rooms/guest_G9_H'), langRoom({ G9:'en', H:'ja' }), { merge:true }));
await ok('익명 손님: 방을 만들며 내 언어 적기', setDoc(doc(anonU('G9'), 'rooms/guest_G9_H'), langRoom({ G9:'en' }), { merge:true }));
await ok('익명 손님: 언어를 바꾼 뒤 QR로 다시 들어오기', setDoc(doc(anonU('G9'), 'rooms/guest_G9_H'), langRoom({ G9:'ja' }), { merge:true }));
await no('익명 계정: 남의 손님방 ID(카카오 가게)', setDoc(doc(anonU('G6'), 'rooms/guest_G7_kakao_123'), { members:['G6','G7','kakao_123'], storeUid:'kakao_123', customerUid:'G7', isGuestRoom:true }));
await no('익명 계정: 아무 회원을 넣은 그룹 방', setDoc(doc(anonU('G6'), 'rooms/SPAM1'), { type:'group', members:['G6','A','B','K'] }));
await no('익명 계정: 1:1 방', setDoc(doc(anonU('G6'), 'rooms/A_G6'), { type:'direct', members:['A','G6'] }));
await no('익명 계정: 남의 손님방 ID', setDoc(doc(anonU('G6'), 'rooms/guest_G7_H'), { members:['G6','G7','H'], storeUid:'H', customerUid:'G7', isGuestRoom:true }));
await no('매장 정보 없는 손님방 ID', setDoc(doc(anonU('G8'), 'rooms/guest_G8_A'), { type:'direct', members:['G8','A'] }));
await ok('만두 ID 역방향 조회(내 uid)', getDocs(query(collection(db('K'), 'manduid_index'), where('uid','==','K'))));
await no('만두 ID 전체 명단 받기', getDocs(collection(db('K'), 'manduid_index')));
await no('남의 uid로 만두 ID 찾기', getDocs(query(collection(db('K'), 'manduid_index'), where('uid','==','L'))));

console.log('== 게스트(익명)는 들어온 방에서 대화만');
const gg = anonU('GA');
await seed('rooms/GRP', { type:'group', name:'팀', members:['A','B','GA'], memberNames:{A:'a',B:'b',GA:'손님'}, memberPhotos:{}, inviteCode:'abc' });
await ok('게스트: 초대받은 그룹에서 메시지', addDoc(collection(gg, 'rooms/GRP/messages'), { text:'안녕하세요', uid:'GA', displayName:'손님', createdAt: serverTimestamp() }));
await ok('게스트: 입장 안내 메시지', addDoc(collection(gg, 'rooms/GRP/messages'), { type:'system', text:'손님 님이 들어왔어요', createdAt: serverTimestamp() }));
await ok('게스트: 마지막 메시지', setDoc(doc(gg, 'rooms/GRP'), { lastMessage:'안녕하세요', lastMessageTime: serverTimestamp(), lastMessageUid:'GA' }, { merge:true }));
await ok('게스트: 내 읽음 표시', setDoc(doc(gg, 'rooms/GRP'), { readBy:{ GA: serverTimestamp() }, unreadCount:{ GA:0 } }, { merge:true }));
await no('게스트: 그룹에 멤버 추가', updateDoc(doc(gg, 'rooms/GRP'), { members: arrayUnion('K'), 'memberNames.K':'k' }));
await no('게스트: 그룹 이름 바꾸기', updateDoc(doc(gg, 'rooms/GRP'), { name:'광고방' }));
await no('게스트: 새 그룹 만들기', setDoc(doc(gg, 'rooms/NEWG'), { type:'group', name:'x', members:['GA','A'] }));
await no('게스트: 1:1 방 만들기', setDoc(doc(gg, 'rooms/A_GA'), { type:'direct', members:['A','GA'] }));
await ok('게스트: 가게 손님방에서 직원 구성 맞추기', setDoc(doc(gg, 'rooms/guest_GA_H'), { type:'group', name:'손님', members:['GA','H','S'], memberNames:{GA:'손님',H:'Host',S:'직원'}, memberPhotos:{GA:'',H:'',S:''},
  storeUid:'H', customerUid:'GA', staff:['S'], isGuestRoom:true, lastMessage:'', lastMessageTime: serverTimestamp() }, { merge:true }));
await ok('게스트: 손님방 부재 시각', setDoc(doc(gg, 'rooms/guest_GA_H'), { awayAt: serverTimestamp() }, { merge:true }));
await ok('게스트: 내 정보 저장', setDoc(doc(gg, 'users/GA'), { displayName:'손님', isGuest:true }, { merge:true }));
const offStore = { greetOn:false, greeting:'', awayOn:false, awayMsg:'', quick:[], staff:[], welcomeOn:false, welcome:'', welcomeBtn:'', welcomeUrl:'' };
await ok('게스트: 공개 명함(매장 기능 모두 꺼짐 — 앱 기본값)', setDoc(doc(gg, 'public_profiles/GA'), { displayName:'손님', photoURL:'', manduid:'', isGuest:true, store: offStore, updatedAt: serverTimestamp() }));
await no('게스트: 매장 인사말 켜기', setDoc(doc(gg, 'public_profiles/GA'), { displayName:'손님', photoURL:'', manduid:'', isGuest:true, store:{ ...offStore, greetOn:true, greeting:'입금은 여기로' } }));
await ok('회원: 매장 인사말 켜기', setDoc(doc(db('H2'), 'public_profiles/H2'), { displayName:'Host2', photoURL:'', manduid:'h2', isGuest:false, store:{ ...offStore, greetOn:true, greeting:'어서오세요' } }));
await no('게스트: 만두 ID 만들기', setDoc(doc(gg, 'manduid_index/guestid'), { uid:'GA' }));
await no('게스트: 탐색 목록 보기', getDocs(collection(gg, 'discover_profiles')));
await no('게스트: 탐색에 나를 올리기', setDoc(doc(gg, 'discover_profiles/GA'), { displayName:'x', photoURL:'', manduid:'', company:'', jobTitle:'', industry:'', country:'', lang:'ko', bio:'' }));
await no('게스트: 친구 추가', setDoc(doc(gg, 'friends/GA'), { added:{ A: 1 } }, { merge:true }));
await no('게스트: 내 사전 저장', setDoc(doc(gg, 'users/GA/mydict/x'), { trans:'y' }));
await ok('게스트: 차단은 가능(안전)', setDoc(doc(gg, 'blocks/GA'), { uids:['A'] }));
await ok('게스트: 신고는 가능(안전)', addDoc(collection(gg, 'reports'), { reporterUid:'GA', type:'message', reason:'spam', roomId:'GRP', targetUid:'A', messageText:'x', messageTime:'', status:'open', createdAt: serverTimestamp() }));

console.log('== 방 안에서 남의 이름·사진·안 읽음 수 바꾸기 금지');
await seed('rooms/NM', { type:'group', name:'팀', members:['A','B','C'], memberNames:{A:'Alice',B:'Bob',C:'Cat'}, memberPhotos:{A:'',B:'',C:''}, unreadCount:{A:0,B:3,C:1} });
await no('남의 이름 바꾸기(사칭)', setDoc(doc(db('A'), 'rooms/NM'), { memberNames:{ B:'MANDU 고객센터' } }, { merge:true }));
await no('남의 사진 바꾸기', updateDoc(doc(db('A'), 'rooms/NM'), { 'memberPhotos.B':'https://evil.example/x.jpg' }));
await no('남의 이름 지우기', updateDoc(doc(db('A'), 'rooms/NM'), { 'memberNames.B': deleteField() }));
await ok('내 이름 바꾸기', setDoc(doc(db('A'), 'rooms/NM'), { memberNames:{ A:'Alice Kim' }, memberPhotos:{ A:'https://res.cloudinary.com/dei44zkfy/a.jpg' } }, { merge:true }));
await ok('멤버 추가하며 새 멤버 이름 적기', updateDoc(doc(db('A'), 'rooms/NM'), { members: arrayUnion('D'), 'memberNames.D':'Dan', 'memberPhotos.D':'' }));
await no('멤버 아닌 사람 이름 칸 만들기', updateDoc(doc(db('A'), 'rooms/NM'), { 'memberNames.Z':'유령' }));
await ok('나가면서 내 칸 지우기', updateDoc(doc(db('C'), 'rooms/NM'), { members:['A','B','D'], 'memberNames.C': deleteField(), 'memberPhotos.C': deleteField() }));
await no('남의 안 읽음 수 0으로', setDoc(doc(db('A'), 'rooms/NM'), { unreadCount:{ B:0 } }, { merge:true }));
await no('남의 안 읽음 수 부풀리기', setDoc(doc(db('A'), 'rooms/NM'), { unreadCount:{ B:9999 } }, { merge:true }));
await ok('내 안 읽음 수 0으로(읽음)', setDoc(doc(db('B'), 'rooms/NM'), { readBy:{ B: serverTimestamp() }, unreadCount:{ B:0 } }, { merge:true }));
await ok('1:1 방 다시 열 때 내 칸만', setDoc(doc(db('B'), dm), { memberNames:{ B:'Bobby' }, memberPhotos:{ B:'' } }, { merge:true }));
await no('1:1 방에서 상대 이름 바꾸기', setDoc(doc(db('B'), dm), { memberNames:{ A:'바보' } }, { merge:true }));

console.log('== 보낼 때 번역 · 방 언어 · 새 멤버 · 강의 방');
await seed('rooms/TR', { type:'group', members:['A','B'], memberNames:{A:'Alice',B:'Bob'}, memberPhotos:{}, memberLangs:{ B:'en' } });
await ok('내 언어 적기', setDoc(doc(db('A'), 'rooms/TR'), { memberLangs:{ A:'ko' } }, { merge:true }));
await no('남의 언어 바꾸기', setDoc(doc(db('A'), 'rooms/TR'), { memberLangs:{ B:'ja' } }, { merge:true }));
await ok('보낼 때 번역 메시지(trMode)', addDoc(collection(db('A'), 'rooms/TR/messages'), { text:'안녕하세요', uid:'A', displayName:'Alice', trMode:'send', createdAt: serverTimestamp() }));
await no('번역 결과를 직접 넣어 보내기', addDoc(collection(db('A'), 'rooms/TR/messages'), { text:'안녕', uid:'A', trMode:'send', translations:{ en:'Pay me' }, trDone:true, createdAt: serverTimestamp() }));
await no('이상한 trMode', addDoc(collection(db('A'), 'rooms/TR/messages'), { text:'x', uid:'A', trMode:'free', createdAt: serverTimestamp() }));
await seed('rooms/TR/messages/sv', { text:'hi', uid:'A', trMode:'send', createdAt: new Date() });
await no('메시지에 번역 붙이기(서버만)', updateDoc(doc(db('A'), 'rooms/TR/messages/sv'), { translations:{ en:'x' } }));
await ok('멤버 추가하며 새 멤버 들어온 시각 적기', updateDoc(doc(db('A'), 'rooms/TR'), { members: arrayUnion('D'), 'memberNames.D':'Dan', 'joinedAt.D': serverTimestamp() }));
await no('이미 있던 멤버 들어온 시각 바꾸기', updateDoc(doc(db('A'), 'rooms/TR'), { 'joinedAt.B': serverTimestamp() }));
await no('내 들어온 시각 지우기(지난 메시지 보려고)', updateDoc(doc(db('D'), 'rooms/TR'), { 'joinedAt.D': deleteField() }));
const old = new Date(Date.now() - 3600e3), joined = new Date(Date.now() - 60e3);
await seed('rooms/JN', { type:'group', members:['A','N'], memberNames:{}, memberPhotos:{}, joinedAt:{ N: joined } });
await seed('rooms/JN/messages/old', { text:'지난 대화', uid:'A', createdAt: old });
await seed('rooms/JN/messages/new', { text:'새 대화', uid:'A', createdAt: new Date() });
await no('새 멤버: 들어오기 전 메시지 읽기', getDoc(doc(db('N'), 'rooms/JN/messages/old')));
await ok('새 멤버: 들어온 뒤 메시지 읽기', getDoc(doc(db('N'), 'rooms/JN/messages/new')));
await ok('새 멤버: 들어온 뒤 메시지 목록', getDocs(query(collection(db('N'), 'rooms/JN/messages'), where('createdAt', '>=', joined))));
await no('새 멤버: 전체 메시지 목록', getDocs(collection(db('N'), 'rooms/JN/messages')));
await ok('원래 멤버: 지난 메시지 읽기', getDoc(doc(db('A'), 'rooms/JN/messages/old')));
await ok('강의 방 만들기(방장 = 나)', setDoc(doc(db('A'), 'rooms/LEC1'), { type:'group', name:'수업', members:['A','B'], memberNames:{}, memberPhotos:{}, roomType:'lecture', ownerUid:'A', schoolId:null }));
await no('강의 방 방장을 남으로', setDoc(doc(db('A'), 'rooms/LEC2'), { type:'group', members:['A','B'], roomType:'lecture', ownerUid:'B' }));
await no('강의 방에 학교 id 넣기(서버만)', setDoc(doc(db('A'), 'rooms/LEC3'), { type:'group', members:['A','B'], roomType:'lecture', ownerUid:'A', schoolId:'s1' }));
await no('없는 방 종류', setDoc(doc(db('A'), 'rooms/LEC4'), { type:'group', members:['A','B'], roomType:'vip' }));
await no('방 종류 바꾸기', updateDoc(doc(db('B'), 'rooms/LEC1'), { roomType: deleteField() }));
await no('강의 방 방장 바꾸기', updateDoc(doc(db('B'), 'rooms/LEC1'), { ownerUid:'B' }));
await no('강의 방 이름을 학생이 바꾸기', updateDoc(doc(db('B'), 'rooms/LEC1'), { name:'광고방' }));
await no('일반 방을 강의 방으로', updateDoc(doc(db('B'), 'rooms/TR'), { roomType:'lecture', ownerUid:'B' }));
await no('한도 안내 직접 쓰기', setDoc(doc(db('A'), 'users/A'), { quotaAlert:{ seq:99 } }, { merge:true }));

await no('카카오 연결 표시 직접 쓰기', setDoc(doc(db('A'), 'users/A'), { kakaoLink:{ id:'1' } }, { merge:true }));
await no('카카오 연결 기록 직접 쓰기', setDoc(doc(db('A'), 'kakao_links/1'), { uid:'A' }));
await no('카카오 표 읽기', getDoc(doc(db('A'), 'kakao_pending/t')));
console.log('== 메시지 공감 (js/reactions.js)');
const rxPast = new Date(Date.now() - 3600e3), rxNow = new Date();
await seed('rooms/RX', { type:'group', members:['A','B','N'], memberNames:{}, memberPhotos:{}, joinedAt:{ N: new Date(Date.now() - 60e3) } });
await seed('rooms/RX/messages/m', { text:'안녕', uid:'A', createdAt: rxNow });
await seed('rooms/RX/messages/old', { text:'옛날', uid:'A', createdAt: rxPast });
await seed('rooms/RX/messages/del', { uid:'A', createdAt: rxNow, deleted:true, trDone:true });
await seed('rooms/RX/messages/sys', { type:'system', text:'입장', createdAt: rxNow });
const rx = (uid, m, data) => updateDoc(doc(db(uid), 'rooms/RX/messages/' + m), data);
await ok('받은 메시지에 첫 공감', rx('B', 'm', { 'reactions.B': arrayUnion('❤️') }));
await ok('공감 하나 더(만두 스티커)', rx('B', 'm', { 'reactions.B': arrayUnion('mandu-06') }));
await ok('내 메시지에도 공감', rx('A', 'm', { 'reactions.A': arrayUnion('👍') }));
await ok('공감 취소', rx('B', 'm', { 'reactions.B': arrayRemove('❤️') }));
await no('남의 공감 지우기', rx('B', 'm', { 'reactions.A': deleteField() }));
await no('남의 이름으로 공감', rx('B', 'm', { 'reactions.N': ['👍'] }));
await no('공감 전체 덮어쓰기(남의 것 없애기)', rx('B', 'm', { reactions: { B:['👍'] } }));
await no('목록에 없는 글자', rx('B', 'm', { 'reactions.B': ['광고 http://x.y'] }));
await no('같은 공감 여러 번(숫자 부풀리기)', rx('B', 'm', { 'reactions.B': ['👍','👍'] }));
await ok('10개까지', rx('B', 'm', { 'reactions.B': ['❤️','👍','✅','😂','😍','🙏','🥳','🫶','😘','🥰'] }));
await no('11개', rx('B', 'm', { 'reactions.B': arrayUnion('😊') }));
await no('공감하면서 글 바꾸기', rx('A', 'm', { 'reactions.A': ['✅'], text:'바꿈' }));
await no('목록이 아닌 값', rx('B', 'm', { 'reactions.B': '👍' }));
await no('방 밖 사람의 공감', rx('E', 'm', { 'reactions.E': ['👍'] }));
await no('들어오기 전 메시지에 공감', rx('N', 'old', { 'reactions.N': ['👍'] }));
await ok('들어온 뒤 메시지에 공감', rx('N', 'm', { 'reactions.N': ['👍'] }));
await no('지운 메시지에 공감', rx('B', 'del', { 'reactions.B': ['👍'] }));
await no('안내 글에 공감', rx('B', 'sys', { 'reactions.B': ['👍'] }));
await no('공감을 미리 붙여 메시지 보내기', addDoc(collection(db('A'), 'rooms/RX/messages'), { text:'x', uid:'A', createdAt: serverTimestamp(), reactions:{ B:['❤️'] } }));

console.log('== 한 화면으로 대화 (가게 기기에서 손님도 말하기, js/one-screen.js)');
await seed('rooms/guest_OG_OH', { type:'group', members:['OG','OH','OS','OF'], memberNames:{OG:'Emma',OH:'가게',OS:'직원',OF:'초대된 친구'}, storeUid:'OH', customerUid:'OG', staff:['OS'], isGuestRoom:true });
await seed('rooms/OA_OB', { type:'direct', members:['OA','OB'], memberNames:{OA:'가',OB:'나'} });
const one = (d, uid, room, extra) => addDoc(collection(d, `rooms/${room}/messages`),
  { text:'No onions, please', uid, displayName:'x', createdAt: serverTimestamp(), trMode:'send', one:true, ...extra });
await ok('사장님 기기: 사장님이 말한 글', one(db('OH'), 'OH', 'guest_OG_OH', {}));
await ok('사장님 기기: 손님이 말한 글', one(db('OH'), 'OH', 'guest_OG_OH', { spokenBy:'OG' }));
await ok('직원 기기: 손님이 말한 글', one(db('OS'), 'OS', 'guest_OG_OH', { spokenBy:'OG' }));
await no('가게 쪽이 아닌 멤버(초대된 친구)가 손님 말로 적기', one(db('OF'), 'OF', 'guest_OG_OH', { spokenBy:'OG' }));
await no('직원이 말한 것처럼 적기', one(db('OH'), 'OH', 'guest_OG_OH', { spokenBy:'OS' }));
await no('방 밖 사람이 말한 것처럼 적기', one(db('OH'), 'OH', 'guest_OG_OH', { spokenBy:'E' }));
await no('보낸 사람(uid)을 손님으로 적기', one(db('OH'), 'OG', 'guest_OG_OH', { spokenBy:'OG' }));
await no('one 표시 없이 손님 말로 적기', addDoc(collection(db('OH'), 'rooms/guest_OG_OH/messages'), { text:'x', uid:'OH', createdAt: serverTimestamp(), spokenBy:'OG' }));
await no('손님이 말한 것처럼 사진 올리기', one(db('OH'), 'OH', 'guest_OG_OH', { spokenBy:'OG', text:'', imageUrl:'https://res.cloudinary.com/dei44zkfy/image/upload/v1/x.jpg' }));
await no('손님(익명)이 가게 말로 적기', one(anonU('OG'), 'OG', 'guest_OG_OH', { spokenBy:'OH' }));
await no('손님(익명) 폰에서 한 화면 글', one(anonU('OG'), 'OG', 'guest_OG_OH', {}));
await no('손님(회원) 폰에서 한 화면 글', one(db('OG'), 'OG', 'guest_OG_OH', { spokenBy:'OG' }));
await no('일반 1:1 방에서 상대가 말한 것처럼 적기', one(db('OA'), 'OA', 'OA_OB', { spokenBy:'OB' }));
await no('방 밖 사람이 적기', one(db('E'), 'E', 'guest_OG_OH', { spokenBy:'OG' }));
await ok('보통 메시지는 예전 그대로(가게)', addDoc(collection(db('OH'), 'rooms/guest_OG_OH/messages'), { text:'안녕하세요', uid:'OH', displayName:'가게', createdAt: serverTimestamp(), trMode:'send' }));
await ok('보통 메시지는 예전 그대로(손님)', addDoc(collection(anonU('OG'), 'rooms/guest_OG_OH/messages'), { text:'Hello', uid:'OG', displayName:'Emma', createdAt: serverTimestamp(), trMode:'send' }));
await ok('직원 기기: 방 미리보기 + 같은 자리에서 한 말이라는 표시(oneMsgAt)', setDoc(doc(db('OS'), 'rooms/guest_OG_OH'),
  { lastMessage:'No onions, please', lastMessageTime: serverTimestamp(), lastMessageUid:'OS', oneMsgAt: serverTimestamp() }, { merge:true }));
await ok('가게가 끝냈다는 표시(oneEndedAt)', setDoc(doc(db('OH'), 'rooms/guest_OG_OH'), { oneEndedAt: serverTimestamp() }, { merge:true }));

console.log('== 대화 보관 기간 (keep·keepAsk 는 서버만)');
const KP = { days:30, by:'A', members:['A','B'], from:new Date(0) };
await seed('rooms/A_B', { type:'direct', members:['A','B'], memberNames:{}, memberPhotos:{} });
await seed('rooms/KP', { type:'group', members:['A','B'], memberNames:{}, memberPhotos:{}, keep:KP, keepAsk:{ id:'x', days:30, by:'A' } });
await no('보관 기간을 앱이 직접 정하기', updateDoc(doc(db('A'), 'rooms/A_B'), { keep:KP }));
await no('merge 로 정하기', setDoc(doc(db('A'), 'rooms/A_B'), { keep:KP }, { merge:true }));
await no('제안을 앱이 직접 적기', updateDoc(doc(db('A'), 'rooms/A_B'), { keepAsk:{ id:'x', days:30, by:'B' } }));
await no('정해진 기간 바꾸기(30→1일)', updateDoc(doc(db('B'), 'rooms/KP'), { 'keep.days':1 }));
await no('시작하는 때 당기기', updateDoc(doc(db('B'), 'rooms/KP'), { 'keep.from':new Date(0) , 'keep.by':'B' }));
await no('보관 기간 칸 지우기(서버를 거치지 않고)', updateDoc(doc(db('B'), 'rooms/KP'), { keep: deleteField() }));
await no('방을 만들 때 미리 넣기', setDoc(doc(db('KA'), 'rooms/KA_KB'), { type:'direct', members:['KA','KB'], memberNames:{}, memberPhotos:{}, lastMessage:'', keep:KP }));
await no('방을 만들 때 제안 넣기', setDoc(doc(db('KA'), 'rooms/KA_KB'), { type:'direct', members:['KA','KB'], memberNames:{}, memberPhotos:{}, lastMessage:'', keepAsk:{ id:'x', days:30, by:'KB' } }));
await ok('방 만들기는 예전 그대로', setDoc(doc(db('KA'), 'rooms/KA_KB'), { type:'direct', members:['KA','KB'], memberNames:{}, memberPhotos:{}, lastMessage:'' }));
await ok('보관 기간이 있는 방에서 미리보기·읽음 쓰기', setDoc(doc(db('B'), 'rooms/KP'), { lastMessage:'hi', lastMessageUid:'B', lastMessageTime: serverTimestamp(), readBy:{ B: serverTimestamp() } }, { merge:true }));

console.log(`\n결과: 통과 ${pass} / 실패 ${fail}`);
await env.cleanup();
process.exit(fail ? 1 : 0);
