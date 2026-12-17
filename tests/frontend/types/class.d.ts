// 만두 클래스 두 화면(class/)의 타입 검사용 설명 파일 — 화면 코드에는 들어가지 않는다 (감사 CQ-02, B-12)
// 사용: tests/frontend 에서 `npm run types` (tsconfig.class-teacher.json · tsconfig.class-student.json 이 이 파일을 쓴다)
/// <reference path="dom.d.ts" />

// 밖에서 불러오는 라이브러리 (각 화면 <head> 의 <script src>)
declare var firebase: any;   // Firebase SDK(compat)
declare var QRCode: any;     // QR 그리기(qrcodejs) — 교수님 화면만 불러온다
// report.js·common.js 가 window 에 붙이는 오류 알림 함수
declare function classReport(where: string, err?: any): void;

// 화면 칸 — 두 화면에서만 쓰는 속성(잡음 줄이기). 앱과 같이 쓰는 것은 dom.d.ts
interface HTMLElement { href: string; }            // 링크(<a>) 주소 — 교수님 화면 운영자 메일 링크
interface ChildNode { classList: DOMTokenList; }   // 학생 화면 자막 한 줄의 첫 칸(div)
