// 타입 검사용 화면 칸 설명 — 메신저 앱(globals.d.ts)과 만두 클래스(class.d.ts)가 같이 쓴다. 앱 코드에는 들어가지 않는다.

// getElementById 가 돌려주는 칸은 입력창·버튼·이미지일 수 있다 — 자주 쓰는 속성을 알려 둔다(잡음 줄이기)
interface HTMLElement {
  value: any; disabled: boolean; checked: boolean; src: string; placeholder: string; type: string;
  selectionStart: number | null; selectionEnd: number | null;
  setSelectionRange(start: number | null, end: number | null): void;
}
interface Element {
  dataset: DOMStringMap; style: CSSStyleDeclaration; onclick: any; placeholder: string; offsetHeight: number;
  toDataURL(type?: string): string;
}
// 앱이 window 에 잠깐 붙여 두는 값들(_myBilling, MANDU_INAPP 등)과 오래된 브라우저 이름(webkitAudioContext 등)
interface Window { [key: string]: any; }
// 실험 기능(연락처 고르기·설치된 앱 확인·iOS 홈 화면 모드)
interface Navigator { contacts?: any; getInstalledRelatedApps?: any; standalone?: boolean; }
// Firebase·서버 오류에 붙는 값
interface Error { code?: any; status?: any; }
