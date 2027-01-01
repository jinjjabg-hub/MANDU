# MANDU 작업 안내

번역 메신저 웹앱입니다. 빌드 도구 없이 파일을 그대로 배포합니다(웹: mandu.bizmy.net, 앱: TWA).
사용자는 코딩 경험이 없는 운영자입니다. **한국어로, 쉬운 말로** 설명해 주세요.

## 파일 지도

| 파일 | 내용 |
|---|---|
| `index.html` | 화면 구조(HTML)와 파일 불러오기 순서만. **큰 코드를 다시 넣지 않는다.** 예외는 맨 위 **시작 지킴이**(`bootWait`·`bootDone`·`bootFail`, 감사 ST-02): 필요한 파일을 못 받으면 한 번 더 받아 보고, 그래도 안 되거나 12초(오프라인이면 3초) 안에 첫 화면(`show()`)이 안 뜨면 '인터넷 연결을 확인하고… [다시 시도하기]' 화면을 보여 준다. 다른 파일이 없어도 움직여야 해서 여기에 둔다. 첫 화면보다 먼저 사용자에게 묻는 창을 새로 만들면 `askDisplayName`처럼 열 때 `bootDone()`, 닫을 때 `bootWait()`를 부른다. 생긴 횟수는 '최근 7일 오류'에 `[시작 실패]`로 |
| `lib/` | 앱에 꼭 필요한 바깥 라이브러리(Firebase·QR)를 받아 둔 것. **내용을 고치지 않는다**(`SHA256SUMS`와 다르면 자동 검사 실패). 새 버전으로 바꾸는 법은 `lib/README.md`. 바깥 서버의 `<script>`·글꼴은 앱이 기다리지 않게 `async`·`media="print"`로만 넣는다(그 서버가 멈추면 앱이 안 열렸다) |
| `style.css` | 앱 디자인 전체 |
| `i18n.js` | 화면 다국어 문구의 **원본** — `UI_T`(19개 언어: 번체 중국어 zh-TW·터키어 tr 포함), 손님 화면 문구 `GUEST_T`, `_L()` 문구 번역 `L_T`, `_L` 함수, 브라우저 언어 감지(`detectBrowserLang`), 언어 파일 받기(`_i18nLoad` 등). **앱은 이 파일을 직접 불러오지 않는다** |
| `i18n/` | `i18n.js`에서 **자동으로 만든** 파일(직접 고치지 않는다): `core.js`(한국어·영어 + 함수, `index.html`이 불러옴)와 `<언어>.js` 17개(그 기기에 필요한 언어만 받는다). 만들기: `cd tests/frontend && node i18n-build.mjs` |
| `js/core.js` | 여러 화면이 같이 쓰는 도우미(`showToast`·`_esc`·`_safeUrl`·`_serverPost`), `whenAllLoaded` 장치, 앱 초기화(Firebase 설정), 공통 상태 변수, 주소(URL) 값 읽기, 온보딩, 테마, 아이콘 스타일, 내 링크·QR |
| `js/error-report.js` | 화면 오류를 서버(`/api/errors/report`)로 알리기 — 운영자 화면 "최근 7일 오류"에서 본다. `core.js` 바로 뒤 |
| `js/account.js` | 만두 ID, 푸시 알림 준비, 이메일 로그인·가입·인증, 회원 탈퇴, 개인정보처리방침, ID 자동 생성, 로그인 상태 처리(`onAuthStateChanged`), 공개 명함, 손님 언어(`_guestLang`) |
| `js/settings.js` | 카드북 연결 동의, ID 검색 허용, 로그인 후 화면 갱신, 언어 저장(기기 `mandu_lang_{uid}`·`mandu_ui_lang_{uid}` + 회원은 계정 `users/{uid}.trLang`·`uiLang` — 새 휴대폰에서 `restoreAccountLang`이 되살려 이미 번역된 대화를 다시 번역하지 않게 한다), 화면 전환(`show`·`switchTab`) |
| `js/discover.js` | 탐색(Discover) 탭 |
| `js/rooms.js` | 신고·차단, 대화방 숨기기, 게스트 방 자동 삭제, 방별 알림, 메시지 메뉴 |
| `js/store.js` | 매장용 기능, 매장 설정 화면 |
| `js/photo-translate.js` | 사진 속 글자 번역 |
| `js/login-extra.js` | 추가 로그인(전화번호·Apple·카카오) |
| `js/room-invite.js` | 그룹 초대 링크·QR(만들기·공유, 받은 사람이 들어오기). 초대 코드와 멤버 추가는 서버가 한다 |
| `js/room-list.js` | **대화방 목록**(채팅 탭): 실시간 받기(`loadRooms`, 한 사람당 하나만), 안 읽은 수(`_roomUnread`)·앱 아이콘 숫자, 다른 방 새 메시지 소리, 목록 그리기. 받아 둔 방 정보는 `_cachedRoomData(방)` |
| `js/friends.js` | **친구 탭**: 친구 프로필 받기(`needFriends`), 친구 추가·숨기기·즐겨찾기, 목록 그리기, 그룹 줄 |
| `js/room-create.js` | 새 대화 만들기(1:1 `startDM`·그룹 `createRoom`)와 대화 중 멤버 추가(1:1 → 그룹 전환 포함) |
| `js/room-names.js` | **대화방 제목·사람 이름**: 화면에 보이는 이름은 모두 `_memberLabel`·`_roomTitle`을 거친다(사칭 막기), 대화 상대 목록, 방 이름 바꾸기(나만·모두에게), 이 방에서 내 이름 |
| `js/chat.js` | **대화방**: 열기(`openRoom`)·뒤로가기, 열어 둔 방 정보 받기(`_watchOpenRoom`), 메시지 받기(`loadMessages` — 바뀐 메시지를 받아 번역·수정·삭제·공감을 그리는 곳으로 넘긴다), 입력창이 가려지는지 확인. 말풍선 그리기는 `js/translate.js` `renderMsg`, 보내기는 `js/outbox.js` |
| `js/notif-sound.js` | 알림음: 소리 종류(`NOTIF_SOUNDS`), 재생, 고르기(기본·방마다) |
| `js/lang-detect.js` | 글자를 보고 어느 나라 말인지 짐작하기(`detectLang` — 번역을 건너뛸지 정할 때) |
| `sounds/` | 알림음 mp3(만두 차임 + 목소리 5종). `js/notif-sound.js`의 `NOTIF_SOUNDS`가 `file`로 쓰고, 처음 울릴 때 한 번 받아 둔다(못 받으면 기본음). 음원을 바꿀 때는 새 이름으로 넣고 `file`도 바꾼다(같은 이름이면 휴대폰이 예전 소리를 쓸 수 있다). 목소리(`voice`)는 '말하면 바로 보내기'(`js/voice-auto.js`)를 쓰는 동안엔 마이크에 잡히지 않게 기본음으로 바뀐다 |
| `js/translate-base.js` | 플랜별 월 한도, 번역 건너뛰기, 기본 사전, 사용량 |
| `js/referral.js` | 추천인 제도, 운영자 화면(추천 현황·번역 차감 시뮬레이션 — 그 안에 만두 클래스 수업별 번역 원가 `_appendClassUsage`, 서버 `/api/admin/class-usage`), 날짜 도우미(`getYearMonth` 등) |
| `js/lang-compare.js` | **운영자: AI vs 구글 번역 평가**(감사 PF-01 — B-18, 설정의 관리자 줄 `openLangCompare`): 구글로만 번역하는 언어(서버 `GOOGLE_ONLY_LANGS`)를 AI로 옮겨도 되는지 원어민이 정한다. ① 강의 문장(기본 50개 `LC_LINES`, 바꿔 넣어도 됨)을 서버 `/api/admin/class-compare`(수업 자막과 같은 지시문·모델·앞 2문장 문맥, `mandu-server` `server/class_compare.py`)로 10개씩 번역 → 언어마다 A·B를 반반 무작위로 섞은 학생용 엑셀(어느 쪽인지 안 보임)과 운영자용 정답표, 정답표는 기기에도 3세트(`mandu_langcmp_sets`) ② 점수 계산: 돌려받은 엑셀·CSV + 정답표 → 언어별 평균·'2점 이하' 수·판단(평가 `LC_MIN` 30개 이상이고 AI 평균 ≥ 구글 평균이면 'AI로 바꿔도 돼요') → Render에 넣을 `GOOGLE_ONLY_LANGS` 값 ③ 메신저 문장으로 빠르게 보기(예전 비교 `/api/admin/compare-langs`). 바꾼 뒤에는 [언어별 신고 보기] → `js/tr-reports.js`. 운영자만 보는 화면이라 한국어만. 한 번에 보내는 문장·언어 수(`LC_BATCH`·`LC_MAX_LANGS`·`LC_MAX_CHARS`)는 서버 `CLASS_COMPARE_MAX_TEXTS`·`CLASS_COMPARE_MAX_LANGS`·`CLASS_MAX_CHARS`와 같게 |
| `js/tr-reports.js` | **운영자: 번역 신고**(설정의 관리자 줄 `openTrReports`, 번역 평가 화면 ⑤에서도): '번역이 이상해요' 신고를 언어·엔진(구글·AI·사전)별로, 같은 기간 번역 수로 나눈 '번역 1,000번당 신고'와 함께 최근 N일(7·14·30)과 그 전 N일로 보여 준다 → 구글로만 번역하던 언어를 AI로 바꾼 뒤 신고가 늘었는지. 언어마다 판단 한 줄(두 기간 신고 합 `TRR_MIN` 5건 이상일 때만, 1,000번당 `TRR_UP` 1.5배 이상 '늘었어요'·`TRR_DOWN` 0.67배 이하 '줄었어요'). 서버 `POST /api/admin/translation-reports`(`mandu-server` `server/report_stats.py` — 번역 수는 `route_stats`의 `tr`, 이 기능을 넣은 날부터 `countFrom`). 서버는 숫자만 준다(신고 글·신고한 사람 없음). 운영자만 보는 화면이라 한국어만 |
| `js/xlsx-lite.js` | 작은 엑셀(.xlsx) 만들기·읽기(바깥 라이브러리 없이): `_xlsxBlob`(칸 너비·줄바꿈·노란 점수 칸·1~5 고르기, 압축하지 않은 zip), `_tableRows`(엑셀·구글 시트·Numbers 의 .xlsx — 브라우저 `DecompressionStream` — 와 CSV(, ; 탭, UTF-8·UTF-16)를 표로). 지금은 `js/lang-compare.js`만 쓴다 |
| `js/translate.js` | 번역 결과 저장·계정 백업, 메인 번역 함수, AI 번역 설정, 번역 표시·신고·다시 번역, 링크 미리보기 |
| `js/chat-tools.js` | AI 테스터, 스티커, 첨부 메뉴, 음성 입력, 이모지, 검색 |
| `js/mydict.js` | 내 사전: 로그인 때 불러오기(`loadMyDict`), 찾기(`lookupMyDict`), 번역을 화면에 그리기 직전 적용(`_myDictOverride` — 보낼 때 번역 메시지·기기에 고정된 번역 포함), 저장·바꾸기(`upsertMyDictEntry`) |
| `js/ui-lang.js` | 화면 언어 적용(문구 자체는 `i18n.js`). 아직 안 받은 언어면 받은 뒤 다시 적용 |
| `js/billing.js` | 사용량 화면, 이번 달 사용 내역, 요금제, 정기결제·1회 결제 |
| `js/send-translate.js` | **보낼 때 번역**: 서버(`/api/messages/translate`)에 번역 요청, 받은 번역 표시, 방별 내 언어(`memberLangs`) 기록, 번역이 1분(잠든 서버가 깨어나는 중이면 3분, `js/server-wake.js`) 안에 안 오면 원문 아래 [다시 번역](`_trWait`·`_trFailLine`, 받는 사람이 눌러도 됨 — 서버 `_may_retry`), "이 방은 N개 언어로 번역됩니다", 사장님 한도 임박 안내 |
| `js/store-dashboard.js` | 사장님 대시보드: 매장 설정 맨 위 "이번 기간 매장 현황"(번역한 손님 수·언어·글자, 남은 한도). 서버 `/api/store/dashboard` |
| `js/store-qr-print.js` | 가게용 테이블 QR 인쇄물(A6): 가게 이름 + QR + 여러 언어 안내를 그려 이미지 저장·인쇄(PDF) |
| `js/open-in-app.js` | 손님 링크·QR을 만두 앱이 깔린 사람이 브라우저로 열면 앱(로그인된 계정)으로 넘기기 |
| `js/community.js` | 번역 고치기 제안: "번역이 이상해요"에서 더 나은 번역을 받아 내 사전에 저장·말풍선 바로 교체·서버 신고에 `suggestion`·`roomKind` 함께 보냄. 맨 위 `COMMUNITY_PUBLIC` 스위치(꺼져 있으면 관리자만 보임) |
| `js/guest-link.js` | **손님 링크·QR 첫 화면**(감사 ST-03): `?u=`·`?host=`·`?join=`로 온 손님에게 화면부터 띄우고(`loadGuestLink`) 가게를 찾는다(`_findGuestHost` — 회원이 링크로 열 때도 쓴다). 상태(`_guestState`)는 찾는 중·찾음·없는 링크·만료된 초대·연결 안 됨 다섯 가지이고, 상태마다 이름 자리 글자·안내·단추를 `_paintGuest`가 그린다. 연결 안 됨이면 [다시 시도하기], 인터넷이 다시 이어지면 저절로도 다시 찾는다. '바로 대화 시작하기'(`startGuestChat`)와 손님 대화방 열기(`openGuestRoom`)도 여기. 새 실패 이유가 생기면 '오류가 발생했어요'로 뭉뚱그리지 말고 상태를 더한다(문구는 `i18n.js` `GUEST_T_LINK` 19개 언어). 없는 링크로 온 횟수는 '최근 7일 오류'에 `[손님 링크]`로(만두 ID는 보내지 않는다) |
| `js/guest-exit.js` | 손님 **대화 끝 화면**: 손님이 대화방에서 뒤로가기를 누르면 'Google로 가입하고 대화 저장'·카카오·이메일·앱 받기(안드로이드)·돌아가기·나가기, Google 가입 뒤 '앱에서 이어서 보기'. 버튼 누른 기록(`_funnel`)을 서버 `/api/funnel/event`로 보낸다 → 운영자 화면 '오류·손님 가입 전환' |
| `js/help.js` | **사용방법(도움말)**: 설정 맨 위 '사용방법' 메뉴(회원 6개 카테고리·항목 16개, 항목마다 설명 + '바로 가기')와 손님 첫 화면 '사용방법' 링크(손님용 3개). 항목을 펼친 횟수를 서버에 기록(`help_*`). 글은 `_L`, 17개 언어는 `i18n.js`의 `L_T_HELP`(한국어 문구가 키). 항목을 더하면 서버 `FUNNEL_HELP_ITEMS`에도 id 추가 |
| `js/voice-auto.js` | **말하면 바로 보내기 + 차례대로 듣기**: 대화방 🎤를 한 번 누르면 말이 끊길 때 그 문장을 바로 보내고(`sendMessage`, 보낼 때 번역 그대로) 내 마이크를 끈다(상대 차례). 상대 메시지가 오면(`js/chat.js` → `voiceAutoOnOthers`) 내 마이크가 자동으로 켜진다(내 차례) — 마주 앉아도 한 번에 한 폰만 들어서 내 말이 상대 폰에 잡히지 않게. 상대 차례에 🎤 = 바로 내 차례, 내 차례에 🎤·[멈춤] = 끔. 5분 무활동·대화방 나감(`show`)·앱 숨김이면 끔. 띠의 [자동 보내기] 스위치(끄면 `js/chat-tools.js`의 예전 방식, 기기에 `mandu_voice_auto`). 시작·보낸 수·오류를 모아 `/api/funnel/event`(`talk_chat_*`) |
| `js/msg-delete.js` | **보낸 메시지 지우기**: 내 메시지를 길게 누르면 '메시지 삭제'(보낸 지 1시간 안만, `MSG_DELETE_WINDOW_MS` — 서버 `server/message_delete.py`와 같게) → 서버 `/api/messages/delete`가 확인하고 글·사진·번역을 지움. 지운 자리는 모두의 화면에 '삭제된 메시지입니다'(`_paintDeleted` — `js/chat.js`가 바뀐 메시지를 받아, `js/translate.js` `renderMsg`가 처음 그릴 때 부른다), 방 목록 미리보기도(`lastMessageDeleted`) |
| `js/msg-edit.js` | **보낸 메시지 고치기**: 내 글 메시지를 길게 누르면 '메시지 수정'(보낸 지 1시간 안·한 메시지 10번까지, `MSG_EDIT_WINDOW_MS`·`MSG_EDIT_MAX_TIMES` — 서버 `server/message_edit.py`와 같게) → 입력창에 원래 글 + '메시지 수정 중 ✕' 띠, 보내기 = 저장(`sendMessage`가 `saveMsgEdit`로 넘김) → 서버 `/api/messages/edit`가 글을 바꾸고 새로 보낸 메시지처럼 다시 번역·차감. 모두의 화면은 `js/chat.js`가 바뀐 메시지를 받아 `_repaintEdited`로 다시 그리고 시간 옆에 '수정됨'(`js/translate.js` `renderMsg`) |
| `js/outbox.js` | **보내지 못한 메시지 지키기**(감사 ST-01): 글·스티커·사진·파일·한 화면으로 대화가 모두 `outboxSend(방, 내용)` 하나로 보낸다 — **메시지를 새로 저장하는 코드를 다른 곳에 만들지 않는다**(번역 요청·방 미리보기·알림도 저장된 뒤 여기서 한다). 내용을 기기(`mandu_outbox_{uid}`)에 적어 둔 뒤 저장하고, 저장되면 지운다. 저장이 거절되거나 저장 전에 앱이 닫히면 그 방 맨 아래에 '보내지 못했어요 [다시 보내기] [삭제]', 대화 목록에 '보내지 못한 메시지가 있어요'. 인터넷이 끊긴 동안은 시계(10초 뒤 '연결되면 자동으로 보내요') — 이어지면 Firestore가 알아서 보낸다. 메시지·방 미리보기·내 읽음 표시는 한 묶음(batch)으로 저장한다(`_outWrite`, 감사 PF-01). 메시지 번호를 앱이 먼저 정해 다시 보내도 두 번 가지 않는다(이미 있는 번호는 `firestore.rules`가 막음). 앱을 다시 켰을 때 **자동으로 보내지는 않는다**(사용자가 [다시 보내기]) |
| `js/reactions.js` | **메시지 공감**(카카오톡처럼 ❤️ 👍 만두 스티커): 받은 메시지 시간 위 작은 단추·길게 누르기 메뉴 맨 위 줄·이미 붙은 칩을 누르면 남기고, 다시 누르면 취소. 칩 줄의 + = 전체 고르기, 사람 = 누가 눌렀는지. 메시지 문서 `reactions.{내 uid}`에 앱이 바로 적는다(서버를 거치지 않음, 번역 글자 차감 없음, 알림 없음) — `firestore.rules` `reactionsOk`가 내 칸만·정해 둔 이모지만·10개까지 허용. 그리기는 `_paintReactions`(`js/chat.js`가 바뀐 메시지를 받아, `js/translate.js` `renderMsg`가 처음 그릴 때). **이모지를 더하거나 빼면** `REACTIONS`와 `firestore.rules` `reactionList()`를 함께(다르면 자동 검사 실패) |
| `js/one-screen.js` | **한 화면으로 대화**: QR로 들어온 매장 손님 방 위쪽 단추(가게 주인·직원 기기에만 보임) → 가게 기기 하나를 손님과 같이 보며 번갈아 말하는 큰 화면. 말풍선마다 말한 그대로 + 번역, 아래 말하기 단추 2개(왼쪽 손님 언어·오른쪽 가게 언어) + ⌨. 말이 끝나면 방에 저장(보낼 때 번역 그대로, 차감도 같음) → 번역이 화면에 뜨면 상대 언어 마이크가 자동으로 켜진다. 메시지에 `one:true`, 손님이 한 말이면 `spokenBy`(손님 uid, 보낸 `uid`는 가게) — `firestore.rules` `oneScreenOk`가 가게 쪽만 허용하고, 말한 사람은 `js/translate.js` `_speakerUid`로 본다. 서버도 `spokenBy`를 본다(`mandu-server` `send_translate.py` `_msg_speaker`, `message_delete.py`, `message_edit.py`). 같은 자리라 푸시·알림음 없음(방에 `oneMsgAt`). 끝내면 방에 `oneEndedAt` → 가입 안 한 손님 폰에 '가입하고 대화 저장' 안내(`js/guest-exit.js`). 말하기 단추 글자 `ONE_T`는 번역 언어 전부(자동 검사가 확인). 횟수는 `/api/funnel/event`(`talk_one_*`) |
| `js/room-keep.js` | **1:1 대화 보관 기간**: 대화방 메뉴(⋮) '대화 보관 기간' — 30일·1년·계속 보관(기본). 줄이려면 지워질 범위를 보여 주고 상대에게 제안 → 상대가 방을 열면 동의·거절, 늘리기·되돌리기는 바로. 서버 `/api/rooms/keep`(`mandu-server` `server/room_keep.py`)가 방의 `keep`·`keepAsk`를 적고(앱은 못 적음, `firestore.rules` `keepSame`), 동의 하루 뒤부터 기간이 지난 메시지를 지운다. 단체방·매장 손님방은 안 됨. 서버 환경변수 `ROOM_KEEP_ON=1`일 때만 메뉴가 보인다(`/api/ping`의 `roomKeep`). 기간을 바꾸면 `ROOM_KEEP_CHOICES`와 서버 `ROOM_KEEP_DAYS`를 함께 |
| `js/chat-export.js` | **대화 내보내기**: 대화방 메뉴(⋮) '대화 내보내기' → 기간(7일·30일·1년·전체·날짜 직접) → 텍스트 파일(.txt, UTF-8+BOM)을 만들어 저장·공유(아이폰은 공유 창, 카카오톡 등 앱 안 브라우저는 공유 또는 복사). 날짜·시간, 보낸 사람, 원문, 번역문. 내가 볼 수 있는 메시지만(들어온 시각 `joinedAt` 뒤 — `firestore.rules`도 막음, 차단한 사람 글·지운 글 제외). 번역을 새로 하지 않아 글자 차감 없음(저장된 번역이 없으면 '없음'). 파일 하나에 10,000개까지(`EXPORT_MAX`). '법적 증거'라는 식의 표현은 쓰지 않는다 |
| `js/peer-nick.js` | **나만 보는 상대 이름(별명)**: 대화방 메뉴(⋮)·대화 상대 목록·친구 옆 ⋮에서 바꾼다. 내 문서 `users/{내 uid}.peerNicks`에만 적어 상대는 볼 수 없고 알림도 없다(단체방 이름은 예전부터 있던 `roomNames`, `js/room-names.js` `saveRoomRename`). 화면의 사람 이름은 `js/room-names.js` `_memberLabel`·`_roomTitle`, 친구는 `_friendName`을 거친다. 휴대폰 알림 제목은 서버 `server/notify.py`가 바꾼다. **남이 볼 수 있는 곳(방 문서에 적는 이름·초대 화면·내보낸 파일·한 화면으로 대화)에는 별명을 쓰지 않는다** — `{orig:true}`. 검색(돋보기)에서 별명·원래 이름·방 이름으로 대화방 찾기(`_searchRooms`) |
| `js/server-wake.js` | **잠든 서버 깨우기 · 번역이 늦을 때 안내 · 기다린 사람 세기**: 무료 서버(Render)는 15분 쉬면 잠들고, 깨어나는 데 보통 49초·길면 63초이며, 깨우기를 거절(429)하기도 한다. 거절이 이어지면 더 걸린다(2026-12-30에 아래 ①의 간격대로 깨워 보니 다섯 번 거절당한 뒤 142초 만에 깨어남) → 기다리는 한도는 세 화면 모두 3분(`TR_WAKE_MS`·`GIVE_UP_MS`·`CREATE_WAIT`, 자동 검사가 같은지와 충분히 긴지 본다). ① `wakeServer()`가 간격을 두고 약 1분 30초 동안 여러 번 깨운다. 자는 동안 서버를 부르는 것은 이것 하나뿐이고(몰리면 더 거절할 수 있다), 번역·알림은 `serverSend(주소, 내용)`이 그 결과를 같이 기다렸다가 보낸다 — **서버에 보낼 일이 새로 생기면 다시 시도하는 코드를 따로 만들지 말고 `serverSend`를 쓴다** ② 6초 넘게 기다리면 '번역을 준비하고 있어요. 처음 한 번은 1분쯤 걸려요'(`watchTrWait`). 서버가 깨어 있고 번역만 늦을 때는 말하지 않는다 ③ 기다린 사람 수(`wait_*`·`wake_*` 10가지)를 기기(`mandu_waits`)에 모았다가 서버가 답하면 보낸다 → 운영자 화면 '오류·손님 가입 전환'의 '서버가 깨어나기를 기다린 사람'. 이름과 횟수만 보내고 메시지·언어·상대는 보내지 않는다. 이름을 더하면 서버 `server/funnel_stats.py` `FUNNEL_WAIT_EVENTS`도 함께. 깨우는 시간은 마주보기 통역(`talk/index.html`)·만두 클래스(`class/common.js`)에도 따로 적혀 있다 → 바꾸면 세 곳을 함께(자동 검사가 같은지 본다) |
| `js/app-start.js` | 약관·환불·해지 안내, **앱 시작 코드**(페이지를 열면 바로 실행 — 서버 깨우기 `wakeServer`도 여기서 처음 부른다), 서비스 워커 등록 |
| `js/pwa.js` | 앱 설치 유도 배너(로그인 화면 단추를 덮지 않게 자리를 비워 둔다 — `body.install-banner`) |
| `js/ready.js` | **맨 마지막 파일.** `whenAllLoaded`로 미뤄 둔 일(로그인 상태 처리 등)을 실행 |
| `sw.js` | 오프라인 캐시(서비스 워커) |
| `firestore.rules` | Firestore 보안 규칙 (테스트: `tests/firestore-rules.test.mjs`) |
| `class/` | 만두 클래스(수업 실시간 자막) — 별도 화면. 화면 모양은 `class/teacher.html`·`class/student.html`, 코드는 `class/teacher.js`(문장 보내기와 서버 깨워 두기는 `class/teacher-send.js`)·`class/student.js`, 두 화면이 같이 쓰는 것(Firebase 설정·`$`·`show`·서버 깨우기·날짜 글자)은 `class/common.js`(화면 코드보다 먼저 불러온다 — 같은 이름을 화면 파일에서 또 만들면 그 화면이 멈춘다). `class/`의 .js를 고치면 그 화면 html에서 그 파일 주소의 `?v=`를 1 올린다(서비스 워커는 `class/`를 늘 인터넷에서 먼저 받으므로 `sw.js`는 그대로). **수업 만들기는 서버만**(`mandu-server` `/api/class/create`가 교수 명단을 확인하고 6자리 코드로 만든다 — 감사 SC-02): 교수님 화면은 수업 문서를 직접 만들지 않고, 시작·일시정지·종료·저장 허용만 직접 고친다. 수업 문서 칸을 더하면 서버(`class_translate.py` `class_create`)와 `firestore.rules`의 허용 칸을 함께. 교수님 첫 화면의 [이어서 하기]는 이 브라우저 기록이 아니라 '내 수업' 목록에서 끝나지 않은 수업(10개까지)을 보여 준다 → 강의실 PC에서 시작한 수업을 노트북에서도 이어 간다. **두 창 동시 송출 막기**: [시작]할 때 그 창 번호(`castTab`, 창을 열 때마다 새로 만드는 16자리)를 수업 문서에 적고, 수업 문서를 지켜보다 다른 창 번호로 바뀌면 먼저 창이 스스로 마이크를 끄고 일시정지·안내한다(다른 창에서 일시정지·종료하면 따라간다, `class/teacher.js` `castCheck` — 감사 UX-05). `castTab`은 교수님 화면만 쓴다(서버는 만들지 않음). **학기 과목 — 매주 같은 QR**(감사 UX-05 ③ — B-20): 교수님 첫 화면 '학기 과목'에서 과목을 만들면 서버(`/api/class/course/create`)가 `courses/{8자리}`(과목 이름·주인·`round` 마지막 회차 번호·`current` 이번 회차의 수업 코드·`recent` 최근 10회차)를 만든다 — 앱은 과목 문서를 만들거나 고치지 못하고 교수님이 지우기만 한다. [▶ N회차 시작]은 `/api/class/create`에 `course`를 보내 서버가 보통 수업(6자리)에 `course`·`round`를 붙여 만들고 과목의 `current`를 바꾼다(앞 회차가 아직 진행 중이면 화면이 물어보고 끝낸다). 회차 수업 화면의 코드·QR은 과목 것(`?course=`)이다. 학생은 과목 QR로 들어오면 진행 중인 회차로 저절로 연결되고(진행 중 = `class/common.js` `classOpenNow` — 그 `OPEN_HOURS`는 규칙 `classOpen`의 12시간과 같게, 자동 검사가 본다), 없으면 기다리는 화면(`vWait`)에 다시 볼 수 있는 지난 회차 목록이 나온다. 회차의 `course`·`round`는 바꿀 수 없고, 진행 중이 아닌 수업에는 '말하는 중'을 쓸 수 없다(`firestore.rules`). 과목 문서는 마지막 회차를 시작한 지 180일 뒤 서버(`retention.py` `COURSE_KEEP_DAYS`)가 지운다(바꾸면 `privacy.html` 3항·4-1을 함께). 2027-01-06(한국 시각) 전에는 과목을 만들 수 없다 — 날짜를 바꾸면 `class/teacher.js` `COURSE_FROM`·서버 `CLASS_COURSE_FROM`·`privacy.html`을 함께. 6자리 1회용 수업 코드도 예전처럼 쓴다. **서버가 잠들어 있을 때**(감사 ST-02): 교수님 화면을 켜 둔 동안에는 잠들지 않게 서버가 답한 지 8분이 지나면 한 번 부른다(`KEEP_MS` — 마지막으로 만지거나 말한 지 6시간까지, 끝난 수업은 빼고). 그래도 잠들었으면 깨어날 때까지 — [수업 만들기]·[▶ N회차 시작]은 기다렸다가 저절로 **한 번만** 만들고, 말한 문장은 한국어 자막부터 보낸 뒤(자막 문서 `err: 2` = 번역이 곧 더해짐, `1` = 번역하지 못함) 깨어나면 번역을 더한다(`flushLate` — 서버가 이미 번역한 문장은 `engine` 칸을 보고 다시 부탁하지 않는다). 학생 화면은 `err: 2`를 3분 동안 '번역하는 중'으로 보여 준다. **서버에 보낼 일이 새로 생기면 `serverReady()`가 `'ok'`일 때 보낸다**(자는 서버를 따로 부르지 않는다). 자막은 **7일 보관** 뒤 서버(`mandu-server` `server/retention.py`)가 자동 삭제 → 교수님 화면에서 그 전에 내려받기(수업 화면·'지난 수업 자막' 목록). **끝난 수업 다시 보기**(감사 UX-01 — B-17): 교수님이 [종료]하면 끝난 시각(`endedAt`, 서버 시각)을 적고, 그 뒤 3일 동안은 학생이 같은 코드·QR로 자막만 다시 불러온다(`firestore.rules` `classReplay` — 말하는 중·접속 표시는 끝나면 막힘). 교수님 스위치 '끝난 뒤 학생 다시 보기'(`allowReview`, 기본 허용, 이 브라우저에 기억 → 서버 `class_create`가 받는다)나 지난 수업 목록의 [다시 보기 끄기]로 끈다. 2027-01-04 전에 끝난 수업은 끝난 시각을 적지 않아 다시 보기가 없다(`class/teacher.js` `REVIEW_FROM` — 개인정보처리방침 '시행 7일 전 알림'). 기간을 바꾸면 `class/common.js` `REVIEW_DAYS`·규칙의 `duration.value(3, 'd')`(자동 검사가 같은지 본다)·`privacy.html` 4-1(한국어·영어)·교수님 화면 안내 글을 함께. 실시간 번역은 지금 접속한 언어로만 한다 → 늦게 들어왔거나 화면을 껐던 학생에게 번역 안 된 문장이 3개 이상이면 학생 화면 위쪽에 [앞부분 번역하기](`class/student.js` `catchup`): 서버 `/api/class/catchup`(`class_translate.py`)이 그 언어 번역이 없는 최근 20문장을 번역해 자막 문서에 더한다(학생 1명당 1분에 1번·진행 중인 수업만·교수님 하루 한도에서 함께 빠짐, 감사 UX-02). 보관 기간을 바꾸면 서버 `CLASS_KEEP_DAYS`·교수님 화면 `KEEP_DAYS`(`class/teacher.js`)·`privacy.html` 4-1을 함께. 번역 언어(메신저 언어 목록과 따로)의 기준은 학생 화면 `class/student.js` `LANGS` — 언어를 더하거나 빼면 교수님 화면(`class/teacher.js` `LANG_NAMES`·`LANG_KO`·`NOTR`), `firestore.rules`의 학생 언어 등록 목록, 학생 화면 문구 `T`, 서버 `server/class_translate.py` `CLASS_LANGS`와 `tests/test_class.py`의 같은 목록을 함께(하나라도 빠지면 그 언어 학생만 번역을 못 받는다) |
| `class/report.js` | 만두 클래스 두 화면(교수님·학생)과 마주보기 통역(`talk/`)의 오류 알림: 서버 '최근 7일 오류' + Sentry. 각 화면 `<head>` 맨 위에서 불러오고(바로 뒤 Sentry Loader), 화면 코드는 `classReport('어디서', 오류)`로 알린다(자막 글은 넘기지 않는다) |
| `talk/index.html` | **마주보기 통역**(별도 화면, 매장 설정의 [통역 화면 열기]로 들어감): 폰 하나를 테이블에 놓고 아래(나)·위(상대, 180도 돌림) 각자 마이크를 눌러 말하면 → 폰 음성 인식 → 서버 `/api/translate`(`source:'talk'`, 내 한도 차감) → 상대 쪽에 크게 표시 + 폰이 읽어 줌. 상대 쪽 문구 25개 언어는 파일 안 `S`에 있다(`i18n.js` 아님, 언어마다 10개 — 빠지면 자동 검사 실패). **서버가 잠들어 있으면**(테이블에 켜 둔 채 쉬었다가 다음 손님을 맞을 때) 화면을 만지는 순간부터 깨우고, 6초 넘게 걸리면 두 사람 말로 이유를 알리고, 깨어나면 저절로 번역한다. 3분이 지나도 안 되면 [↻] — 누르면 다시 말하지 않아도 같은 말을 번역한다. 앱 파일을 불러오지 않아 `js/server-wake.js`와 같은 방식을 파일 안에 따로 둔다(시간·안내 문구를 바꿀 때는 만두 클래스까지 세 곳을 함께). **켜 둔 동안에는 서버가 아예 잠들지 않게** 서버가 답한 지 8분이 지나면 한 번 부른다(`KEEP_MS` — 로그인해서 보고 있는 화면만, 마지막으로 만진 지 6시간까지 `LEFT_ON_MS`). 매장 설정의 '영업을 시작할 때 켜 두면…' 안내(`js/store.js`)가 이 동작을 약속하는 말이다 → 없애거나 바꾸면 그 문구도 함께. 깨어 있는 시간은 Render 무료 시간(**계정 전체**에 한 달 750시간, 다 쓰면 다음 달까지 멈춤)에서 빠진다: 서버 하나면 최대 744시간이라 괜찮지만, **같은 Render 계정에 무료 서버를 더 만들 때는 이 시간을 먼저 따져 본다**. 기다린 사람은 운영자 화면 '서버가 깨어나기를 기다린 사람'의 회원 칸에 들어간다. 음성 인식 성공·실패 등 횟수를 모아 `/api/funnel/event`(`talk_*`)로 보냄 → 운영자 화면 '마주보기 통역'. 오류 알림은 `../class/report.js`를 같이 쓴다. 앱 코드와 따로라 `sw.js`·`?v=` 규칙은 해당 없음 |
| `learn/index.html` | **만두 학습(시험용 시제품)**, mandu.bizmy.net/learn/: '내 사전' 표현과 기본 문장(가게에서 사장님·손님이 쓰는 말 — 1~60번 + 상황별로 10개씩 더함, 더할 때는 맨 뒤에)을 하루 10문제 퀴즈로 복습. 화면·디자인·코드·기본 문장이 모두 이 파일 하나. **시험용, 앱에서 연결 안 함**(앱·소개 홈페이지에 링크를 넣지 않는다), **로그인 기능 금지**(로그인·로그아웃·가입·익명 로그인 없이 만두와 같이 쓰는 로그인 상태만 확인), **Firestore 읽기만**(본인 `users/{uid}/mydict`), **localStorage는 `learn_` 이름만**(기록 `learn_v1_{uid}`·`learn_v1_guest`, `mandu_lang_{uid}`는 읽기만). 오류는 파일 안 작은 함수가 `/api/errors/report`로 보낸다(화면 이름 '학습 화면(시험)', `class/report.js`는 쓰지 않는다). 앱 코드와 따로라 `sw.js`·`?v=` 규칙은 해당 없음 |
| `pricing.html`·`privacy.html`·`terms.html`·`refund.html` | 요금·약관 페이지 |
| `home/` | 소개 홈페이지(mandu.bizmy.net/home/): 해결하는 문제·사용방법·활용 사례·매장 모드·장점·자주 묻는 질문. `home/index.html` 한 파일(디자인·움직임 포함) + 캐릭터 그림 `home/mandu.webp`. 앱 코드와 따로라 `sw.js`·`?v=` 규칙은 해당 없음. 앱(TWA) 안에서 열면 요금제·환불·Google Play 링크(`class="no-app"`)를 숨긴다. **자주 묻는 질문·요금을 고치면** 같은 파일 위쪽의 검색용 요약(JSON-LD)도 똑같이 고친다(다르면 자동 검사 실패) |
| `home/updates/index.html` | **업데이트 소식**(mandu.bizmy.net/home/updates/): 새 기능·개선·새 언어를 최신 것부터 모은 페이지. 소개 홈페이지 `#updates`에는 이 페이지 맨 위 4개가 똑같이 들어간다(다르면 자동 검사 실패). 넣는 기준은 아래 "코드를 넣을 때 규칙" 6번 |
| `robots.txt`·`sitemap.xml` | 검색엔진·AI 검색 안내: 모두 읽어도 됨 + 검색에 나올 페이지 목록. 공개 페이지를 새로 만들면 `sitemap.xml`과 그 페이지의 `canonical`에 넣는다. `class/`·`talk/`·`learn/`은 `noindex`라 넣지 않는다(robots.txt로 막지도 않는다) |
| `googlef70cc7eda5131fbb.html`·`naver05f9b7320f1e2bb5e990915fdf22fb4d.html` | 구글 서치 콘솔·네이버 서치어드바이저 소유 확인 파일. **지우거나 이름·내용을 바꾸지 않는다**(확인이 풀린다) |

## 코드를 넣을 때 규칙

1. **기존 기능을 고칠 때**: 위 표에서 그 기능의 파일을 찾아 그 파일에서 고친다.
2. **새 기능을 넣을 때**: 어느 정도 크기(함수 여러 개, 수십 줄 이상)면 `js/`에 새 파일을 만든다. 작은 것은 가장 관련 있는 파일에 넣는다. 넣으려는 파일이 400줄을 넘으면 기능별로 나눌 수 있는지 먼저 본다(감사 CQ-01).
3. **새 파일을 만들면 함께 할 일**
   - `index.html`의 `<script src="js/….js?v=1">` 목록에 추가한다. **순서가 중요하다** — 아래 "불러오는 순서" 참고.
   - `sw.js`의 `ASSETS` 목록에 추가하고 `CACHE` 버전 숫자를 올린다.
   - 이 표에 한 줄 추가한다.
4. **이미 있는 `js/`·`style.css` 파일을 고치면** `index.html`에서 그 파일 주소의 `?v=` 숫자를 1 올린다(`i18n/core.js`의 `?v=`는 `i18n-build.mjs`가 알아서 올린다). 안 올리면 휴대폰이 예전 파일을 계속 쓸 수 있다.
5. 화면 문구를 추가하면 `i18n.js`의 19개 언어에 모두 넣는다(번체 중국어·터키어는 맨 아래 `I18N_EXTRA`).
   **그 다음 꼭 `cd tests/frontend && node i18n-build.mjs`** — 앱이 실제로 받는 `i18n/` 파일이 다시 만들어진다(안 돌리면 앱에 반영되지 않고 자동 검사가 실패한다). 만들어진 파일도 함께 커밋한다.
   (나눈 이유: 19개 언어를 한 파일로 받으면 압축해도 약 244KB라 첫 화면이 늦었다 → 지금은 기본 약 10KB + 그 언어 15~18KB)
   - `t('키')` 문구는 `UI_T`에, `_L('한국어','English')` 문구는 `i18n.js` 맨 아래 `L_T`의 17개 언어(ko·en 제외)에 **한국어 문구를 키로** 넣는다.
     없으면 영어로 보인다. 숫자·이름은 `_L('대화 상대 {n}명','Members ({n})',{n:3})`처럼 `{이름}` 자리로 넘긴다(문장을 + 로 이어 붙이지 않는다).
   - `index.html`에 직접 적는 한국어 문구는 `data-l="영어"`(글자만), `data-l-html`(<br>·<strong> 섞임), `data-l-placeholder`·`data-l-title`·`data-l-aria-label`을 붙이고,
     같은 방법으로 `L_T`에 한국어 문구를 키로 넣는다(`js/ui-lang.js`의 `_applyHtmlL`이 바꿔 준다). 코드가 나중에 글자를 덮어쓰는 요소에는 붙이지 않는다.
6. **사용자가 알아볼 새 기능·개선을 넣으면 업데이트 소식도 같은 PR에 넣는다**: `home/updates/index.html` 맨 위에 `<li class="up">` 하나(달이 바뀌면 그 달 묶음도) + `home/index.html` '업데이트 소식' 4개를 맨 위 4개로 맞춘다.
   - 날짜는 `main`에 합치는 날(한국 시각), 이름표는 새 기능·개선(`imp`)·새 언어(`lang`), 글은 제목 한 줄 + 두세 문장 + 어디서 쓰는지(메뉴 이름 그대로). 코드 말·감사 번호는 쓰지 않는다.
   - 넣지 않는 것: 운영자 화면, 보안 규칙, 코드 정리, 아직 꺼져 있거나 날짜가 안 된 기능, 시험용 화면(`learn/`), 정해진 사람만 쓰는 만두 클래스. PR 설명에 소식 글을 적어 운영자가 확인하게 한다.

## 단추를 만들 때 (감사 UX-01)

- 누르는 것은 **진짜 단추** `<button type="button">`(다른 페이지로 가면 `<a href>`)로 만든다. `<div onclick>`·`<span onclick>`은 키보드로 갈 수 없고 화면 읽어 주기도 단추인 줄 모른다. 글자처럼 보이는 단추는 `class="txt-btn"`(회색은 `txt-btn sub`).
- 누르는 자리는 **높이 44px 이상**(애플·구글 권장). 글자가 작아도 `min-height`로 자리만 넓힌다. 문장 속 링크는 24px 이상(`legal-link`).
- 첫 화면들(`#lang-screen`·`#id-screen`·`#login-screen`·`#verify-screen`·`#guest-screen`)은 `style.css`의 한 규칙으로 가운데에 두고, 화면보다 길면 스크롤된다. `body`가 넘친 부분을 잘라 내므로(`overflow:hidden`) **새 첫 화면도 그 규칙에 넣는다**(안 넣으면 작은 휴대폰에서 아래쪽 단추에 손이 닿지 않는다).
- [앱 설치] 띠가 아래쪽 단추를 덮지 않게, 띠가 뜰 휴대폰에서는 `js/pwa.js`가 `body`에 `install-banner`를 붙여 그만큼 비워 둔다.

## 사람이 입력한 글을 화면에 넣을 때

이름·메시지·파일 이름·매장 안내 글처럼 사용자가 쓴 값은 `textContent`로 넣거나, HTML 문자열에 넣을 때는 `_esc()`(`js/core.js`)로 감싼다.
주소(사진·링크)는 `_safeUrl()`·`_safeHttpsUrl()`을 거친다. 안 하면 다른 사람 화면에서 남의 코드가 실행될 수 있다(XSS).

## 데이터베이스(Firestore)를 읽고 쓸 때 (감사 PF-01)

요금은 **읽은 문서 수**로 나온다(무료는 서비스 전체를 합쳐 하루 읽기 50,000번·쓰기 20,000번). 실시간 받기(`onSnapshot`)는 문서가 바뀔 때마다 **받고 있는 사람 수만큼** 다시 읽는다.

- **방 문서(`rooms/{방}`)가 가장 비싸다.** 한 번 바뀔 때마다 그 방을 보고 있는 한 사람당 2번 읽는다(대화 목록 1 + 메시지 보안 규칙이 방을 다시 확인 1).
  메시지 하나에 방 문서를 쓰는 횟수를 늘리지 않는다 — 보낼 때 방에 적을 것이 생기면 `js/outbox.js` `_outWrite`의 같은 묶음에 넣는다. '입력 중'처럼 자주 바뀌는 값은 방 문서에 두지 않는다.
- **같은 문서를 두 번 받지 않는다.** 열어 둔 방의 정보는 `_watchOpenRoom`(대화 목록 구독에서 골라 쓴다)·`_currentRoomData`, 다른 방은 `_cachedRoomData(방)`로 본다.
- **친구 프로필은 볼 때만 받는다.** 친구가 나오는 화면을 새로 만들면 `needFriends()`를 부르고(끝나면 다시 그리기), 받는 동안은 `_friendsLoading()`으로 '불러오는 중'을 보여 준다. `usersMap`에 친구가 처음부터 들어 있다고 생각하지 않는다.
- 잰 값(2026-12, 에뮬레이터에서 진짜 앱·보안 규칙·서버 코드로. 고치기 전 → 뒤): 둘이 보는 방의 메시지 하나 읽기 49 → 32번·쓰기 14 → 9번, 다섯이 보는 방 161 → 110번·33 → 17번, 앱을 한 번 켤 때 대화방·친구가 50이면 155 → 105번, 200이면 505 → 305번.

## 불러오는 순서 (중요)

`js/` 파일들은 모듈이 아니라 일반 `<script>`라서 **전역 변수·함수를 서로 공유**하고, `index.html`에 적힌 순서대로 실행된다.
화면의 `onclick="함수()"` 194곳이 전역 함수를 직접 부르므로 ES 모듈(`import`/`export`)로 바꾸지 않는다.

- `i18n/core.js`는 `js/` 파일보다 먼저다. 이 파일이 맨 끝에서 그 기기의 언어 파일(`i18n/<언어>.js`)을 `document.write`로 바로 뒤에 끼워 넣어, `js/` 파일이 실행될 때는 이미 그 언어 문구가 있다.
- 함수 안에서 다른 파일의 함수를 부르는 것은 괜찮다(클릭 등으로 나중에 실행되므로).
- **파일을 불러오는 순간 바로 실행되는 코드**(함수 밖에 있는 호출)는 그보다 **앞 파일**이나 같은 파일의 함수만 쓸 수 있다.
  뒤 파일의 함수를 쓰면 "정의되지 않음" 오류가 난다. 그래서 앱 시작 코드는 `js/app-start.js`(거의 마지막)에 둔다.
- **불러오는 도중에 '나중에 실행될 코드'를 등록하지 않는다** — `auth.onAuthStateChanged(...)`, `setTimeout(...)`, `addEventListener(...)`(단 `load`·`DOMContentLoaded`는 괜찮다),
  `fetch(...).then(...)` 같은 것을 함수 밖에서 등록하면, 뒤쪽 파일을 불러오기 전에 실행돼 오류가 날 수 있다.
  이런 등록은 `whenAllLoaded(function(){ ... });`로 감싼다. 감싼 일은 `js/ready.js`(맨 마지막)가 실행한다.
  (실제로 로그인 상태 처리가 `js/ui-lang.js`를 불러오기 전에 실행돼 온보딩이 안 뜨는 문제가 있어서 이렇게 했다.)
- 새 파일을 끼워 넣을 위치는 그 파일이 바로 실행하는 코드가 무엇을 쓰는지 보고 정한다. 잘 모르겠으면 `app-start.js` 바로 앞에 둔다.
  `ready.js`는 항상 맨 마지막이다.

## 자동 검사

화면 코드(`*.html`·`js/`·`i18n.js`·`i18n/`·`class/`·`talk/`·`learn/`·`home/`·`lib/`·`style.css`·`sw.js`)가 바뀐 PR마다 `.github/workflows/frontend-check.yml`이 돈다.
- 정적 검사 `tests/frontend/check.mjs`: 파일 목록·순서, `sw.js` 캐시 목록, `?v=` 표시, 문법, 없는 함수·변수, 화면 버튼이 부르는 함수, 불러오는 순서 문제, 사람이 입력한 값(이름·메시지 등)을 `_esc()` 없이 `innerHTML`로 넣는 곳,
  비밀 키(Firebase 웹 설정 키 말고 다른 구글 API 키·AI 키 등)가 파일에 들어간 곳과 화면 코드가 구글 번역·사진 API를 직접 부르는 곳 — **이 저장소는 공개라 키는 서버(Render 환경변수)에만 둔다**
  `i18n/` 파일이 원본 `i18n.js`와 같은지(`i18n-build.mjs`를 안 돌렸는지),
  번역 언어 목록이 곳마다 같은지 — `index.html`의 언어 선택 상자 5곳(`#my-lang`·`#pe-lang`·`#pe-ui-lang`·`#dict-from`·`#dict-to`), `i18n.js`의 `detectBrowserLang`, 한 화면으로 대화의 말하기 단추 글자(`js/one-screen.js` `ONE_T`), 마주보기 통역의 언어·문구(`talk/index.html` `LANGS`·`S`), 링크 미리보기·소개 홈페이지의 "N개 언어".
  **번역 언어를 더하거나 뺄 때**는 이 곳들과 화면 문구가 없는 언어의 대신 쓸 화면 언어(`js/ui-lang.js` `UI_LANG_FALLBACK`, `i18n.js` `_i18nStart`), 서버 목록(`mandu-server`의 `server/rooms.py` `JOIN_LANGS`, `server/translate_engine.py` `LANG_NAMES`)도 함께 고친다
  만두 클래스(`class/`) 번역 언어가 학생 화면 `LANGS`·교수님 화면·`firestore.rules`에서 같은지, 학생 화면 문구 `T`가 언어마다 빠짐없는지(감사 CQ-01),
  만두 클래스 두 화면과 마주보기 통역이 불러오는 파일이 있는지·`?v=` 표시, 문법, 없는 함수·변수(다른 화면에만 있는 함수 포함), 같은 이름을 두 파일에서 만든 곳, 수업 이름·자막·말한 글을 `innerHTML`로 넣는 곳(감사 CQ-02),
  필수 라이브러리(`lib/`)가 받은 그대로인지·화면마다 Firebase 버전이 같은지·바깥 서버를 기다리는 `<script>`나 글꼴이 없는지(감사 ST-02),
  첫 화면들에 키보드로 갈 수 없는 가짜 단추(`<span onclick>` 등)가 없는지(감사 UX-01),
  잠든 서버를 깨우는 시간이 메신저·마주보기 통역·만두 클래스에서 같은지(감사 ST-02)
- 타입 검사 `npm run types`(tests/frontend): 오타 난 함수·속성 이름, 잘못된 값 종류(예: 숫자에 글자 함수). 메신저 앱은 `tsconfig.json`,
  만두 클래스는 화면마다 따로 `tsconfig.class-teacher.json`·`tsconfig.class-student.json`(두 화면과 앱에 `auth`·`db`·`show` 같은 같은 이름이 있어 한 번에 보면 가짜 오류가 난다).
  밖에서 불러오는 라이브러리나 `index.html` 안의 함수를 새로 쓰면 `tests/frontend/types/globals.d.ts`(만두 클래스는 `types/class.d.ts`)에 한 줄 알려 준다.
- 브라우저 검사 `tests/frontend/smoke.mjs`: 첫 화면(온보딩·로그인·손님 링크·영어)이 오류 없이 뜨는지, 일본어·태국어 휴대폰은 그 언어 파일 하나만 받아 처음부터 그 언어로 뜨는지, 화면 언어를 바꾸면 받아서 적용하는지.
  앱이 못 뜰 때는 파일을 일부러 끊어서: 바깥 서비스가 답이 없어도 뜨는지, 한 번 끊긴 파일은 다시 받는지, 못 받으면 그 나라 말 안내와 [다시 시도하기]가 나오고 연결되면 열리는지, 새 버전이 나온 직후 오프라인용 저장본(`sw.js`)에 예전 파일이 섞이지 않는지(감사 ST-02).
  메시지 보내기는 가짜 Firebase로 로그인해서: 저장이 거절되면 글이 남고(앱을 다시 켜도) [다시 보내기]로 한 번만 가는지, 보내는 동안 방을 옮겨도 다른 방에 섞이지 않는지(감사 ST-01).
  메시지 하나에 방 문서를 한 번만 쓰는지·같은 방을 두 번 받지 않는지·친구를 볼 때만 받는지, 다 읽은 방에 안 읽음 숫자가 남지 않는지(감사 PF-01).
  손님 링크는 가짜 Firebase로: 없는 가게·만료된 초대·인터넷 끊김을 다르게 안내하는지, 다시 연결되면 그 자리에서 대화방까지 들어가는지(감사 ST-03).
  잠든 서버는 거절하는 서버·천천히 깨어나는 서버를 흉내 내서: 몰리지 않게 다시 깨우는지, 늦는 이유를 보낸 사람·받는 손님에게 알리는지, 깨어나면 번역과 알림이 가는지, 기다린 횟수가 맞는지(`js/server-wake.js`).
  마주보기 통역은 가짜 마이크로 말해서(인터넷 없이 돈다: `node smoke.mjs talk`): 두 쪽에 번역이 보이고 읽어 주는지, 켜 둔 채 쉬어도 서버가 잠들지 않는지(아무도 안 쓰는 화면은 서버를 깨워 두지 않는지), 잠든 서버·끊긴 인터넷을 바르게 알리는지, 깨어나면 저절로 번역하는지, 대화를 지우면 지난 손님의 말이 나오지 않는지, 25개 언어의 안내가 작은 휴대폰에서 잘리지 않는지.
  작은 휴대폰(360×640)에서 첫 화면들의 단추를 모두 손가락으로 누를 수 있는지(44px 이상)·키보드(Tab)로 갈 수 있는지(감사 UX-01).
  만두 클래스는 가짜 Firebase(`tests/frontend/fake-firebase.js`)로 교수님 로그인→지난 수업 목록→수업 만들기, 학생 코드 입력→언어 고르기→자막 화면→늦게 온 학생 [앞부분 번역하기], 다른 컴퓨터에서 [이어서 하기]→두 창 동시 송출 막기(가짜 마이크), 학기 과목 만들기→회차 시작·과목 QR로 들어온 학생이 진행 중인 회차로 저절로 옮겨 가는지·지난 회차 다시 보기가 오류 없이 되는지(인터넷 없이 돈다: `node smoke.mjs class`).
  만두 클래스의 잠든 서버는 거절하는 서버·끊긴 인터넷을 흉내 내서: 수업이 저절로 하나만 만들어지는지, 자는 동안 말한 문장이 한국어로 먼저 나가고 깨어난 뒤 번역이 한 번만 더해지는지, 한 시간 쉬어도 잠들지 않는지, 학생 화면이 실패가 아니라 '번역하는 중'이라고 알리는지

PR을 올리기 전에 직접 돌려 본다: `cd tests/frontend && npm install && node check.mjs && npm run types && node smoke.mjs`
(브라우저가 없으면 `npx playwright install chromium`). 검사가 실패하면 검사를 끄지 말고 코드를 고친다.

## 배포

- 웹앱(`index.html`·`js/`·`style.css` 등): `main`에 합치면 반영된다.
- 보안 규칙: `firestore.rules`를 고쳐 PR → `main`에 합치면 `.github/workflows/deploy-firestore-rules.yml`이
  규칙 테스트를 돌리고 통과하면 Firebase(mandutok)에 자동 게시한다. 합친 뒤 Actions 탭에서 "Deploy Firestore rules" 성공까지 확인한다.
- 서버는 별도 저장소(`mandu-server`, Render)에 있다.

## 오류 수집

- 자체 집계: `js/error-report.js` → 서버 `/api/errors/report` → 운영자 화면 '최근 7일 오류'.
  만두 클래스 화면은 `class/report.js`가 같은 곳으로 보낸다(운영자 화면에 '만두 클래스(교수님)'·'만두 클래스(학생)'으로 보임).
- Sentry(tm-link 조직): 앱은 `index.html` 맨 위의 Loader 스크립트(`mandu-web` 프로젝트 — 만두 클래스 화면은 `class/report.js`에 같은 설정, 바꿀 때 둘 다), 서버는 Render 환경변수 `SENTRY_DSN`(`mandu-server` 프로젝트).
  개인정보(사용자 정보·주소의 ? 뒤 값·화면 행동 기록·로그인 토큰·메시지 본문)는 보내지 않게 설정돼 있다. 설정을 바꿀 때 이 원칙을 지킨다.
