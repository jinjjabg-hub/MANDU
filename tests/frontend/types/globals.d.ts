// 타입 검사(tsc --checkJs)용 설명 파일 — 앱 코드에는 들어가지 않는다. 사용: tests/frontend 에서 `npm run types`
// 목적: 오타 난 함수·변수 이름, 잘못된 값 종류, 없는 속성 같은 '진짜 실수'만 잡고, 화면 칸 형식 같은 잡음은 끈다.
// 화면 칸 설명(HTMLElement 등)은 만두 클래스(class.d.ts)와 같이 쓰려고 dom.d.ts 에 있다.
/// <reference path="dom.d.ts" />

// 밖에서 불러오는 라이브러리 (index.html 의 <script src>)
declare var firebase: any;
declare var QRCode: any;
declare var Kakao: any;
declare var PortOne: any;
// index.html 안에 직접 적힌 함수
declare function openInBrowser(): void;
declare function bootDone(): void;   // 시작 지킴이 (감사 ST-02)
declare function bootWait(): void;
