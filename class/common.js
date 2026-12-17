// 만두 클래스 두 화면(교수님 class/teacher.html · 학생 class/student.html)이 같이 쓰는 것 (감사 AR-01, B-12)
// 각 화면은 report.js(오류 알림) → Firebase SDK → 이 파일 → 화면 파일(teacher.js · student.js) 순서로 불러온다.
// 모듈이 아닌 일반 <script> 라서 여기서 만든 이름을 화면 파일이 그대로 쓴다. 화면 파일에서 같은 이름을 또 만들면
// 그 화면 코드 전체가 돌지 않으므로 tests/frontend/check.mjs 가 막는다. 이 파일을 고치면 두 html 의 common.js?v= 를 1 올린다.

if (!window.classReport) window.classReport = () => {};   // report.js 를 못 불러와도 화면은 그대로 돈다

// Firebase 웹 설정 — 비밀 키가 아니다(메신저 js/core.js 와 같은 공개 값, 읽고 쓰는 권한은 firestore.rules 가 지킨다).
// 교수님 화면은 메신저와 로그인을 같이 쓰려고 기본 앱으로, 학생 화면은 익명 로그인이 메신저에 섞이지 않게 이름 붙은 앱('mandu-class')으로 연다.
const CLASS_FIREBASE = {
  apiKey:"AIzaSyAmebb0FQ4MxywQlMGgm8zrL2Ta97eskbo",
  authDomain:"mandutok.firebaseapp.com",
  projectId:"mandutok",
  storageBucket:"mandutok.firebasestorage.app",
  messagingSenderId:"1035686595939",
  appId:"1:1035686595939:web:bea62dd7797325cff41756"
};
const FV = firebase.firestore.FieldValue;

const $ = id => document.getElementById(id);
const show = (id, on) => $(id).classList.toggle('hidden', !on);

// 날짜·시각 글자 (자막 파일 이름·줄 앞 시각)
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const hms = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
