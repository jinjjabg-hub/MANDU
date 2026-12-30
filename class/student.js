// 만두 클래스 — 학생 화면(class/student.html)의 코드. 같이 쓰는 것($·show·Firebase 설정·날짜 글자)은 common.js 에 있고 먼저 불러온다.
// 고치면 student.html 의 student.js?v= 를 1 올린다. 화면 문구는 아래 T 에 언어마다 넣는다(학생은 여러 나라 사람).
// 번역 언어 목록 LANGS 가 만두 클래스 언어의 기준이다 — 바꾸면 CLAUDE.md 의 class/ 줄에 적힌 곳을 함께 고친다.

const LANGS = [
  ['en','🇺🇸','English'],['zh','🇨🇳','中文'],['vi','🇻🇳','Tiếng Việt'],['ja','🇯🇵','日本語'],
  ['mn','🇲🇳','Монгол'],['id','🇮🇩','Bahasa Indonesia'],['th','🇹🇭','ภาษาไทย'],['hi','🇮🇳','हिन्दी'],
  ['ar','🇸🇦','العربية'],['es','🇪🇸','Español'],['fr','🇫🇷','Français'],['de','🇩🇪','Deutsch'],
  ['pt','🇧🇷','Português'],['it','🇮🇹','Italiano'],['da','🇩🇰','Dansk'],['ru','🇷🇺','Русский'],
  ['uz','🇺🇿','Oʻzbekcha'],['si','🇱🇰','සිංහල'],['ta','🇱🇰','தமிழ்'],['ne','🇳🇵','नेपाली'],
  ['km','🇰🇭','ខ្មែរ'],['my','🇲🇲','မြန်မာ']
];
// 한국어(자막만) — 번역 없이 교수님 말(한국어 원문)을 그대로 본다. 청각장애 학생·한국 학생용, 번역비 0원 (감사 B-10).
// 번역할 언어가 아니라서 위 LANGS(번역 언어 = 교수님 화면·서버·보안 규칙 목록과 같아야 함)에 넣지 않고,
// 접속 표시(beat)도 보내지 않는다 → 이 학생 때문에 교수님 화면의 접속 언어나 번역 글자가 늘지 않는다.
// (보안 규칙도 'ko' 접속 표시는 거절한다 — 보내면 1분마다 거절 오류가 쌓인다)
const KO = ['ko','🇰🇷','한국어 (자막만)'];
const findLang = c => c === KO[0] ? KO : LANGS.find(l => l[0] === c);
// 화면 문구 (짧게) — 없는 언어는 영어. 아직 언어를 안 고른 학생(코드 입력 화면)에게는 휴대폰 언어로 보인다
// six·net·cap·fail·conn: 안 되는 이유를 학생의 언어로 알린다(감사 UX-03) — 6자리 안내·인터넷 연결·오늘 번역 한도·번역 실패·연결 끊김 띠
// cu·cuing·cufail: 늦게 온 학생 보충 번역(감사 UX-02, B-15) — [앞부분 번역하기] 버튼·번역하는 중·실패 안내 (한도는 위 cap 을 같이 쓴다)
// nap: 번역 서버가 깨어나는 중이라 번역이 늦을 때 그 까닭 — 마주보기 통역(talk/index.html S)과 같은 말
// replay: 끝난 수업 다시 보기(감사 UX-01, B-17) — '{d}까지 다시 볼 수 있어요'. {d} 자리에 그 언어 날짜·시각이 들어간다
// nolive·auto·past·round: 학기 과목 QR(감사 UX-05 ③, B-20) — 진행 중인 회차가 없을 때 안내·저절로 바뀐다는 안내·지난 회차 목록·'{n}회차'
//   (six 는 6자리 수업 코드와 8자리 과목 코드를 함께 안내한다)
// ko: 한국어(자막만)을 고른 학생과 한국어 휴대폰
const T = {
  ko:{wait:'수업 시작을 기다리고 있어요',pause:'일시정지',end:'수업이 끝났어요',latest:'최신 자막',nf:'수업을 찾을 수 없어요. 코드를 확인해 주세요.',notr:'(번역 안 됨)',pp:'익명 접속 번호, 고른 언어, 마지막 접속 시각만 기록해요. 이름이나 이메일은 받지 않아요.',ppl:'개인정보처리방침',six:'6자리 또는 8자리 숫자를 넣어 주세요.',net:'인터넷에 연결되어 있지 않아요. 연결을 확인한 뒤 Join을 다시 눌러 주세요.',cap:'오늘 번역 한도에 도달해 한국어만 나와요.',fail:'이 문장은 번역에 실패했어요.',conn:'연결이 끊겼어요 — 다시 연결 중…',save:'자막 저장',copied:'자막을 복사했어요. 메모 앱에 붙여 넣어 보관하세요.',cu:'앞부분 번역하기',cuing:'번역하는 중…',cufail:'번역하지 못했어요. 잠시 뒤 다시 눌러 주세요.',nap:'번역을 준비하고 있어요. 처음 한 번은 1분쯤 걸려요',replay:'{d}까지 다시 볼 수 있어요.',nolive:'지금 진행 중인 수업이 없어요',auto:'교수님이 수업을 시작하면 이 화면이 저절로 바뀌어요.',past:'지난 수업 다시 보기',round:'{n}회차'},
  en:{wait:'Waiting for the class to start',pause:'Paused',end:'The class has ended',latest:'Latest',nf:'Class not found. Check the code.',notr:'(not translated)',pp:'We record only your language, an anonymous ID and when you were last active — no name or email.',ppl:'Privacy policy',six:'Please enter the 6- or 8-digit code.',net:'No internet connection. Check your connection, then tap Join again.',cap:'Today’s translation limit has been reached, so only Korean is shown.',fail:'This sentence couldn’t be translated.',conn:'Connection lost — reconnecting…',save:'Save captions',copied:'Captions copied. Paste them into a notes app to keep them.',cu:'Translate earlier lines',cuing:'Translating…',cufail:'Couldn’t translate. Please try again in a moment.',nap:'Getting the translation ready. The first time takes about a minute',replay:'You can view the captions again until {d}.',nolive:'No class is in session right now',auto:'When the professor starts the class, this screen will switch to it automatically.',past:'Review past classes',round:'Session {n}'},
  ja:{wait:'授業の開始を待っています',pause:'一時停止中',end:'授業が終了しました',latest:'最新へ',nf:'授業が見つかりません。コードを確認してください。',notr:'(未翻訳)',pp:'記録するのは、選んだ言語・匿名ID・最終接続時刻だけです（名前やメールアドレスは不要）。',ppl:'プライバシーポリシー',six:'6桁または8桁の数字を入力してください。',net:'インターネットに接続されていません。接続を確認してから、もう一度「Join」を押してください。',cap:'今日の翻訳の上限に達したため、韓国語のみ表示されます。',fail:'この文は翻訳できませんでした。',conn:'接続が切れました — 再接続しています…',save:'字幕を保存',copied:'字幕をコピーしました。メモアプリに貼り付けて保存してください。',cu:'前の部分を翻訳',cuing:'翻訳しています…',cufail:'翻訳できませんでした。少し待ってからもう一度押してください。',nap:'翻訳を準備しています。最初の1回は1分ほどかかります',replay:'{d}まで字幕をもう一度見られます。',nolive:'現在進行中の授業はありません',auto:'先生が授業を始めると、この画面は自動的に切り替わります。',past:'過去の授業をもう一度見る',round:'第{n}回'},
  zh:{wait:'等待上课开始',pause:'已暂停',end:'课程已结束',latest:'最新',nf:'找不到课程，请检查代码。',notr:'(未翻译)',pp:'我们只记录你选择的语言、匿名ID和最近在线时间，不收集姓名或邮箱。',ppl:'隐私政策',six:'请输入6位或8位数字。',net:'没有网络连接。请检查网络后，再点一次 Join。',cap:'今天的翻译额度已用完，只显示韩语。',fail:'这句话没能翻译。',conn:'连接已断开 — 正在重新连接…',save:'保存字幕',copied:'字幕已复制。请粘贴到备忘录应用中保存。',cu:'翻译前面的内容',cuing:'正在翻译…',cufail:'翻译失败，请稍后再试。',nap:'正在准备翻译，第一次大约需要1分钟',replay:'{d}之前可以再次查看字幕。',nolive:'现在没有正在进行的课程',auto:'老师开始上课后，此页面会自动切换。',past:'回看以往课程',round:'第{n}次课'},
  vi:{wait:'Đang chờ lớp học bắt đầu',pause:'Tạm dừng',end:'Lớp học đã kết thúc',latest:'Mới nhất',nf:'Không tìm thấy lớp học. Hãy kiểm tra mã.',notr:'(chưa dịch)',pp:'Chúng tôi chỉ ghi lại ngôn ngữ bạn chọn, một mã ẩn danh và thời gian truy cập gần nhất — không cần tên hay email.',ppl:'Chính sách quyền riêng tư',six:'Vui lòng nhập mã gồm 6 hoặc 8 chữ số.',net:'Không có kết nối Internet. Hãy kiểm tra kết nối rồi nhấn Join lại.',cap:'Đã hết hạn mức dịch của hôm nay nên chỉ hiển thị tiếng Hàn.',fail:'Không dịch được câu này.',conn:'Mất kết nối — đang kết nối lại…',save:'Lưu phụ đề',copied:'Đã sao chép phụ đề. Hãy dán vào ứng dụng ghi chú để lưu lại.',cu:'Dịch phần trước',cuing:'Đang dịch…',cufail:'Không dịch được. Vui lòng thử lại sau giây lát.',nap:'Đang chuẩn bị bản dịch. Lần đầu mất khoảng 1 phút',replay:'Bạn có thể xem lại phụ đề đến {d}.',nolive:'Hiện không có lớp học nào đang diễn ra',auto:'Khi giảng viên bắt đầu buổi học, màn hình này sẽ tự động chuyển sang.',past:'Xem lại các buổi học trước',round:'Buổi {n}'},
  es:{wait:'Esperando a que empiece la clase',pause:'En pausa',end:'La clase ha terminado',latest:'Lo último',nf:'No se encontró la clase. Revisa el código.',notr:'(sin traducir)',pp:'Solo registramos tu idioma, un ID anónimo y tu última conexión; no pedimos nombre ni correo.',ppl:'Política de privacidad',six:'Introduce el código de 6 u 8 dígitos.',net:'No hay conexión a internet. Revisa la conexión y vuelve a pulsar Join.',cap:'Se alcanzó el límite de traducción de hoy; solo se muestra el coreano.',fail:'No se pudo traducir esta frase.',conn:'Conexión perdida — reconectando…',save:'Guardar subtítulos',copied:'Subtítulos copiados. Pégalos en una app de notas para guardarlos.',cu:'Traducir lo anterior',cuing:'Traduciendo…',cufail:'No se pudo traducir. Inténtalo de nuevo en un momento.',nap:'Preparando la traducción. La primera vez tarda alrededor de un minuto',replay:'Puedes volver a ver los subtítulos hasta el {d}.',nolive:'Ahora mismo no hay ninguna clase en curso',auto:'Cuando el profesor empiece la clase, esta pantalla cambiará automáticamente.',past:'Ver clases anteriores',round:'Sesión {n}'},
  fr:{wait:'En attente du début du cours',pause:'En pause',end:'Le cours est terminé',latest:'Plus récent',nf:'Cours introuvable. Vérifiez le code.',notr:'(non traduit)',pp:'Nous enregistrons uniquement votre langue, un identifiant anonyme et votre dernière connexion — ni nom ni e-mail.',ppl:'Politique de confidentialité',six:'Saisissez le code à 6 ou 8 chiffres.',net:'Pas de connexion internet. Vérifiez la connexion, puis appuyez de nouveau sur Join.',cap:'La limite de traduction du jour est atteinte : seul le coréen est affiché.',fail:'Cette phrase n’a pas pu être traduite.',conn:'Connexion perdue — reconnexion…',save:'Enregistrer les sous-titres',copied:'Sous-titres copiés. Collez-les dans une app de notes pour les garder.',cu:'Traduire les phrases précédentes',cuing:'Traduction en cours…',cufail:'Échec de la traduction. Réessayez dans un instant.',nap:'Préparation de la traduction. La première fois, cela prend environ une minute',replay:'Vous pouvez revoir les sous-titres jusqu’au {d}.',nolive:'Aucun cours n’a lieu en ce moment',auto:'Quand le professeur commencera le cours, cet écran basculera automatiquement.',past:'Revoir les cours précédents',round:'Séance {n}'},
  de:{wait:'Warten auf den Beginn der Vorlesung',pause:'Pausiert',end:'Die Vorlesung ist beendet',latest:'Neueste',nf:'Vorlesung nicht gefunden. Bitte Code prüfen.',notr:'(nicht übersetzt)',pp:'Gespeichert werden nur Ihre Sprache, eine anonyme ID und der Zeitpunkt Ihrer letzten Aktivität – kein Name, keine E-Mail.',ppl:'Datenschutzerklärung',six:'Bitte den 6- oder 8-stelligen Code eingeben.',net:'Keine Internetverbindung. Bitte Verbindung prüfen und dann erneut auf Join tippen.',cap:'Das heutige Übersetzungslimit ist erreicht – es wird nur Koreanisch angezeigt.',fail:'Dieser Satz konnte nicht übersetzt werden.',conn:'Verbindung unterbrochen – wird wiederhergestellt…',save:'Untertitel speichern',copied:'Untertitel kopiert. Zum Aufbewahren in eine Notiz-App einfügen.',cu:'Frühere Sätze übersetzen',cuing:'Wird übersetzt…',cufail:'Übersetzung fehlgeschlagen. Bitte gleich noch einmal versuchen.',nap:'Die Übersetzung wird vorbereitet. Beim ersten Mal dauert es etwa eine Minute',replay:'Sie können die Untertitel bis zum {d} erneut ansehen.',nolive:'Gerade läuft keine Vorlesung',auto:'Sobald die Lehrkraft die Vorlesung startet, wechselt dieser Bildschirm automatisch.',past:'Frühere Vorlesungen ansehen',round:'Sitzung {n}'},
  th:{wait:'กำลังรอให้ชั้นเรียนเริ่ม',pause:'หยุดชั่วคราว',end:'ชั้นเรียนจบแล้ว',latest:'ล่าสุด',nf:'ไม่พบชั้นเรียน กรุณาตรวจสอบรหัส',notr:'(ยังไม่แปล)',pp:'เราบันทึกเฉพาะภาษาที่คุณเลือก รหัสนิรนาม และเวลาที่ใช้งานล่าสุด ไม่เก็บชื่อหรืออีเมล',ppl:'นโยบายความเป็นส่วนตัว',six:'กรุณาใส่รหัสตัวเลข 6 หรือ 8 หลัก',net:'ไม่มีการเชื่อมต่ออินเทอร์เน็ต กรุณาตรวจสอบการเชื่อมต่อ แล้วกด Join อีกครั้ง',cap:'ถึงขีดจำกัดการแปลของวันนี้แล้ว จึงแสดงเฉพาะภาษาเกาหลี',fail:'แปลประโยคนี้ไม่สำเร็จ',conn:'การเชื่อมต่อขาดหาย — กำลังเชื่อมต่อใหม่…',save:'บันทึกคำบรรยาย',copied:'คัดลอกคำบรรยายแล้ว วางลงในแอปโน้ตเพื่อเก็บไว้',cu:'แปลส่วนก่อนหน้า',cuing:'กำลังแปล…',cufail:'แปลไม่สำเร็จ โปรดลองอีกครั้งในอีกสักครู่',nap:'กำลังเตรียมการแปล ครั้งแรกใช้เวลาประมาณ 1 นาที',replay:'ดูคำบรรยายย้อนหลังได้ถึง {d}',nolive:'ขณะนี้ไม่มีชั้นเรียนที่กำลังดำเนินอยู่',auto:'เมื่ออาจารย์เริ่มชั้นเรียน หน้าจอนี้จะเปลี่ยนให้อัตโนมัติ',past:'ดูชั้นเรียนก่อนหน้าย้อนหลัง',round:'ครั้งที่ {n}'},
  mn:{wait:'Хичээл эхлэхийг хүлээж байна',pause:'Түр зогссон',end:'Хичээл дууслаа',latest:'Хамгийн сүүлийн',nf:'Хичээл олдсонгүй. Кодоо шалгана уу.',notr:'(орчуулаагүй)',pp:'Бид зөвхөн таны сонгосон хэл, нэргүй ID болон хамгийн сүүлд идэвхтэй байсан цагийг бүртгэнэ — нэр, имэйл авахгүй.',ppl:'Нууцлалын бодлого',six:'6 эсвэл 8 оронтой кодоо оруулна уу.',net:'Интернэт холболт алга. Холболтоо шалгаад Join товчийг дахин дарна уу.',cap:'Өнөөдрийн орчуулгын хязгаарт хүрсэн тул зөвхөн солонгос хэлээр харагдана.',fail:'Энэ өгүүлбэрийг орчуулж чадсангүй.',conn:'Холболт тасарлаа — дахин холбогдож байна…',save:'Хадмалыг хадгалах',copied:'Хадмалыг хууллаа. Хадгалахын тулд тэмдэглэлийн апп-д буулгана уу.',cu:'Өмнөх хэсгийг орчуулах',cuing:'Орчуулж байна…',cufail:'Орчуулж чадсангүй. Түр хүлээгээд дахин оролдоно уу.',nap:'Орчуулгыг бэлдэж байна. Эхний удаад 1 минут орчим болно',replay:'{d} хүртэл хадмалыг дахин үзэх боломжтой.',nolive:'Одоогоор явагдаж буй хичээл алга',auto:'Багш хичээлээ эхлүүлэхэд энэ дэлгэц автоматаар солигдоно.',past:'Өмнөх хичээлүүдийг дахин үзэх',round:'{n}-р хичээл'},
  hi:{wait:'कक्षा शुरू होने की प्रतीक्षा है',pause:'रुका हुआ',end:'कक्षा समाप्त हो गई है',latest:'नवीनतम',nf:'कक्षा नहीं मिली। कोड जाँचें।',notr:'(अनुवाद नहीं)',pp:'हम केवल आपकी भाषा, एक गुमनाम ID और आपके अंतिम सक्रिय समय को दर्ज करते हैं — नाम या ईमेल नहीं।',ppl:'गोपनीयता नीति',six:'कृपया 6 या 8 अंकों का कोड डालें।',net:'इंटरनेट कनेक्शन नहीं है। कनेक्शन जाँचें, फिर Join दोबारा दबाएँ।',cap:'आज की अनुवाद सीमा पूरी हो गई है, इसलिए केवल कोरियाई दिखाई दे रही है।',fail:'इस वाक्य का अनुवाद नहीं हो सका।',conn:'कनेक्शन टूट गया — फिर से जोड़ा जा रहा है…',save:'कैप्शन सहेजें',copied:'कैप्शन कॉपी हो गए। सहेजने के लिए इन्हें किसी नोट्स ऐप में पेस्ट करें।',cu:'पिछले हिस्से का अनुवाद करें',cuing:'अनुवाद हो रहा है…',cufail:'अनुवाद नहीं हो सका। कृपया थोड़ी देर बाद फिर से कोशिश करें।',nap:'अनुवाद तैयार हो रहा है। पहली बार में लगभग 1 मिनट लगता है',replay:'आप {d} तक कैप्शन फिर से देख सकते हैं।',nolive:'अभी कोई कक्षा नहीं चल रही है',auto:'जब प्रोफ़ेसर कक्षा शुरू करेंगे, यह स्क्रीन अपने-आप बदल जाएगी।',past:'पिछली कक्षाएँ फिर से देखें',round:'सत्र {n}'},
  pt:{wait:'Aguardando o início da aula',pause:'Em pausa',end:'A aula terminou',latest:'Mais recente',nf:'Aula não encontrada. Verifique o código.',notr:'(sem tradução)',pp:'Registramos apenas seu idioma, um ID anônimo e seu último acesso — sem nome nem e-mail.',ppl:'Política de privacidade',six:'Digite o código de 6 ou 8 dígitos.',net:'Sem conexão com a internet. Verifique a conexão e toque em Join novamente.',cap:'O limite de tradução de hoje foi atingido; só o coreano está sendo exibido.',fail:'Não foi possível traduzir esta frase.',conn:'Conexão perdida — reconectando…',save:'Salvar legendas',copied:'Legendas copiadas. Cole-as em um app de notas para guardá-las.',cu:'Traduzir a parte anterior',cuing:'Traduzindo…',cufail:'Não foi possível traduzir. Tente novamente em instantes.',nap:'Preparando a tradução. A primeira vez leva cerca de um minuto',replay:'Você pode rever as legendas até {d}.',nolive:'Nenhuma aula em andamento agora',auto:'Quando o professor iniciar a aula, esta tela mudará automaticamente.',past:'Rever aulas anteriores',round:'Aula {n}'},
  ar:{wait:'في انتظار بدء المحاضرة',pause:'متوقف مؤقتًا',end:'انتهت المحاضرة',latest:'الأحدث',nf:'لم يتم العثور على المحاضرة. تحقق من الرمز.',notr:'(غير مترجم)',pp:'نسجّل فقط لغتك ومعرّفًا مجهول الهوية ووقت آخر نشاط لك — دون اسم أو بريد إلكتروني.',ppl:'سياسة الخصوصية',six:'أدخل الرمز المكوّن من 6 أو 8 أرقام.',net:'لا يوجد اتصال بالإنترنت. تحقّق من الاتصال ثم اضغط Join مرة أخرى.',cap:'تم الوصول إلى حد الترجمة لهذا اليوم، لذا يظهر النص الكوري فقط.',fail:'تعذّرت ترجمة هذه الجملة.',conn:'انقطع الاتصال — جارٍ إعادة الاتصال…',save:'حفظ الترجمة النصية',copied:'تم نسخ الترجمة النصية. الصقها في تطبيق الملاحظات للاحتفاظ بها.',cu:'ترجمة الجزء السابق',cuing:'جارٍ الترجمة…',cufail:'تعذّرت الترجمة. حاول مرة أخرى بعد قليل.',nap:'جارٍ تجهيز الترجمة. تستغرق المرة الأولى حوالي دقيقة واحدة',replay:'يمكنك مشاهدة الترجمة النصية مرة أخرى حتى {d}.',nolive:'لا توجد محاضرة جارية الآن',auto:'عندما يبدأ الأستاذ المحاضرة، ستنتقل هذه الشاشة إليها تلقائيًا.',past:'مراجعة المحاضرات السابقة',round:'الجلسة {n}'},
  id:{wait:'Menunggu kelas dimulai',pause:'Dijeda',end:'Kelas telah selesai',latest:'Terbaru',nf:'Kelas tidak ditemukan. Periksa kodenya.',notr:'(belum diterjemahkan)',pp:'Kami hanya mencatat bahasa Anda, ID anonim, dan waktu terakhir Anda aktif — tanpa nama atau email.',ppl:'Kebijakan privasi',six:'Masukkan kode 6 atau 8 digit.',net:'Tidak ada koneksi internet. Periksa koneksi, lalu ketuk Join lagi.',cap:'Batas terjemahan hari ini sudah tercapai, jadi hanya bahasa Korea yang ditampilkan.',fail:'Kalimat ini tidak dapat diterjemahkan.',conn:'Koneksi terputus — menyambungkan ulang…',save:'Simpan subtitel',copied:'Subtitel disalin. Tempelkan ke aplikasi catatan untuk menyimpannya.',cu:'Terjemahkan bagian sebelumnya',cuing:'Sedang menerjemahkan…',cufail:'Gagal menerjemahkan. Coba lagi sebentar lagi.',nap:'Sedang menyiapkan terjemahan. Pertama kali butuh sekitar 1 menit',replay:'Anda bisa melihat subtitel lagi sampai {d}.',nolive:'Saat ini tidak ada kelas yang berlangsung',auto:'Saat dosen memulai kelas, layar ini akan berpindah secara otomatis.',past:'Lihat lagi kelas sebelumnya',round:'Pertemuan {n}'},
  it:{wait:'In attesa che inizi la lezione',pause:'In pausa',end:'La lezione è terminata',latest:'Più recenti',nf:'Lezione non trovata. Controlla il codice.',notr:'(non tradotto)',pp:'Registriamo solo la tua lingua, un ID anonimo e l’ora dell’ultima attività, senza nome né e-mail.',ppl:'Informativa sulla privacy',six:'Inserisci il codice di 6 o 8 cifre.',net:'Nessuna connessione a internet. Controlla la connessione, poi tocca di nuovo Join.',cap:'Il limite di traduzione di oggi è stato raggiunto: viene mostrato solo il coreano.',fail:'Non è stato possibile tradurre questa frase.',conn:'Connessione persa — riconnessione in corso…',save:'Salva sottotitoli',copied:'Sottotitoli copiati. Incollali in un’app di note per conservarli.',cu:'Traduci la parte precedente',cuing:'Traduzione in corso…',cufail:'Traduzione non riuscita. Riprova tra poco.',nap:'Sto preparando la traduzione. La prima volta ci vuole circa un minuto',replay:'Puoi rivedere i sottotitoli fino al {d}.',nolive:'Al momento non c’è nessuna lezione in corso',auto:'Quando il docente inizierà la lezione, questa schermata cambierà automaticamente.',past:'Rivedi le lezioni precedenti',round:'Lezione {n}'},
  da:{wait:'Venter på at undervisningen starter',pause:'På pause',end:'Undervisningen er slut',latest:'Nyeste',nf:'Undervisningen blev ikke fundet. Tjek koden.',notr:'(ikke oversat)',pp:'Vi gemmer kun dit sprog, et anonymt ID og hvornår du sidst var aktiv – intet navn eller e-mail.',ppl:'Privatlivspolitik',six:'Indtast den 6- eller 8-cifrede kode.',net:'Ingen internetforbindelse. Tjek forbindelsen, og tryk så på Join igen.',cap:'Dagens oversættelsesgrænse er nået, så kun koreansk vises.',fail:'Denne sætning kunne ikke oversættes.',conn:'Forbindelsen blev afbrudt – genopretter…',save:'Gem undertekster',copied:'Underteksterne er kopieret. Indsæt dem i en note-app for at gemme dem.',cu:'Oversæt tidligere sætninger',cuing:'Oversætter…',cufail:'Kunne ikke oversætte. Prøv igen om lidt.',nap:'Oversættelsen gøres klar. Første gang tager det cirka et minut',replay:'Du kan se underteksterne igen indtil {d}.',nolive:'Der er ingen undervisning i gang lige nu',auto:'Når underviseren starter undervisningen, skifter denne skærm automatisk.',past:'Se tidligere undervisning igen',round:'Gang {n}'},
  ru:{wait:'Ожидание начала занятия',pause:'Пауза',end:'Занятие окончено',latest:'К последнему',nf:'Занятие не найдено. Проверьте код.',notr:'(не переведено)',pp:'Мы сохраняем только ваш язык, анонимный ID и время последней активности — без имени и e-mail.',ppl:'Политика конфиденциальности',six:'Введите 6- или 8-значный код.',net:'Нет подключения к интернету. Проверьте соединение и снова нажмите Join.',cap:'Дневной лимит перевода исчерпан, поэтому показывается только корейский текст.',fail:'Это предложение не удалось перевести.',conn:'Соединение потеряно — переподключение…',save:'Сохранить субтитры',copied:'Субтитры скопированы. Вставьте их в приложение для заметок, чтобы сохранить.',cu:'Перевести предыдущее',cuing:'Переводим…',cufail:'Не удалось перевести. Попробуйте ещё раз чуть позже.',nap:'Готовим перевод. В первый раз это займёт около минуты',replay:'Субтитры можно снова посмотреть до {d}.',nolive:'Сейчас занятие не идёт',auto:'Когда преподаватель начнёт занятие, этот экран переключится автоматически.',past:'Прошедшие занятия',round:'Занятие {n}'},
  ne:{wait:'कक्षा सुरु हुने प्रतीक्षामा',pause:'रोकिएको',end:'कक्षा सकियो',latest:'पछिल्लो',nf:'कक्षा भेटिएन। कोड जाँच गर्नुहोस्।',notr:'(अनुवाद छैन)',pp:'हामी तपाईंको भाषा, बेनामी ID र तपाईं अन्तिम पटक सक्रिय भएको समय मात्र राख्छौं — नाम वा इमेल लिँदैनौं।',ppl:'गोपनीयता नीति',six:'कृपया 6 वा 8 अङ्कको कोड राख्नुहोस्।',net:'इन्टरनेट जडान छैन। जडान जाँच गरेर फेरि Join थिच्नुहोस्।',cap:'आजको अनुवाद सीमा पुगेकाले कोरियाली भाषा मात्र देखाइएको छ।',fail:'यो वाक्य अनुवाद गर्न सकिएन।',conn:'जडान टुट्यो — फेरि जोडिँदै…',save:'क्याप्सन सेभ गर्नुहोस्',copied:'क्याप्सन कपी भयो। राख्न नोट्स एपमा टाँस्नुहोस्।',cu:'अघिल्लो भाग अनुवाद गर्नुहोस्',cuing:'अनुवाद हुँदैछ…',cufail:'अनुवाद गर्न सकिएन। केही बेरपछि फेरि प्रयास गर्नुहोस्।',nap:'अनुवाद तयार हुँदैछ। पहिलो पटक करिब १ मिनेट लाग्छ',replay:'तपाईं {d} सम्म क्याप्सन फेरि हेर्न सक्नुहुन्छ।',nolive:'अहिले कुनै कक्षा चलिरहेको छैन',auto:'प्राध्यापकले कक्षा सुरु गरेपछि यो स्क्रिन आफैँ बदलिन्छ।',past:'अघिल्ला कक्षाहरू फेरि हेर्नुहोस्',round:'सत्र {n}'},
  uz:{wait:'Dars boshlanishi kutilmoqda',pause:'Pauza',end:'Dars tugadi',latest:'Eng soʻnggi',nf:'Dars topilmadi. Kodni tekshiring.',notr:'(tarjima qilinmagan)',pp:'Faqat tilingiz, anonim ID va oxirgi faol boʻlgan vaqtingiz saqlanadi — ism yoki e-mail olinmaydi.',ppl:'Maxfiylik siyosati',six:'6 yoki 8 xonali kodni kiriting.',net:'Internet aloqasi yoʻq. Aloqani tekshirib, Join tugmasini qayta bosing.',cap:'Bugungi tarjima limiti tugadi, shuning uchun faqat koreyscha matn koʻrsatilmoqda.',fail:'Bu gapni tarjima qilib boʻlmadi.',conn:'Aloqa uzildi — qayta ulanmoqda…',save:'Subtitrlarni saqlash',copied:'Subtitrlar nusxalandi. Saqlab qoʻyish uchun ularni eslatmalar ilovasiga joylashtiring.',cu:'Oldingi qismni tarjima qilish',cuing:'Tarjima qilinmoqda…',cufail:'Tarjima qilib boʻlmadi. Birozdan soʻng qayta urinib koʻring.',nap:'Tarjima tayyorlanmoqda. Birinchi marta taxminan bir daqiqa vaqt ketadi',replay:'Subtitrlarni {d} gacha qayta koʻrishingiz mumkin.',nolive:'Hozir davom etayotgan dars yoʻq',auto:'Oʻqituvchi darsni boshlaganda bu ekran avtomatik ravishda almashadi.',past:'Oʻtgan darslarni qayta koʻrish',round:'{n}-dars'}
};
const PHONE = (navigator.language || '').slice(0, 2).toLowerCase();
const tt = k => (T[lang || PHONE] || T.en)[k] || T.en[k];

// 메신저(index.html)와 로그인 상태가 섞이지 않도록 이름 붙은 별도 앱으로 초기화 — 학생 익명 로그인이 메신저에 영향을 주지 않는다
const app = firebase.initializeApp(CLASS_FIREBASE, 'mandu-class');   // 설정 값은 common.js
const auth = app.auth();
const db = app.firestore();

// $(id)·show(id, 보이기)는 common.js
const store = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
};
function view(v) { ['vCode','vLang','vSubs','vWait'].forEach(x => show(x, x === v)); }

const QS = new URLSearchParams(location.search);
let code = (QS.get('room') || '').replace(/\D/g, '');
// 학기 과목 코드(8자리, 감사 B-20) — 과목 QR(?course=)로 들어오면 그 과목의 이번 회차(= 6자리 수업)로 저절로 옮겨 간다. 아래 '학기 과목'
let course = (QS.get('course') || '').replace(/\D/g, '');
if (!/^\d{8}$/.test(course)) course = '';
let lang = store.get('mandu_class_lang');
if (!findLang(lang)) lang = null;
// @ts-expect-error 타입 검사만의 오해 — 브라우저의 옛 이름 window.status 와 겹친다고 보지만, 일반 <script> 의 let 은 그 이름을 가려서 문제없다
let uid = null, classRef = null, status = '', started = false;
let classTitle = '', allowSave = true;   // 수업 이름(저장 파일 이름에 씀) · 교수님의 '학생 자막 저장 허용' (감사 B-7, 없으면 허용)
let allowReview = true, endedAtMs = 0;  // 교수님의 '끝난 뒤 학생 다시 보기' 허용(없으면 허용) · [종료]한 서버 시각 (감사 B-17)
let classRound = 0;   // 보고 있는 수업이 학기 과목의 몇 번째 회차인지(아니면 0, 감사 B-20)

// ── 시작 ────────────────────────────────────────────
// 안 되는 이유를 나눠 알린다(감사 UX-03): 예전에는 인터넷이 끊겨도 '수업을 찾을 수 없음'이라 학생이 코드를 의심했다
const isNet = e => !navigator.onLine || ['unavailable', 'deadline-exceeded', 'auth/network-request-failed'].includes((e || {}).code);
function codeErr(text) { view('vCode'); $('codeIn').value = course || code; $('codeErr').textContent = text; }
let signingIn = false;   // 로그인 중에 [Join]을 또 눌러도 익명 계정을 2개 만들지 않게
function signIn() {
  if (signingIn) return;
  signingIn = true;
  auth.signInAnonymously().catch(e => {
    codeErr(isNet(e) ? tt('net') : 'Login failed: ' + (e.code || e.message));
    if (!isNet(e)) classReport('익명 로그인', e);   // 인터넷 끊김은 앱 오류가 아니라 알리지 않는다
  }).finally(() => { signingIn = false; });
}
auth.onAuthStateChanged(u => {
  if (!u) { signIn(); return; }
  uid = u.uid;
  if (started) return;
  started = true;
  if (course) enterCourse(); else if (/^\d{6}$/.test(code)) enter(); else view('vCode');
});
// 6자리 = 수업 코드, 8자리 = 학기 과목 코드(감사 B-20 — 매주 같은 QR의 숫자)
$('btnJoin').onclick = () => {
  const c = $('codeIn').value.replace(/\D/g, '');
  if (!/^\d{6}$|^\d{8}$/.test(c)) { $('codeErr').textContent = tt('six'); $('codeIn').focus(); return; }
  stopCourse(); closeRound();   // 앞에서 열던 과목·수업은 끊는다(없는 코드였다가 다시 넣는 경우)
  if (c.length === 8) { course = c; code = ''; } else { course = ''; code = c; }
  history.replaceState(null, '', course ? '?course=' + c : '?room=' + c);
  $('codeErr').textContent = '';
  if (!uid) { signIn(); return; }   // 처음에 인터넷이 끊겨 로그인을 못 했으면 로그인부터 — 되면 바로 입장한다
  if (course) enterCourse(); else enter();
};
$('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoin').click(); });

async function enter() {
  classRef = db.collection('classes').doc(code);
  let snap;
  try { snap = await classRef.get(); }
  catch (e) {
    if (!isNet(e)) classReport('수업 불러오기', e);
    codeErr(isNet(e) ? tt('net') : tt('nf'));
    return;
  }
  // 서버에 묻지 못하고 휴대폰에 남은 기록만 봤다면 '없는 수업'이라고 단정하지 않는다
  if (!snap.exists) { codeErr(snap.metadata && snap.metadata.fromCache ? tt('net') : tt('nf')); return; }
  readClass(snap.data());
  if (lang) openSubs(); else pickLang();
}

// ── 언어 선택 ──────────────────────────────────────────
function pickLang() {
  const box = $('langs');
  box.innerHTML = '';
  [KO, ...LANGS].forEach(([c, f, n]) => {
    const b = document.createElement('button');
    b.innerHTML = `<span class="fl">${f}</span><span></span>`;
    b.lastChild.textContent = n;
    if (c === KO[0]) { b.lang = 'ko'; b.classList.add('wide'); }
    if (c === lang) b.classList.add('sel');
    b.onclick = () => {
      const old = lang;
      lang = c; store.set('mandu_class_lang', c);
      if (old && old !== c) leave(old);
      if (classRef) openSubs(); else if (course) followCourse();   // 학기 과목: 이번 회차로 가거나 '진행 중인 수업이 없어요'(B-20)
    };
    box.appendChild(b);
  });
  ppNote();
  view('vLang');
}
// 개인정보 안내(감사 PV-01) — 언어를 아직 안 골랐으면 휴대폰 언어로, 없는 언어는 영어
function ppNote() {
  const t = T[lang || PHONE] || T.en;
  const box = $('ppNote');
  box.textContent = (t.pp || T.en.pp) + ' ';
  const a = document.createElement('a');
  a.href = '../privacy.html#' + ((lang || PHONE) === 'ko' ? 'class' : 'class-en'); a.target = '_blank'; a.rel = 'noopener';
  a.textContent = t.ppl || T.en.ppl;
  box.appendChild(a);
}
$('btnLang').onclick = pickLang;

// ── 접속 표시 (언어 등록) — 학생 수가 아니라 언어 수만큼만 번역하기 위함 ──
// 한국어(자막만)은 번역이 필요 없으므로 등록하지 않는다(감사 B-10)
function beat() {
  if (!lang || lang === KO[0] || !classRef || status === 'ended') return;
  classRef.collection('languages').doc(lang).set({u: {[uid]: FV.serverTimestamp()}}, {merge: true})
    .catch(e => { if (status === 'live') classReport('접속 표시', e); });
}
function leave(l) {
  if (!classRef || !l || l === KO[0]) return;
  classRef.collection('languages').doc(l).update({['u.' + uid]: FV.delete()}).catch(() => {});
}
setInterval(beat, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') beat(); });
window.addEventListener('pagehide', e => { if (!e.persisted) leave(lang); });

// ── 자막 화면 ──────────────────────────────────────────
let subsOn = false, segs = new Map();
function openSubs() {
  view('vSubs');
  document.documentElement.lang = lang;
  const L = findLang(lang);
  $('btnLang').textContent = L[1] + ' ' + L[0].toUpperCase();
  show('btnKo', lang !== KO[0]);   // 한국어(자막만)은 원문이 곧 자막이라 '한국어 원문 켜기/끄기' 버튼이 필요 없다
  $('toLatest').textContent = '↓ ' + tt('latest');
  $('btnSave').title = tt('save'); $('btnSave').setAttribute('aria-label', tt('save'));
  $('btnSaveEnd').textContent = '⬇ ' + tt('save');
  $('netBanner').textContent = '📶 ' + tt('conn');
  $('napBanner').textContent = '⏳ ' + tt('nap');
  beat();
  // 이미 받은 자막은 새 언어로 다시 그린다
  segs.forEach((d, id) => paintSeg(id, d));
  renderStatus();
  if (subsOn) { listenLive(); return; }   // 언어를 바꿨으면 '말하는 중'을 받을지 다시 정한다(한국어(자막만)은 늘 받는다)
  subsOn = true;
  const ref = classRef;
  unsubClass = ref.onSnapshot({includeMetadataChanges: true}, s => {
    if (ref !== classRef) return;   // 학기 과목에서 다른 회차로 옮겨 갔다(B-20)
    netCache = !!(s.metadata && s.metadata.fromCache); netCheck();
    const prev = status, prevReplay = replayOpen();
    readClass(s.data());   // 교수님이 '자막 저장 허용'을 끄면 여기서 바로 버튼이 숨는다(renderStatus → renderSave)
    renderStatus();
    // 자막은 진행 중인 수업과 끝난 뒤 3일(다시 보기)만 읽을 수 있다(firestore.rules classOpen·classReplay). 거절됐으면
    // 교수님이 시작·재개하거나 끝난 수업의 '다시 보기'를 다시 켤 때 다시 받는다.
    if (subsFailed && ((status !== prev && status !== 'ended') || (!prevReplay && replayOpen()))) { subsFailed = false; listenSubs(); beat(); }
  });
  listenSubs();
}
// 연결이 끊기면 위쪽 띠 (감사 UX-03) — 휴대폰이 끊김을 알려 주면(비행기 모드 등) 바로,
// 와이파이는 잡혔는데 인터넷이 안 되는 경우는 실시간 연결이 서버와 맞춰지지 않은 상태가 3초 넘게 이어지면 띄운다
// (처음 열 때 휴대폰에 남은 기록부터 잠깐 보여 주는 것은 띄우지 않는다). 다시 연결되면 저절로 사라진다.
let netCache = false, netTimer = 0;
function netCheck() {
  if (navigator.onLine && !netCache) { clearTimeout(netTimer); netTimer = 0; show('netBanner', false); return; }
  if (!navigator.onLine) { show('netBanner', true); return; }
  if (!netTimer) netTimer = setTimeout(() => { netTimer = 0; if (netCache || !navigator.onLine) show('netBanner', true); }, 3000);
}
window.addEventListener('offline', netCheck);
window.addEventListener('online', netCheck);
let subsFailed = false, unsubLive = null, unsubSegs = null, unsubClass = null;
// '말하는 중'(live/now)은 교수님이 지금 하는 한국어 말이라, 한국어 원문을 끈 학생은 받지 않는다 (감사 PF-02).
// 수업 중에는 1초마다 바뀌어 학생 한 명마다 1초에 한 번씩 읽기(Firestore 비용)가 생긴다. 원문을 다시 켜면 다시 받는다.
// again: 연결이 거절됐다가 다시 받을 때처럼 새로 연결한다
function listenLive(again) {
  const want = !!classRef && status !== 'ended' && (lang === KO[0] || koOn);   // 끝난 수업은 말하는 중이 없다(규칙도 막는다, B-17 다시 보기 중에도)
  if (unsubLive && (!want || again)) { unsubLive(); unsubLive = null; }
  if (!want) { liveText = ''; lastLiveShown = ''; setLiveHidden(); return; }
  if (unsubLive) return;
  const ref = classRef;
  unsubLive = ref.collection('live').doc('now').onSnapshot(s => { if (ref === classRef) setLive((s.data() || {}).text || ''); },
    e => { if (ref !== classRef) return; subsFailed = true; if (status === 'live') classReport('자막 받기', e); });
}
function listenSubs() {
  if (unsubSegs) unsubSegs();
  listenLive(true);
  const ref = classRef;
  unsubSegs = ref.collection('segments').orderBy('t').onSnapshot(snap => {
    if (ref !== classRef) return;
    const stick = atBottom();
    snap.docChanges().forEach(ch => {
      const id = ch.doc.id;
      if (ch.type === 'removed') { const el = document.getElementById('s' + id); el && el.remove(); segs.delete(id); return; }
      segs.set(id, ch.doc.data());
      paintSeg(id, ch.doc.data(), ch.newIndex);
      if (ch.type === 'added') lastLiveShown = '';   // 확정 자막이 오면 '말하는 중' 줄을 지운다
    });
    setLive(liveText);
    $('empty').classList.toggle('hidden', segs.size > 0);
    renderSave();
    renderCatchup();   // 번역 안 된 문장 수가 바뀌었을 수 있다 (보충 번역 결과도 여기로 온다)
    afterContent(stick);
  }, e => { if (ref !== classRef) return; subsFailed = true; console.warn(e); if (status === 'live') classReport('자막 받기', e); });
}

// 번역이 곧 더해질 문장 — 서버가 잠들어 있거나 번역이 늦어 교수님 화면이 한국어만 먼저 보냈다(err: 2, teacher-send.js '늦은 번역').
// 실패가 아니라 '번역하는 중'으로 보이고, 서버가 번역을 더하면 저절로 바뀐다. 3분이 지나도 안 오면 실패로 본다. engine: 서버가 번역을 마쳤다는 표시
const LATE_MS = 3 * 60e3;
const coming = d => d.err === 2 && !d.engine && lang !== KO[0] && Math.abs(Date.now() - d.t) < LATE_MS;
setInterval(() => {
  const stick = atBottom();
  let n = 0;
  document.querySelectorAll('#list .note.soon').forEach(el => {
    const id = el.closest('.seg').id.slice(1), d = segs.get(id);
    if (d && !coming(d)) { paintSeg(id, d); n++; }
  });
  if (n) { renderCatchup(); if (stick) afterContent(true); }
}, 30000);

function paintSeg(id, d, idx) {
  let el = document.getElementById('s' + id);
  const list = $('list');
  if (!el) {
    el = document.createElement('div');
    el.className = 'seg'; el.id = 's' + id;
    el.innerHTML = '<div class="tr" dir="auto"></div><div class="ko" lang="ko"></div>';
    const ref = (typeof idx === 'number') ? list.children[idx] : null;
    list.insertBefore(el, ref || null);
  }
  const tr = (d.tr || {})[lang];
  const main = el.firstChild, ko = el.lastChild;
  if (lang === KO[0]) {   // 한국어(자막만): 원문을 번역 자리에 크게, 번역 안내·아래 원문 줄 없이 (감사 B-10)
    main.textContent = d.ko || '';
    main.classList.remove('koonly');
    ko.textContent = '';
    return;
  }
  main.textContent = tr || d.ko || '';
  main.classList.toggle('koonly', !tr);
  if (!tr) {
    // 서버가 남긴 이유(why): cap = 오늘 번역 한도, fail = 번역 실패. 교수님 화면이 서버 대신 한국어만 보냈고(err) 번역이 끝내 안 온 문장도 실패로 본다.
    // 이유가 없으면(이 언어로 들어오기 전에 말한 문장 등) 예전처럼 '(번역 안 됨)'
    const why = (d.why || {})[lang] || (coming(d) ? 'soon' : d.err && !d.engine ? 'fail' : '');
    const n = document.createElement('span');
    n.className = 'note' + (why === 'soon' ? ' soon' : why ? ' warn' : '');
    n.textContent = why === 'soon' ? '⏳ ' + tt('cuing') : why === 'cap' ? '⚠ ' + tt('cap') : why === 'fail' ? '⚠ ' + tt('fail') : tt('notr');
    main.appendChild(n);
  }
  ko.textContent = tr ? (d.ko || '') : '';
}

let liveText = '', lastLiveShown = '';
function setLive(t) {
  liveText = t;
  if (t) lastLiveShown = t;
  const stick = atBottom();
  // 교수님이 문장을 끝내면 live가 비지만, 번역된 자막이 도착할 때까지 마지막 말을 흐리게 남겨 둔다
  const showT = status === 'live' ? (t || lastLiveShown) : '';
  $('live').textContent = showT ? '🎤 ' + showT : '';
  afterContent(stick);
}

// 수업 문서에서 상태·이름·'학생 자막 저장 허용'을 읽는다. allowSave 가 없으면(예전 수업 포함) 허용
function readClass(d) {
  d = d || {};
  status = d.status || '';
  if (typeof d.title === 'string') classTitle = d.title;
  allowSave = d.allowSave !== false;
  allowReview = d.allowReview !== false;
  endedAtMs = d.endedAt && typeof d.endedAt.toMillis === 'function' ? d.endedAt.toMillis() : 0;
  classRound = /^\d{8}$/.test(d.course || '') && Number(d.round) > 0 ? Number(d.round) : 0;
}
// 끝난 수업 다시 보기 (감사 UX-01, B-17): 끝난 뒤 REVIEW_DAYS(3일, common.js) 동안은 새로 열거나 새로 고쳐도 자막을 다시 불러온다
// (보안 규칙 classReplay 와 같은 조건). 교수님이 '끝난 뒤 학생 다시 보기'를 껐거나 끝난 시각이 없는 수업(예전 수업)은 안 된다.
// 다시 볼 수 있는 마지막 시각(ms) — 해당 없으면 0
function replayUntil() {
  return status === 'ended' && allowReview && endedAtMs ? endedAtMs + REVIEW_DAYS * 864e5 : 0;
}
const replayOpen = () => replayUntil() > Date.now();
// 그 언어로 '1월 7일 오후 3:00' 같은 날짜·시각 (기기 시간대 그대로). 휴대폰이 그 언어를 모르면 숫자로
function whenText(ms) {
  const d = new Date(ms);
  try { return d.toLocaleString(lang || PHONE || 'en', {month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit'}); }
  catch (e) { return ymd(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
}
function renderStatus() {
  const st = $('status');
  st.className = 'st' + (status === 'live' ? ' live' : '');
  const main = document.createElement('span');
  main.textContent = status === 'live' ? '🔴 LIVE' : status === 'paused' ? '⏸ ' + tt('pause') : status === 'ended' ? '■ ' + tt('end') : '… ' + tt('wait');
  st.textContent = '';
  st.appendChild(main);
  // 학기 과목: 몇 회차인지(B-20) — 둘째 줄에 따로(좁은 휴대폰에서 'LIVE · Ses…'처럼 잘리지 않게). ' · '는 화면에선 숨기고 글자로는 남긴다
  if (course && classRound) {
    const rd = document.createElement('span'); rd.className = 'rd';
    const sep = document.createElement('span'); sep.className = 'sep'; sep.textContent = ' · ';
    rd.append(sep, tt('round').replace('{n}', String(classRound)));
    st.appendChild(rd);
  }
  // 자막이 아직 없을 때의 안내 (감사 UX-06): 일시정지 중에 '수업 시작을 기다리고 있어요'가 보이지 않게.
  // 끝난 수업은 아래 '수업이 끝났어요' 띠가 알려 준다
  $('empty').textContent = status === 'paused' ? '⏸ ' + tt('pause') : status === 'ended' ? '' : tt('wait');
  show('endBanner', status === 'ended');
  $('endText').textContent = tt('end');
  const rv = replayOpen() ? tt('replay').replace('{d}', whenText(replayUntil())) : '';
  $('replayText').textContent = rv;
  show('replayText', !!rv);
  $('btnRounds').textContent = '📚 ' + tt('past');
  show('btnRounds', !!course && status === 'ended');   // 학기 과목: 끝난 회차에서 회차 목록으로(B-20)
  if (status !== 'live') setLiveHidden();
  if (status === 'ended') leave(lang);
  renderSave();
  renderCatchup();
}
function setLiveHidden() { $('live').textContent = ''; }

// ── 자동 스크롤 (위로 올려 읽는 중이면 멈춤 + '최신으로' 버튼) ──
const subs = $('subs');
function atBottom() { return subs.scrollHeight - subs.scrollTop - subs.clientHeight < 80; }
function afterContent(stick) {
  if (stick) { subs.scrollTop = subs.scrollHeight; show('toLatest', false); }
  else if (segs.size) show('toLatest', true);
}
subs.addEventListener('scroll', () => { if (atBottom()) show('toLatest', false); }, {passive: true});
$('toLatest').onclick = () => { subs.scrollTo({top: subs.scrollHeight, behavior: 'smooth'}); show('toLatest', false); };

// ── 한국어 원문 켜기/끄기 · 글자 크기 ─────────────────────────
let koOn = store.get('mandu_class_ko') !== '0';
function applyKo() { document.body.classList.toggle('noko', !koOn); $('btnKo').classList.toggle('on', koOn); }
$('btnKo').onclick = () => { koOn = !koOn; store.set('mandu_class_ko', koOn ? '1' : '0'); applyKo(); if (subsOn) listenLive(); };
applyKo();
const SIZES = [20, 26, 34];
let size = parseInt(store.get('mandu_class_size') || '1', 10);
if (!(size >= 0 && size <= 2)) size = 1;
function applySize() { document.documentElement.style.setProperty('--fs', SIZES[size] + 'px'); }
$('btnSize').onclick = () => { const stick = atBottom(); size = (size + 1) % 3; store.set('mandu_class_size', String(size)); applySize(); afterContent(stick); };
applySize();

// ── 자막 저장 (감사 UX-01, B-7) ─────────────────────────────
// 왜: 수업이 끝나면 자막을 다시 볼 방법이 없었다(끝난 수업의 자막은 교수님만 읽을 수 있다). 그래서 이 화면이 받은 자막을
//     학생 기기에 글 파일(수업이름_날짜.txt)로 내려받게 한다 — 서버를 거치지 않고, 화면에 있는 문장만 화면 순서 그대로.
// 교수님이 '학생 자막 저장 허용'을 끄면(수업 문서 allowSave:false) 버튼이 바로 숨는다. 교수님 뜻을 따르는 표시일 뿐
//     보안 장치는 아니다(화면 글자는 언제든 베낄 수 있다).
// 카카오톡 등 앱 안의 브라우저는 파일 내려받기가 자주 안 되므로: 공유 창(메모·드라이브에 저장) → 안 되면 복사 + 안내.
const INAPP = /KAKAOTALK|NAVER|Instagram|FB_IAB|FBAN|FBAV|Line\/|; wv\)|DaumApps/i.test(navigator.userAgent || '')
  || (/iPhone|iPad|iPod/.test(navigator.userAgent || '') && !/Safari\//.test(navigator.userAgent || ''));
// 날짜 글자 pad2·ymd·hms 는 common.js
function renderSave() {
  const has = segs.size > 0;
  show('btnSave', allowSave && (has || status !== 'ended'));   // 자막 없이 끝난 수업에서는 누를 일이 없으니 숨긴다
  $('btnSave').disabled = !has;
  show('btnSaveEnd', allowSave && has && status === 'ended');
}
// 화면에 보이는 순서 그대로
function shownSegs() { return [...$('list').children].map(el => segs.get(el.id.slice(1))).filter(Boolean); }
function firstDay(list) { return ymd(list.length && typeof list[0].t === 'number' ? new Date(list[0].t) : new Date()); }
function captionText(nl) {
  const list = shownSegs();
  const L = findLang(lang) || KO;
  const out = ['MANDU Class' + (classTitle ? ' · ' + classTitle : ''), firstDay(list) + ' · ' + L[2], ''];
  list.forEach(d => {
    out.push(typeof d.t === 'number' ? '[' + hms(new Date(d.t)) + ']' : '[--:--:--]');
    if (lang !== KO[0]) out.push((d.tr || {})[lang] || tt('notr'));   // 번역 → 한국어 원문 (한국어(자막만)이면 원문만)
    out.push(d.ko || '');
    out.push('');
  });
  return out.join(nl);
}
// 파일 이름: 수업이름_날짜.txt — 파일 이름에 못 쓰는 글자·보이지 않는 방향 글자는 빼고 40자까지
function saveName(list) {
  const t = classTitle.replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim();   // 맨 앞 점(숨김 파일·상위 폴더 표시)도 뺀다
  return (Array.from(t).slice(0, 40).join('').trim() || 'MANDU Class') + '_' + firstDay(list) + '.txt';
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
async function saveSubs() {
  if (!allowSave || !segs.size) return;
  const name = saveName(shownSegs());
  const body = '\ufeff' + captionText('\r\n');   // 맨 앞 표시(BOM): 윈도 메모장에서도 한글·외국어가 깨지지 않게
  if (INAPP) {
    try {
      const file = new File([body], name, {type: 'text/plain'});
      if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }   // 학생이 공유 창을 닫은 것은 실패가 아니다
    if (await copyText(captionText('\n'))) { alert(tt('copied')); return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], {type: 'text/plain;charset=utf-8'}));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$('btnSave').onclick = saveSubs;
$('btnSaveEnd').onclick = saveSubs;

// ── 늦게 온 학생 보충 번역 (감사 UX-02, B-15) ─────────────────────
// 왜: 실시간 번역은 비용 때문에 '지금 접속한 언어'로만 한다. 그래서 늦게 들어왔거나 화면을 꺼 두었던 동안의 문장은
//     '(번역 안 됨)'으로 남는다. 그런 문장이 3개 이상이면 위쪽 띠에 [⬆ 앞부분 번역하기 (N)] — 누르면 서버(/api/class/catchup)가
//     그 언어 번역이 없는 최근 20문장을 번역해 자막 문서에 더하고, 바뀐 문장은 listenSubs 가 받아 다시 그린다.
//     서버는 학생 1명당 1분에 1번만 받는다 → 누른 뒤 1분은 버튼이 쉬며 남은 초를 보여 준다(더 남았으면 그때 다시 누른다).
//     번역 글자는 교수님 하루 한도에서 함께 빠진다 — 한도에 닿으면 버튼 대신 '오늘 번역 한도' 안내(cap).
//     진행 중인 수업(LIVE·일시정지)에서만 — 끝난 수업은 서버도 받지 않는다.
//     서버가 잠들어 있으면 깨어날 때까지 기다렸다가 저절로 보낸다(common.js serverReady).
const CU_MIN = 3, CU_WAIT_MS = 60000, CU_TIMEOUT_MS = 90000;
let cuBusy = false, cuNext = 0, cuCapped = false, cuNote = '', cuNap = false, cuTick = 0;
// 번역 안 된 문장 수 — 한국어 원문이 있고 내 언어 번역이 없는 문장(한국어(자막만)은 번역할 것이 없다). 번역이 곧 더해질 문장은 빼고
function cuCount() {
  if (!lang || lang === KO[0]) return 0;
  let n = 0;
  segs.forEach(d => { if (typeof d.ko === 'string' && d.ko.trim() && !(d.tr || {})[lang] && !coming(d)) n++; });
  return n;
}
function renderCatchup() {
  // 번역이 늦는 까닭을 위쪽 띠로 — 기다리는 문장이 둘 이상일 때만(한 문장만 조금 늦는 것은 곧 온다)
  show('napBanner', Array.from(segs.values()).filter(coming).length > 1);
  const n = cuCount(), wait = Math.ceil((cuNext - Date.now()) / 1000);
  const on = cuBusy || ((status === 'live' || status === 'paused') && n >= CU_MIN);
  if (!on) cuNote = '';
  show('cuBar', on);
  show('btnCu', !cuCapped);
  const b = $('btnCu');
  b.disabled = cuBusy || wait > 0;
  b.textContent = cuBusy ? '⏳ ' + tt('cuing') : '⬆ ' + tt('cu') + ' (' + n + ')' + (wait > 0 ? ' · ⏱ ' + wait : '');
  $('cuMsg').textContent = cuCapped ? '⚠ ' + tt('cap') : cuNap ? '⏳ ' + tt('nap') : cuNote ? '⚠ ' + tt(cuNote) : '';
  if (wait > 0 && !cuTick) {   // 남은 초를 1초마다 줄이고, 다 되면 버튼을 다시 켠다
    cuTick = setInterval(() => { if (cuNext <= Date.now()) { clearInterval(cuTick); cuTick = 0; } renderCatchup(); }, 1000);
  }
}
async function catchup() {
  if (cuBusy || cuCapped || Date.now() < cuNext || !auth.currentUser || !classRef) return;
  cuBusy = true; cuNote = ''; renderCatchup();
  const slow = setTimeout(() => { if (mayNap()) { cuNap = true; renderCatchup(); } }, 6000);   // 깨어 있는 서버는 1초 안에 답한다
  const up = await serverReady();
  clearTimeout(slow); cuNap = false;
  if (up !== 'ok' || !classRef) {   // 끝내 못 깨웠거나, 기다리는 사이 회차 목록으로 나갔다
    cuBusy = false; if (up !== 'ok') cuNote = 'cufail';
    renderCatchup();
    return;
  }
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), CU_TIMEOUT_MS);
  try {
    const res = await fetch(SERVER + '/api/class/catchup', {
      method: 'POST', signal: ctl.signal,
      headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken()},
      body: JSON.stringify({room: code, lang})
    });
    serverAnswered();
    const j = await res.json().catch(() => ({}));
    const why = (j && j.detail && j.detail.code) || '';
    if (res.ok) {
      cuNext = Date.now() + CU_WAIT_MS;
      if (j.capped) cuCapped = true;
      else if (j.missing) cuNote = 'cufail';   // 일부 문장은 번역하지 못했다 — 1분 뒤 다시 누르면 그 문장을 다시 시도한다
    } else if (res.status === 429 && why === 'TOO_SOON') {
      cuNext = Date.now() + Math.min(60, Number(j.detail.retryAfter) || 60) * 1000;   // 새로고침해서 1분 안에 다시 누른 경우
    } else if (res.status === 409) {
      cuNext = Date.now() + CU_WAIT_MS;   // 수업이 끝났다 — 위쪽 상태가 곧 바뀌고 이 띠도 사라진다
    } else {
      cuNext = Date.now() + CU_WAIT_MS;   // 서버가 이미 1분 1번으로 셌다
      cuNote = 'cufail';
      if (why === 'NOT_JOINED') beat();   // 접속 표시가 빠졌다 — 다시 보내 두면 1분 뒤에는 된다
      else classReport('보충 번역', new Error('HTTP ' + res.status + (why ? ' ' + why : '')));
    }
  } catch (e) {
    // 인터넷 끊김·시간 초과 — 서버에 닿지 않았을 수 있으니 바로 다시 누를 수 있게 둔다(닿았다면 서버가 남은 초를 알려 준다)
    okAt = 0;   // 다시 누르면 깨어 있는지부터 본다
    cuNote = 'cufail';
    if (!(e instanceof TypeError) && !(e && e.name === 'AbortError')) classReport('보충 번역', e);
  } finally { clearTimeout(timer); }
  cuBusy = false;
  renderCatchup();
}
$('btnCu').onclick = catchup;

// ── 학기 과목 — 매주 같은 QR (감사 UX-05 ③, B-20) ─────────────────────
// 왜: 수업 코드는 수업마다 새로 생겨서 교수님이 QR을 강의계획서·LMS·단톡방에 미리 올려 둘 수 없었고, 강의실에서 새 코드를 다시
//     나눠 주는 동안 먼저 들어온 학생은 빈 수업에 남았다. 과목 QR(?course=8자리)은 학기 내내 같다 — 이 화면은 과목 문서
//     (courses/{8자리}, 서버만 만들고 고친다)를 지켜보다가 교수님이 이번 회차를 시작하면(current = 그 회차의 6자리 수업 코드)
//     그 회차로 저절로 옮겨 간다. 회차는 지금의 수업과 똑같은 수업 문서라 자막·접속 표시·보충 번역·저장·다시 보기가 모두 그대로다.
//  - 진행 중인 회차가 없으면(#vWait) '지금 진행 중인 수업이 없어요' + 끝난 뒤 3일(B-17) 안이고 다시 보기를 켜 둔 지난 회차 목록
//    (누르면 그 회차 자막을 다시 본다 — 읽기 권한은 회차 규칙 classReplay 그대로).
//  - 진행 중 = common.js classOpenNow(보안 규칙 classOpen 과 같은 12시간 기준). 과목 문서에는 학생 기록을 남기지 않는다.
let courseRef = null, courseData = null, unsubCourse = null, unsubCur = null, curCode = '', curKnown = false, pastSeq = 0;
const msOf = v => v && typeof v.toMillis === 'function' ? v.toMillis() : 0;
async function enterCourse() {
  courseRef = db.collection('courses').doc(course);
  let snap;
  try { snap = await courseRef.get(); }
  catch (e) {
    if (!isNet(e)) classReport('과목 불러오기', e);
    codeErr(isNet(e) ? tt('net') : tt('nf'));
    return;
  }
  // 서버에 묻지 못하고 휴대폰에 남은 기록만 봤다면 '없는 과목'이라고 단정하지 않는다
  if (!snap.exists) { codeErr(snap.metadata && snap.metadata.fromCache ? tt('net') : tt('nf')); return; }
  courseData = snap.data() || {};
  if (lang) followCourse(); else pickLang();
}
function followCourse() {
  watchCur(courseData.current || '');
  if (!classRef) showWait();
  if (unsubCourse) return;
  const ref = courseRef;
  unsubCourse = ref.onSnapshot(s => {
    if (ref !== courseRef) return;
    if (!s.exists) {   // 교수님이 과목을 지웠다 — 보던 회차는 그대로 두고, 기다리는 중이면 '찾을 수 없어요'
      if (!(s.metadata && s.metadata.fromCache) && !classRef) codeErr(tt('nf'));
      return;
    }
    courseData = s.data() || {};
    watchCur(courseData.current || '');
    if (!classRef) showWait();
  }, e => { if (!isNet(e)) classReport('과목 받기', e); });
}
// 이번 회차(current)의 수업 문서를 지켜본다 — 진행 중이면 그 회차로 옮겨 간다(보던 지난 회차가 있어도)
function watchCur(cur) {
  if (!/^\d{6}$/.test(cur)) { curKnown = true; return; }   // 아직 회차가 없는 과목
  if (cur === curCode) return;
  curCode = cur; curKnown = false;
  if (unsubCur) unsubCur();
  unsubCur = db.collection('classes').doc(cur).onSnapshot(s => {
    if (cur !== curCode) return;
    const d = s.data(), first = !curKnown;
    curKnown = true;
    if (classOpenNow(d)) { if (!classRef || code !== cur) switchTo(cur, d); }
    else if (first && !classRef) showWait();   // 찾는 중(…) → '지금 진행 중인 수업이 없어요'
  }, e => { if (!isNet(e)) classReport('이번 회차 받기', e); });
}
function stopCourse() {
  if (unsubCourse) unsubCourse();
  if (unsubCur) unsubCur();
  unsubCourse = unsubCur = null;
  courseRef = courseData = null; curCode = ''; curKnown = false;
}
// 보던 회차를 닫고(접속 표시 빼기·받기 끊기·화면 비우기) 다른 회차를 연다
function closeRound() {
  if (!classRef) return;
  leave(lang);
  [unsubClass, unsubSegs, unsubLive].forEach(u => { if (u) u(); });
  unsubClass = unsubSegs = unsubLive = null;
  classRef = null; subsOn = false; subsFailed = false;
  segs.clear(); $('list').innerHTML = '';
  liveText = ''; lastLiveShown = ''; setLiveHidden();
  cuNote = ''; cuCapped = false;
  readClass(null); classTitle = '';
  show('toLatest', false);
}
function switchTo(c, d) {
  closeRound();
  code = c;
  classRef = db.collection('classes').doc(c);
  readClass(d);
  openSubs();
}
// 진행 중인 회차가 없을 때 — 과목 이름, 안내, 다시 볼 수 있는 지난 회차
function showWait() {
  view('vWait');
  document.documentElement.lang = lang || PHONE || 'en';
  const L = findLang(lang);
  $('btnLangW').textContent = L ? L[1] + ' ' + L[0].toUpperCase() : '🌐';
  $('wTitle').textContent = (courseData || {}).title || '';   // 교수님이 쓴 글 → textContent
  $('wNo').textContent = curKnown ? '⏳ ' + tt('nolive') : '…';
  $('wAuto').textContent = curKnown ? tt('auto') : '';
  $('wPastH').textContent = tt('past');
  renderPast();
}
$('btnLangW').onclick = pickLang;
$('btnRounds').onclick = () => { closeRound(); if (courseData) showWait(); else enterCourse(); };
// 지난 회차 목록 — 최근 회차(과목 문서 recent, 10개까지) 가운데 지금 다시 볼 수 있는 것만(끝남·다시 보기 허용·끝난 뒤 3일 안).
// 회차를 만든 지 (3 + 2)일이 넘은 것은 읽어 보지 않는다(끝난 뒤 3일이 이미 지났다)
async function renderPast() {
  const my = ++pastSeq, from = Date.now() - (REVIEW_DAYS + 2) * 864e5;
  const recent = ((courseData || {}).recent || []).filter(x => x && /^\d{6}$/.test(x.code || '') && msOf(x.at) > from).reverse();
  const got = await Promise.all(recent.map(x => db.collection('classes').doc(x.code).get().then(s => s.data(), () => null)));
  if (my !== pastSeq) return;
  const box = $('wPast');
  box.innerHTML = '';
  let n = 0;
  recent.forEach((x, i) => {
    const d = got[i], end = d ? msOf(d.endedAt) : 0;
    if (!d || d.status !== 'ended' || d.allowReview === false || !end || end + REVIEW_DAYS * 864e5 <= Date.now()) return;
    const b = document.createElement('button');
    b.textContent = tt('round').replace('{n}', String(Number(x.round) || '')) + ' · ' + whenText(msOf(x.at));
    b.onclick = () => switchTo(x.code, d);
    box.appendChild(b);
    n++;
  });
  show('wPastBox', n > 0);
}
