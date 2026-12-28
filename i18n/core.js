// ⚠ 자동으로 만든 파일 — 직접 고치지 마세요. 원본: i18n.js → 다시 만들기: cd tests/frontend && node i18n-build.mjs
// 한국어·영어 화면 문구와 화면 언어 함수. 다른 언어 문구는 i18n/<언어>.js 를 그 기기에 필요한 것만 받는다(I18N_PACKS: 언어 파일 버전).
const UI_T={
"ko":{
"usage_web_upgrade_note":"웹사이트에서 업그레이드할 수 있어요.",
"plan_title":"플랜 선택",
"plan_status":"현재 {plan} · 이번 달 {used} 사용",
"plan_recommended":"추천",
"plan_upgrade_btn":"업그레이드하기",
"plan_cancel":"취소",
"plan_free":"무료",
"plan_upgrade_to":"{plan}로 업그레이드 — ${price}/월",
"plan_upgrade_cta":"플랜 업그레이드",
"lang_label":"내 언어",
"msg_placeholder":"메시지 입력...",
"profile_title":"내 프로필",
"profile_save":"저장",
"profile_lang_label":"기본 번역 언어",
"qr_title":"내 QR 코드",
"dict_title":"내 사전",
"search_title":"검색",
"plan_per_month":"월",
"plan_soft_tag":"기본 글로벌 채팅",
"plan_light_tag":"활발한 글로벌 소통",
"plan_biz_tag":"무한한 비즈니스",
"tab_chats":"채팅",
"tab_friends":"친구",
"tab_discover":"탐색",
"tab_settings":"설정",
"chats_loading":"불러오는 중...",
"chats_empty_title":"채팅방이 없어요",
"chats_empty_desc":"+ 버튼으로 만들어보세요!",
"chats_unread_count":"{n}개 안읽은 대화",
"chats_room_count":"{n}개 채팅방",
"chat_start_hint":"대화를 시작해보세요",
"chat_default_room_name":"채팅방",
"guest_badge":"게스트",
"welcome_toast":"환영해요 @{id}",
"ui_lang_changed_toast":"화면 언어가 변경됐어요!",
"profile_ui_lang_section":"화면 언어",
"profile_ui_lang_row":"앱 화면 표시 언어",
"onb_title_1":"외국인과의 대화,<br>이제 막힘없이",
"onb_desc_1":"해외 바이어, 외국인 손님과<br>각자 모국어로 말해도<br>서로 바로 이해돼요.",
"onb_title_2":"내가 쓰는 말로,<br>상대는 상대의 말로",
"onb_desc_2":"한국어로 쓰면 상대 화면엔<br>영어·일본어·중국어로.<br>한국어·영어·일본어·중국어·스페인어·<br>프랑스어·독일어·베트남어·태국어·몽골어·<br>힌디어·포르투갈어·아랍어·인도네시아어·이탈리아어·덴마크어·러시아어.<br>전 세계 인구 약 80% 커버!",
"onb_title_3":"링크 하나로<br>바로 연결",
"onb_desc_3":"내 링크나 QR을 보내면 상대는<br>가입 없이 이름만 적고 대화를 시작해요.<br>매장 계산대에 QR을 두는 것도 좋아요.",
"onb_skip":"건너뛰기",
"onb_next":"다음",
"onb_start":"시작하기",
"pwa_install_desc":"<strong>MANDU 앱 설치</strong><br>홈 화면에서 바로 열어요",
"pwa_install_btn":"설치하기",
"ios_install_title":"홈 화면에 MANDU 추가하기",
"android_install_desc":"1. 크롬 오른쪽 위 <strong>⋮ 메뉴</strong>를 눌러주세요<br>2. <strong>“앱 설치”</strong> 또는 <strong>“홈 화면에 추가”</strong>를 선택하세요<br>3. <strong>“설치”</strong>를 눌러주세요",
"ios_install_desc":"1. 하단(또는 상단) <strong>공유 버튼</strong> <span class=ms-i>ios_share</span> 을 눌러주세요<br>2. 메뉴에서 <strong>'홈 화면에 추가'</strong>를 선택하세요<br>3. 오른쪽 위 <strong>'추가'</strong>를 눌러주세요",
"ios_install_ok":"확인했어요",
"friends_search_placeholder":"이름 또는 @만두ID 검색...",
"discover_tab_business":"비즈니스",
"discover_tab_global":"글로벌",
"discover_tab_contacts":"지인찾기",
"settings_section_connect":"내 연결 수단",
"settings_row_mylink":"내 MANDU 링크",
"settings_mylink_default":"로그인 후 생성",
"settings_row_qr":"QR 코드 보기",
"settings_row_qr_sub":"스캔하면 바로 대화 시작",
"settings_section_usage":"번역 사용량",
"settings_section_screen":"화면",
"settings_row_darkmode":"다크 모드",
"settings_section_dict":"내 사전",
"settings_row_dict":"자주 쓰는 표현 등록",
"settings_row_dict_sub_default":"API 없이 빠르게 번역",
"settings_section_invite":"초대",
"settings_row_invite":"친구 초대 링크",
"settings_row_invite_sub":"앱 소개 링크 복사",
"settings_section_account":"계정",
"settings_signout":"로그아웃",
"settings_privacy":"개인정보처리방침",
"settings_delete_account":"회원 탈퇴",
"settings_delete_account_sub":"계정 및 모든 데이터 삭제",
"usage_used_default":"0자",
"usage_limit_default":"/ 5천자",
"usage_msg_default":"이번 달 번역을 아직 사용하지 않았어요.",
"create_title":"새 채팅방",
"create_group_name_placeholder":"채팅방 이름 (여러 명일 때)",
"create_select_user_label":"대화 상대 선택",
"create_done_btn":"채팅방 만들기",
"chat_autotranslate_on":"자동번역 ON",
"upgrade_banner_title":"휴대폰을 바꾸면 이 대화를 볼 수 없어요. Google로 가입하면 계속 볼 수 있어요",
"upgrade_banner_sub":"가입하면 모든 기능을 무료로 사용할 수 있어요!",
"upgrade_banner_btn":"가입하기",
"emoji_search_placeholder":"이모지 검색...",
"usage_month_format":"{y}년 {m}월",
"usage_msg_90":"한도의 {pct}% 소진! 잔여 {remain}",
"usage_msg_60":"절반 이상 사용했어요. 잔여 {remain}",
"usage_msg_used":"이번 달 {used} 번역했어요. 잔여 {remain}.",
"dict_count_label":"등록된 표현 {n}개",
"profile_name_placeholder":"이름 입력",
"biz_section_title":"비즈니스 프로필",
"biz_intro_banner":"MANDU는 비즈니스 특화 메신저입니다. 비즈니스 정보를 입력하면 전 세계 파트너와 연결될 수 있어요.",
"biz_country_label":"국가",
"biz_no_selection":"선택 안 함",
"biz_company_label":"회사명",
"biz_company_placeholder":"회사 또는 브랜드명",
"biz_jobtitle_label":"직함 / 직책",
"biz_jobtitle_placeholder":"대표, 팀장, 프리랜서 등",
"biz_industry_label":"업종",
"biz_bio_label":"한줄 소개",
"biz_bio_placeholder":"나를 한 문장으로 소개해주세요 (최대 100자)",
"biz_discover_label":"Discover 공개",
"biz_discover_sub":"내 비즈니스 프로필을 공개합니다",
"biz_save_btn":"비즈니스 프로필 저장",
"ind_food":"식품",
"ind_finance":"금융 / 보험",
"ind_it":"IT / 소프트웨어",
"ind_legal":"법률",
"ind_realestate":"부동산",
"ind_manufacturing":"제조",
"ind_distribution":"유통 / 물류",
"ind_education":"교육",
"ind_healthcare":"의료 / 헬스",
"ind_marketing":"마케팅 / 광고",
"ind_consulting":"컨설팅",
"ind_construction":"건설",
"ind_beauty":"뷰티 / 패션",
"ind_media":"미디어 / 콘텐츠",
"ind_other":"기타",
"copy_link_btn":"링크 복사",
"friends_copylink_sub":"멤버카드용",
"friends_qr_label":"QR 코드",
"friends_qr_sub":"스캔으로 연결",
"friends_groups_title":"그룹",
"friends_groups_create_link":"+ 만들기",
"friends_groups_create_btn":"만들기",
"friends_section_title":"친구",
"status_online":"온라인",
"status_offline":"오프라인",
"friends_empty_title":"친구가 없어요",
"friends_empty_desc":"링크를 공유해서 초대해보세요!",
"friends_empty_btn":"내 링크 복사",
"friends_no_results":"검색 결과가 없어요",
"settings_privacy_sub":"데이터 수집·이용 안내",
"qr_download_btn":"저장",
"toast_mylink_copied":"내 링크 복사! 멤버카드에 넣어보세요",
"toast_invite_copied":"초대 링크 복사!",
"toast_qr_open_first":"QR 코드를 먼저 열어주세요",
"toast_qr_saved":"QR 코드 저장!",
"toast_login_required":"로그인 후 사용 가능해요",
"plan_beta_banner":"베타 기간 한정, 모든 플랜 무료!",
"plan_upgrade_to_beta":"{plan} 무료로 시작하기",
"addmember_sheet_title":"멤버 추가",
"addmember_none":"추가할 수 있는 친구가 없어요",
"addmember_confirm_btn":"추가하기",
"addmember_system_msg":"{names}님이 초대되었습니다",
"addmember_toast":"{names}님을 추가했어요",
"usage_limit_exceeded_toast":"이번 달 번역 한도를 초과했어요. 업그레이드하면 계속 사용 가능!",
"usage_80_warn_toast":"번역 한도의 80%를 사용했어요!",
"translating_loading":"번역 중...",
"translate_older_btn":"이전 메시지 {n}개 번역해서 보기",
"voice_input_unsupported":"이 브라우저는 음성 입력을 지원하지 않아요",
"voice_input_error":"음성 인식에 실패했어요, 다시 시도해주세요",
"attach_menu_image":"사진",
"attach_menu_file":"파일",
"attach_menu_emoji":"이모티콘",
"settings_section_cardbook":"카드북 연결",
"settings_row_cardbook":"카드북에서 나를 찾아도 좋아요",
"settings_row_cardbook_sub":"내 이메일로 나를 찾아, 카드북에 '만두로 연락하기'를 보여주는 것을 허용합니다",
"cardbook_consent_on":"카드북에서 나를 찾을 수 있어요",
"cardbook_consent_off":"카드북 연결을 껐어요",
"cardbook_consent_fail":"저장하지 못했어요. 다시 시도해주세요",
"room_lang_note":"이 방은 {n}개 언어로 번역됩니다",
"tr_untranslated_notice":"번역 한도가 부족해 원문으로 전송된 메시지입니다",
"tr_untranslated_sent":"번역 한도가 부족해 원문으로 보냈어요",
"quota_short_sender":"번역 한도가 부족해 메시지를 원문으로 보냈어요. 플랜을 바꾸면 다시 번역돼요.",
"quota_plan_change":"플랜 변경",
"quota_alert_near":"이번 달 번역 한도의 {pct}%를 사용했습니다. 한도가 다 차면 손님 메시지가 번역되지 않고 원문으로 전달됩니다.",
"quota_alert_full":"이번 달 번역 한도가 다 차서 메시지가 번역되지 않고 원문으로 전달되고 있어요.",
"lecture_badge":"강의",
"create_lecture_label":"강의 방으로 만들기",
"create_lecture_sub":"학생들이 보낸 메시지의 번역도 내(방장) 한도에서 차감돼요",
"plan_charge_rule":"번역 글자는 보낸 메시지 글자 수 × 번역된 언어 수만큼 차감돼요."
},
"en":{
"usage_web_upgrade_note":"You can upgrade on our website.",
"plan_title":"Select Plan",
"plan_status":"Current {plan} · Used {used} this month",
"plan_recommended":"Best",
"plan_upgrade_btn":"Upgrade",
"plan_cancel":"Cancel",
"plan_free":"Free",
"plan_upgrade_to":"Upgrade to {plan} — ${price}/mo",
"plan_upgrade_cta":"Upgrade Plan",
"lang_label":"My Language",
"msg_placeholder":"Type a message...",
"profile_title":"My Profile",
"profile_save":"Save",
"profile_lang_label":"Default Language",
"qr_title":"My QR Code",
"dict_title":"My Dictionary",
"search_title":"Search",
"plan_per_month":"/mo",
"plan_soft_tag":"Basic global chat",
"plan_light_tag":"Active global comms",
"plan_biz_tag":"Unlimited business",
"tab_chats":"Chats",
"tab_friends":"Friends",
"tab_discover":"Discover",
"tab_settings":"Settings",
"chats_loading":"Loading...",
"chats_empty_title":"No chats yet",
"chats_empty_desc":"Tap + to start one!",
"chats_unread_count":"{n} unread",
"chats_room_count":"{n} chats",
"chat_start_hint":"Start the conversation",
"chat_default_room_name":"Chat",
"guest_badge":"Guest",
"welcome_toast":"Welcome @{id}",
"ui_lang_changed_toast":"Display language changed!",
"profile_ui_lang_section":"Display Language",
"profile_ui_lang_row":"App display language",
"onb_title_1":"Talk with foreigners,<br>no more barriers",
"onb_desc_1":"Chat with overseas buyers and foreign customers<br>each in your own language —<br>and understand each other instantly.",
"onb_title_2":"Your language,<br>their language",
"onb_desc_2":"Type in your language — they see it in theirs.<br>Korean · English · Japanese · Chinese · Spanish ·<br>French · German · Vietnamese · Thai · Mongolian ·<br>Hindi · Portuguese · Arabic · Indonesian · Italian · Danish · Russian.<br>Covers about 80% of the world's population!",
"onb_title_3":"One link,<br>instant connection",
"onb_desc_3":"Send your link or QR code — they just enter<br>a name and start chatting, no sign-up needed.<br>Tip: put your QR at the checkout counter.",
"onb_skip":"Skip",
"onb_next":"Next",
"onb_start":"Get Started",
"pwa_install_desc":"<strong>Install MANDU</strong><br>Open it right from your home screen",
"pwa_install_btn":"Install",
"ios_install_title":"Add MANDU to Home Screen",
"android_install_desc":"1. Tap the <strong>⋮ menu</strong> at the top right of Chrome<br>2. Choose <strong>“Install app”</strong> or <strong>“Add to Home screen”</strong><br>3. Tap <strong>“Install”</strong>",
"ios_install_desc":"1. Tap the <strong>Share button</strong> <span class=ms-i>ios_share</span> at the bottom (or top)<br>2. Select <strong>'Add to Home Screen'</strong> from the menu<br>3. Tap <strong>'Add'</strong> in the top right",
"ios_install_ok":"Got it",
"friends_search_placeholder":"Search by name or @ManduID...",
"discover_tab_business":"Business",
"discover_tab_global":"Global",
"discover_tab_contacts":"Find Contacts",
"settings_section_connect":"My Contact Info",
"settings_row_mylink":"My MANDU Link",
"settings_mylink_default":"Generated after login",
"settings_row_qr":"View QR Code",
"settings_row_qr_sub":"Scan to start chatting instantly",
"settings_section_usage":"Translation Usage",
"settings_section_screen":"Display",
"settings_row_darkmode":"Dark Mode",
"settings_section_dict":"My Dictionary",
"settings_row_dict":"Add Common Phrases",
"settings_row_dict_sub_default":"Fast translation without API",
"settings_section_invite":"Invite",
"settings_row_invite":"Invite Link",
"settings_row_invite_sub":"Copy app intro link",
"settings_section_account":"Account",
"settings_signout":"Log Out",
"settings_privacy":"Privacy Policy",
"settings_delete_account":"Delete Account",
"settings_delete_account_sub":"Delete account and all data",
"usage_used_default":"0 chars",
"usage_limit_default":"/ 5K chars",
"usage_msg_default":"No translations used this month yet.",
"create_title":"New Chat",
"create_group_name_placeholder":"Chat name (for group chats)",
"create_select_user_label":"Select participants",
"create_done_btn":"Create Chat",
"chat_autotranslate_on":"Auto-translate ON",
"upgrade_banner_title":"You can't open this chat on a new phone. Sign up with Google to keep it",
"upgrade_banner_sub":"Sign up to unlock all features for free!",
"upgrade_banner_btn":"Sign Up",
"emoji_search_placeholder":"Search emoji...",
"usage_month_format":"{m}/{y}",
"usage_msg_90":"{pct}% of limit used! {remain} left",
"usage_msg_60":"Over half used. {remain} left",
"usage_msg_used":"{used} translated this month. {remain} left.",
"dict_count_label":"{n} phrases saved",
"profile_name_placeholder":"Enter your name",
"biz_section_title":"Business Profile",
"biz_intro_banner":"MANDU is a business-focused messenger. Add your business info to connect with partners worldwide.",
"biz_country_label":"Country",
"biz_no_selection":"Not selected",
"biz_company_label":"Company",
"biz_company_placeholder":"Company or brand name",
"biz_jobtitle_label":"Job Title",
"biz_jobtitle_placeholder":"CEO, Team Lead, Freelancer, etc.",
"biz_industry_label":"Industry",
"biz_bio_label":"One-line Bio",
"biz_bio_placeholder":"Introduce yourself in one sentence (max 100 chars)",
"biz_discover_label":"Show on Discover",
"biz_discover_sub":"Make my business profile public",
"biz_save_btn":"Save Business Profile",
"ind_food":"Food",
"ind_finance":"Finance / Insurance",
"ind_it":"IT / Software",
"ind_legal":"Legal",
"ind_realestate":"Real Estate",
"ind_manufacturing":"Manufacturing",
"ind_distribution":"Distribution / Logistics",
"ind_education":"Education",
"ind_healthcare":"Healthcare",
"ind_marketing":"Marketing / Advertising",
"ind_consulting":"Consulting",
"ind_construction":"Construction",
"ind_beauty":"Beauty / Fashion",
"ind_media":"Media / Content",
"ind_other":"Other",
"copy_link_btn":"Copy Link",
"friends_copylink_sub":"For member card",
"friends_qr_label":"QR Code",
"friends_qr_sub":"Scan to connect",
"friends_groups_title":"Groups",
"friends_groups_create_link":"+ Create",
"friends_groups_create_btn":"CREATE",
"friends_section_title":"Friends",
"status_online":"Online",
"status_offline":"Offline",
"friends_empty_title":"No friends yet",
"friends_empty_desc":"Share your link to invite friends!",
"friends_empty_btn":"Copy My Link",
"friends_no_results":"No results found",
"settings_privacy_sub":"How we collect & use data",
"qr_download_btn":"Save",
"toast_mylink_copied":"Link copied! Add it to your member card",
"toast_invite_copied":"Invite link copied!",
"toast_qr_open_first":"Please open the QR code first",
"toast_qr_saved":"QR code saved!",
"toast_login_required":"Please log in to use this",
"plan_beta_banner":"Beta period — all plans free!",
"plan_upgrade_to_beta":"Start {plan} for free",
"addmember_sheet_title":"Add Member",
"addmember_none":"No friends available to add",
"addmember_confirm_btn":"Add",
"addmember_system_msg":"{names} joined the chat",
"addmember_toast":"{names} added",
"usage_limit_exceeded_toast":"Monthly translation limit reached. Upgrade to keep going!",
"usage_80_warn_toast":"You've used 80% of your translation limit!",
"translating_loading":"Translating...",
"translate_older_btn":"Translate {n} older messages",
"voice_input_unsupported":"This browser doesn't support voice input",
"voice_input_error":"Voice recognition failed, please try again",
"attach_menu_image":"Photo",
"attach_menu_file":"File",
"attach_menu_emoji":"Emoji",
"settings_section_cardbook":"Cardbook link",
"settings_row_cardbook":"Let Cardbook find me",
"settings_row_cardbook_sub":"Allow Cardbook to find me by my email and show a 'Contact on MANDU' button",
"cardbook_consent_on":"Cardbook can now find you",
"cardbook_consent_off":"Cardbook link turned off",
"cardbook_consent_fail":"Could not save. Please try again",
"room_lang_note":"Messages here are translated into {n} languages",
"tr_untranslated_notice":"Sent in the original language because the translation limit ran out",
"tr_untranslated_sent":"Sent without translation because the translation limit ran out",
"quota_short_sender":"Your translation limit ran out, so the message was sent in the original language. Change your plan to keep translating.",
"quota_plan_change":"Change plan",
"quota_alert_near":"You have used {pct}% of this month's translation limit. When it runs out, customer messages will be delivered in the original language without translation.",
"quota_alert_full":"This month's translation limit is used up, so messages are being delivered in the original language without translation.",
"lecture_badge":"Lecture",
"create_lecture_label":"Make it a lecture room",
"create_lecture_sub":"Translations of students' messages also count toward your (the host's) limit",
"plan_charge_rule":"Translation usage = characters in the sent message × number of languages translated."
}
};
const GUEST_T={
"ko":{
"request":"MANDU로 대화 요청",
"name_label":"이름을 알려주세요",
"name_ph":"홍길동",
"start":"바로 대화 시작하기",
"have_acc":"이미 계정이 있으신가요?",
"login":"로그인",
"ref1":"🎁 가입하고 7일 안에 추천인 만두 ID를 넣으면 무료 5천 자에 <b>5천 자를 더</b> 드려요 (30일 사용).",
"ref2":"추천인을 잘 모르시나요? 이 가게 ID {id} 를 넣으면 돼요.",
"name_req":"이름을 입력해주세요",
"error":"오류가 발생했어요.",
"link":"바로가기",
"back_guest":"로그인 없이 바로 대화하기",
"r_title":"추천해 준 분이 있나요?",
"r_desc":"추천인의 만두 ID를 입력하면 무료 5천 자에 번역 5천 자를 더 드려요 (30일 사용). 가입 후 7일 안에만 입력할 수 있어요.",
"r_submit":"입력하기",
"r_skip":"없어요 (나중에 설정에서 입력할 수 있어요)",
"r_cancel":"취소",
"r_check":"만두 ID를 확인해주세요",
"r_saved":"추천인이 기록됐어요 · 보너스 5천 자 (30일)",
"r_fail":"추천인을 저장하지 못했어요. 다시 시도해주세요",
"daily":"오늘 이 가게에서 번역할 수 있는 양을 다 썼어요. 내일 다시 이용해 주세요",
"e_notfound":"그 만두 ID를 찾을 수 없어요. 다시 확인해 주세요.",
"e_self":"본인은 추천인으로 입력할 수 없어요.",
"e_cycle":"서로를 추천인으로 입력할 수는 없어요.",
"e_expired":"추천인은 가입 후 7일 안에만 입력할 수 있어요.",
"e_already":"이미 추천인을 입력했어요.",
"grp":"그룹 대화에 초대받았어요",
"grp_n":"그룹 대화에 초대받았어요 · {n}명",
"grp_chat":"그룹 대화",
"expired":"만료된 초대 링크예요",
"app_q":"만두 앱이 있으신가요? 앱으로 열면 내 계정으로 바로 대화해요",
"app_found":"만두 앱이 설치되어 있어요! 앱에서 내 계정으로 대화하세요",
"app_btn":"만두 앱으로 열기",
"connecting":"연결 중…",
"retry":"다시 시도하기",
"slow":"연결이 오래 걸려요. 인터넷을 확인하고 다시 눌러 주세요",
"none_t":"대화 상대를 찾을 수 없어요",
"none_d":"링크나 QR이 바뀌었을 수 있어요. 가게나 보내 준 분께 새 링크를 받아 주세요",
"fail_t":"연결하지 못했어요",
"expired_d":"초대한 분께 새 링크를 받아 주세요"
},
"en":{
"request":"Chat request via MANDU",
"name_label":"What is your name?",
"name_ph":"John Smith",
"start":"Start chatting now",
"have_acc":"Already have an account?",
"login":"Sign in",
"ref1":"🎁 Sign up and enter a referrer's Mandu ID within 7 days to get <b>5,000 extra characters</b> on top of the free 5,000 (valid 30 days).",
"ref2":"Not sure who referred you? Just enter this store's ID {id}.",
"name_req":"Please enter your name",
"error":"Something went wrong.",
"link":"Open link",
"back_guest":"Chat without signing in",
"r_title":"Did someone refer you?",
"r_desc":"Enter your referrer's Mandu ID to get 5,000 extra translation characters on top of the free 5,000 (valid 30 days). Available only within 7 days of signing up.",
"r_submit":"Submit",
"r_skip":"No one (you can add it later in Settings)",
"r_cancel":"Cancel",
"r_check":"Please check the Mandu ID",
"r_saved":"Referrer saved · 5,000-character bonus (30 days)",
"r_fail":"Could not save the referrer. Please try again.",
"daily":"You have reached today's translation limit for this store. Please try again tomorrow.",
"e_notfound":"That Mandu ID was not found. Please check it again.",
"e_self":"You cannot enter yourself as the referrer.",
"e_cycle":"You cannot refer each other.",
"e_expired":"A referrer can only be entered within 7 days of signing up.",
"e_already":"You have already entered a referrer.",
"grp":"You are invited to a group chat",
"grp_n":"Group chat invite · {n} people",
"grp_chat":"Group chat",
"expired":"This invite link has expired",
"app_q":"Have the MANDU app? Open it to chat with your own account",
"app_found":"MANDU app found! Chat with your own account in the app",
"app_btn":"Open in MANDU app",
"connecting":"Connecting…",
"retry":"Try again",
"slow":"This is taking a while. Check your internet and tap again.",
"none_t":"We couldn't find this store or person",
"none_d":"The link or QR code may have changed. Please ask the store or whoever sent it for a new one.",
"fail_t":"Couldn't connect",
"expired_d":"Please ask the person who invited you for a new link."
}
};
const L_T={};
const I18N_PACKS={"ja":"f19412d305","zh":"6551ac8b21","es":"6a0c746ecd","fr":"160082c0d5","de":"4f9f73ead8","vi":"43cd751327","th":"3c8479f946","mn":"da529fa19f","hi":"96093d65ed","pt":"ba97d6b2bf","ar":"e17bb3d21a","id":"1c70574198","it":"aae1f2abcf","da":"a12750c0d7","ru":"7727bf2b8e","zh-TW":"52ffb87fa2","tr":"b0446938ec"};

// 화면 문구: _L(한국어, 영어) — 한국어·영어 말고 다른 화면 언어는 위의 L_T[언어]['한국어 문구']에서 찾고, 없으면 영어.
// 숫자 같은 바뀌는 값은 {n}처럼 적고 세 번째 값으로 넘긴다: _L('{n}명','{n} people',{n:3})
function _L(ko,en,v){
  const lang=(typeof _uiLang==='undefined')?'ko':_uiLang;
  let s=lang==='ko'?ko:lang==='en'?en:(((typeof L_T!=='undefined'&&L_T[lang])||{})[ko]||en);
  if(v)s=String(s).replace(/\{(\w+)\}/g,function(m,k){return Object.prototype.hasOwnProperty.call(v,k)?v[k]:m;});
  return s;
}

// ── 브라우저 언어 자동 감지 (화면 언어·게스트 번역 언어를 휴대폰 언어로) — js/account.js 에서 옮김(첫 화면 언어 파일을 고를 때도 쓴다) ──
// fallback: 지원 언어가 하나도 없을 때 돌려줄 값 (기본 'en' — 미지원 언어 = 외국인일 확률 높음, null이면 '못 찾음')
// list: 이 언어 목록만 본다(없으면 휴대폰 언어 목록) — 손님 휴대폰의 첫 번째 언어가 만두에 있는지 셀 때(js/account.js _funnelGuestLang)
function detectBrowserLang(fallback,list){
  const supported=['ko','en','ja','zh','es','fr','de','vi','th','mn','hi','pt','ar','id','it','da','ru','tr','uz','si','ta','ne','km','my'];
  // 지원 목록에 없지만 가까운 언어로 보여주는 편이 나은 경우 (노르웨이어 → 덴마크어, 말레이어·옛 인도네시아어 코드 → 인도네시아어 등)
  const alias={nb:'da',no:'da',nn:'da',in:'id',ms:'id',jv:'id',gl:'es',ca:'es'};
  let langs=[];
  try{langs=(list||(navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''])).slice();}catch(e){}
  for(let i=0;i<langs.length;i++){
    const full=String(langs[i]||'').toLowerCase().replace('_','-');
    if(/^zh-(tw|hk|mo|hant)/.test(full))return 'zh-TW'; // 대만·홍콩·마카오 = 번체
    let code=full.split('-')[0];
    if(alias[code])code=alias[code];
    if(supported.indexOf(code)!==-1)return code;
  }
  return fallback===undefined?'en':fallback;
}

// ── 언어별 파일로 나눠 받기 (첫 화면 속도, 감사 PF-01) ─────────────────────────
// 19개 언어를 한 파일로 받으면 압축해도 약 244KB(앱 파일의 57%)라, 로밍·구형 폰 손님은 첫 화면이 늦었다.
// 그래서 tests/frontend/i18n-build.mjs 가 이 원본을 읽어 앱이 받는 파일을 따로 만든다.
//   i18n/core.js   : 한국어·영어 문구 + 이 파일의 function 들과 _i18n 로 시작하는 변수 (index.html 이 불러옴, 압축 약 10KB)
//   i18n/<언어>.js : 나머지 17개 언어 각각(압축 15~18KB) — 그 기기에 필요한 언어만 받는다
// 문구 표(UI_T 등)를 합치는 위쪽 코드는 core.js 에 들어가지 않는다(합친 결과만 들어간다).
var _i18nState={};   // 언어 → 'loading'·'done'·'failed' (화면에서 언어를 바꿀 때 받는 중인지)

var _i18nWait={};    // 언어 → 다 받은 뒤 실행할 함수들

// i18n/<언어>.js 가 부른다: 그 언어 문구를 합친다
function I18N_PACK(lang,d){
  UI_T[lang]=Object.assign(UI_T[lang]||{},d.UI_T);
  GUEST_T[lang]=Object.assign(GUEST_T[lang]||{},d.GUEST_T);
  L_T[lang]=Object.assign(L_T[lang]||{},d.L_T);
}

// 이 언어 문구가 준비됐는지 — 한국어·영어(core.js 안)와 언어 파일이 없는 언어는 받을 것이 없으니 true
function _i18nHas(lang){
  return typeof I18N_PACKS==='undefined'||!Object.prototype.hasOwnProperty.call(I18N_PACKS,lang)||!!UI_T[lang];
}

function _i18nUrl(lang){return 'i18n/'+lang+'.js?v='+I18N_PACKS[lang];}

// 아직 안 받은 언어면 받은 뒤 cb 실행(못 받아도 cb — 그때는 영어로 보인다). 화면에서 언어를 바꿀 때 쓴다.
function _i18nLoad(lang,cb){
  if(_i18nHas(lang)||_i18nState[lang]==='failed'){if(cb)cb();return;}
  (_i18nWait[lang]=_i18nWait[lang]||[]).push(cb);
  if(_i18nState[lang]==='loading')return;
  _i18nState[lang]='loading';
  const s=document.createElement('script');
  const done=function(){
    _i18nState[lang]=UI_T[lang]?'done':'failed';
    const w=_i18nWait[lang]||[];_i18nWait[lang]=[];
    w.forEach(function(f){try{if(f)f();}catch(e){console.error(e);}});
  };
  s.onload=done;s.onerror=done;s.src=_i18nUrl(lang);
  document.head.appendChild(s);
}

// 페이지를 여는 순간(core.js 맨 끝에서 1번): 이 기기에서 쓸 화면 언어 파일을 미리 받는다 —
// 휴대폰 언어, 손님이 고른 언어(mandu_guest_lang), 이 기기에서 로그인했던 사람의 화면 언어(mandu_ui_lang_…).
// 문서를 읽는 중이라 document.write 로 넣으면 뒤의 js/ 파일보다 먼저 실행된다(지금까지처럼 처음부터 그 언어로 그려진다).
function _i18nStart(){
  const want=[detectBrowserLang()],seen={};
  try{
    want.push(localStorage.getItem('mandu_guest_lang'));
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k&&k.indexOf('mandu_ui_lang_')===0)want.push(localStorage.getItem(k));
    }
  }catch(e){}
  want.forEach(function(l){
    if(l==='uz')l='ru';   // 우즈베크어는 화면 문구가 러시아어로 나온다(js/ui-lang.js UI_LANG_FALLBACK)
    if(l==='si'||l==='ta'||l==='ne'||l==='km'||l==='my')l='en';   // 싱할라어·타밀어(스리랑카)·네팔어·크메르어(캄보디아)·미얀마어는 화면 문구가 영어(번역만 그 언어로)
    if(!l||seen[l]||_i18nHas(l))return;
    seen[l]=1;
    if(document.readyState==='loading')document.write('<script src="'+_i18nUrl(l)+'"><\/script>');
    else _i18nLoad(l);   // (문서를 다 읽은 뒤라면 document.write 는 화면을 지우므로 쓰지 않는다)
  });
}

// 페이지를 여는 순간 이 기기에서 쓸 언어 파일을 미리 받는다
_i18nStart();
