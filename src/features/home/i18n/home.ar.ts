/**
 * "home" namespace, Arabic (Modern Standard Arabic, translated from en/fr: to be reviewed by a native speaker): the home page
 * (/). Same keys as home.en.ts, which defines the types; the streak takes the six Arabic plural forms. Addresses the user in
 * the singular like the HIIT and running modules, with the same vocabulary: "حصة" for a session, "جولة" for a round, "جهد"
 * for work, and the international unit symbols (min). The user's name is wrapped in Unicode isolates (U+2068 … U+2069) so a
 * Latin name does not reorder the punctuation around it. The challenge texts stay true to the pages they open.
 */
export const homeAr = {
  meta_title: "SahaFit: مدربك الرياضي، ابدأ مجانًا",
  meta_description: "حصص مخصّصة، وHIIT وTabata موجَّهان، وجري، ورياضات قتالية، وبرامج، وحصص فيديو: ابدأ مجانًا وانطلق أبعد مع Premium.",
  greeting_morning: "صباح الخير",
  greeting_afternoon: "طاب يومك",
  greeting_evening: "مساء الخير",
  greeting_name: "{greeting}، ⁨{name}⁩!",
  greeting_guest: "{greeting}!",
  welcome: "مرحبًا بك في SahaFit!",
  hero_title: "جاهز للحركة؟",
  hero_subtitle:
    "مع \u2068{brand}\u2069، يجد كل شخص مكانه. {members}، أنشئوا ملفكم الشخصي واستمتعوا بحصص مخصّصة: HIIT والجري ورياضات القتال والفيديوهات الموجّهة. {coaches}، أنشئوا ملفكم المهني وصمّموا برامج مخصّصة لمتدرّبيكم. تجربة رياضية مصمّمة لكل طموح، دائمًا في متناول اليد.",
  hero_members: "أيها الرياضيون",
  hero_coaches: "أيها المدرّبون",
  hero_cta: "إنشاء حصتي",
  hero_quick: "10 دقائق فقط",
  week: {
    title: "أسبوعك",
    ring_label: "الحصص هذا الأسبوع: {count} من {goal}",
    sessions_unit: "حصص",
    minutes: "{n} min",
    "streak#zero": "لا توجد سلسلة بعد",
    "streak#one": "يوم واحد على التوالي",
    "streak#two": "يومان على التوالي",
    "streak#few": "{count} أيام على التوالي",
    "streak#many": "{count} يومًا على التوالي",
    "streak#other": "{count} يوم على التوالي",
    empty: "حصتك الأولى هذا الأسبوع بانتظارك!",
    progress: "لم يتبقَّ سوى {n} لبلوغ هدفك الأسبوعي.",
    goal_reached: "تحقّق هدفك الأسبوعي، أحسنت!",
    see_stats: "إحصائياتي",
    loading: "جارٍ تحميل أسبوعك…",
  },
  challenge: {
    label: "تحدّي اليوم",
    minutes: "{n} min",
    cta: "خُض التحدّي",
  },
  challenges: {
    tabata: { title: "Tabata في 4 دقائق", text: "8 جولات من 20 ثانية جهد و10 ثوانٍ راحة: قصيرة ومكثّفة وفعّالة." },
    express_video: { title: "حصة فيديو سريعة", text: "10 دقائق مع مدرّب في الفيديو، بدون معدات، أينما كنت." },
    run: { title: "20 دقيقة من الجري", text: "بإيقاعك الخاص: يقيس GPS المسافة والوتيرة." },
    shadow: { title: "3 جولات من ملاكمة الظل", text: "تُعلَن السلاسل الحركية بالصوت، كأنك تسمعها من زاوية الحلبة." },
    walk: { title: "مشي نشيط في المنزل", text: "20 دقيقة بدون قفز، مثالية للعودة إلى الحركة بهدوء." },
    builder: { title: "حصتك المخصّصة", text: "اختر معداتك وعضلاتك، ويُعدّ لك SahaFit التمارين." },
    no_jump: { title: "كارديو بدون قفز", text: "15 دقيقة تُعرّقك دون إزعاج الجيران." },
  },
  services_title: "كل ما في SahaFit",
  services_subtitle: "اختر ملعبك.",
  services: {
    builder: { title: "حصة مخصّصة", text: "المعدات والعضلات والتمارين: جاهزة في 3 خطوات." },
    ai_coach: { title: "المدرّب الذكي", text: "اطرح سؤالك واحصل على إجابة مصمّمة لك." },
    hiit: { title: "HIIT وTabata", text: "فترات بتوجيه صوتي، مع عرض توضيحي لكل تمرين." },
    videos: { title: "حصص الفيديو", text: "لفقدان الوزن: تمرّن مع مدرّب بالفيديو." },
    running: { title: "الجري", text: "GPS والوتيرة والأهداف والسجل." },
    combat: { title: "القتال", text: "الملاكمة، والملاكمة التايلاندية، وMMA، والجرابلنغ." },
    programs: { title: "البرامج", text: "أسابيع موجَّهة، حصةً بعد حصة." },
    tools: { title: "الأدوات", text: "السعرات الحرارية، ومؤشر كتلة الجسم، ومناطق معدل ضربات القلب، والمزيد." },
    stats: { title: "تقدّمي", text: "الإحصائيات والانتظام والأرقام القياسية." },
  },
  new_badge: "جديد",
  more_title: "وأيضًا",
  leaderboard: "الترتيب",
  profile: "ملفي الشخصي",
  share: "مشاركة SahaFit",
} as const;
