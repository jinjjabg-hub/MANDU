# lib/ — 앱에 꼭 필요한 바깥 라이브러리

앱이 열리려면 꼭 있어야 하는 파일이라 우리 저장소에 둡니다(감사 ST-02).
예전에는 구글(www.gstatic.com)·cdnjs 서버에서 받았는데, 그 서버가 막히거나 답이 없으면 로그인·손님 화면이 아예 뜨지 않았습니다.

| 파일 | 무엇 | 받은 곳 | 사용 허가 |
|---|---|---|---|
| `firebase-12.6.0/firebase-*-compat.js` | 로그인·대화 저장·푸시(Firebase) | npm `firebase@12.6.0` | Apache-2.0 (`firebase-12.6.0/LICENSE`) |
| `qrcode-1.0.0.min.js` | QR 그리기(davidshimjs/qrcodejs) | npm `qrcodejs@1.0.0` — cdnjs의 같은 버전과 내용이 같음 | MIT |

**내용은 고치지 않습니다.** 받은 그대로인지 `SHA256SUMS`와 비교하고, 다르면 자동 검사(`tests/frontend/check.mjs`)가 실패합니다.

## 새 버전으로 바꿀 때

1. `npm pack firebase@새버전`으로 받아 `lib/firebase-새버전/`에 `firebase-app·auth·firestore·messaging-compat.js`와 `LICENSE`를 넣고, 예전 폴더는 지웁니다.
   폴더 이름에 버전이 있어야 휴대폰이 새 파일을 받습니다(서비스 워커가 `lib/`는 저장해 둔 것을 먼저 씁니다).
2. 주소를 바꿀 곳: `index.html`, `class/teacher.html`, `class/student.html`, `talk/index.html`, `learn/index.html`, `sw.js`(`ASSETS`와 `CACHE` 숫자),
   그리고 구글에서 받는 `firebase-messaging-sw.js`(푸시 전용). 한 곳이라도 버전이 다르면 자동 검사가 알려 줍니다.
3. `cd lib && sha256sum firebase-*/*.js *.js > SHA256SUMS`
