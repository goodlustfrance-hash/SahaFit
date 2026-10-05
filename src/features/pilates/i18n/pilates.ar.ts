/**
 * "pilates" namespace, Arabic (Modern Standard Arabic, translated from en/fr: to be reviewed by a native speaker): the /pilates
 * page and its entry points. Same keys as pilates.en.ts, which defines the types; the counts take the six Arabic plural forms.
 * Addresses the user in the singular like the HIIT and running modules, with the same vocabulary ("حصة" for a session, "حركة"
 * for a move, "بساط" for the mat). The classical moves are named in Arabic (المئة، لفّ العمود الفقري، التيزر…), the move list
 * keeps their English name in brackets, as Pilates teachers use it. The move name is wrapped in Unicode isolates (U+2068 …
 * U+2069) so its Latin part does not reorder the text around it.
 */
export const pilatesAr = {
  tab: "البيلاتس",
  tab_tooltip: "البيلاتس على البساط: حركات وفيديوهات وبرامج",
  meta_title: "البيلاتس في المنزل: حركات وفيديوهات وبرامج",
  meta_description:
    "البيلاتس على البساط مع SahaFit: 36 حركة مشروحة بالصور، والحركات الأساسية بالفيديو، وبرامج من 4 إلى 8 أسابيع من المستوى المبتدئ إلى المتقدّم.",
  badge: "جديد",
  title: "البيلاتس",
  subtitle:
    "قوِّ مركز جسمك وحسّن قوامك ومرونتك على بساط بسيط: كل حركة مشروحة بصورة وفيديو، وبرامج تتطوّر معك.",
  cta_programs: "عرض البرامج",
  cta_generate: "إنشاء برنامجي للبيلاتس",
  nav_label: "في هذه الصفحة",
  nav: {
    videos: "الفيديوهات",
    moves: "الحركات",
    programs: "البرامج",
    principles: "المبادئ",
  },
  stats: {
    "moves#zero": "لا توجد حركات بعد",
    "moves#one": "{count} حركة",
    "moves#two": "{count} حركتان",
    "moves#few": "{count} حركات",
    "moves#many": "{count} حركة",
    "moves#other": "{count} حركة",
    "videos#zero": "الفيديوهات قريبًا",
    "videos#one": "{count} فيديو",
    "videos#two": "{count} فيديو",
    "videos#few": "{count} فيديوهات",
    "videos#many": "{count} فيديو",
    "videos#other": "{count} فيديو",
    levels: "3 مستويات",
  },
  videos_title: "الحركات بالفيديو",
  videos_hint: "يعرض مدرّب كل حركة: شاهدها مرة واحدة قبل أن تؤدّيها.",
  play: "مشاهدة الفيديو: \u2068{name}\u2069",
  moves_title: "كل الحركات",
  moves_hint: "كل حركة مع صورتها وتعليماتها، مرتّبة حسب المستوى. ابدأ بالأساسيات.",
  focus: {
    breathing: "التنفّس",
    core: "مركز الجسم",
    back: "الظهر",
    hips: "الوركان والأرداف",
    mobility: "المرونة الحركية",
    strength: "القوة",
  },
  with_video: "فيديو",
  picture_only: "صورة وتعليمات",
  show_all: "عرض كل الحركات",
  show_less: "عرض أقل",
  programs_title: "برامج البيلاتس",
  programs_hint: "من 3 إلى 4 حصص في الأسبوع، مدة كل منها من 30 إلى 45 دقيقة: تزداد الصعوبة كل أسبوع.",
  programs_soon: "برامج البيلاتس قادمة قريبًا جدًا. وإلى ذلك الحين، أنشئ برنامجك الخاص في دقيقة.",
  principles_title: "مبادئ البيلاتس الستة",
  principles_hint: "تقوم طريقة جوزيف بيلاتس على ستة مبادئ: تذكّرها في كل حركة.",
  principles: {
    breathing: { title: "التنفّس", text: "خذ شهيقًا لتستعدّ، وازفر لتتحرّك: تتّسع الأضلاع نحو الجانبين." },
    centering: { title: "التمركز", text: "كل شيء ينطلق من المركز: تعمل عضلات البطن العميقة وقاع الحوض وأسفل الظهر معًا." },
    control: { title: "التحكّم", text: "بلا اندفاع: كل مرحلة من الحركة متحكَّم فيها، في الذهاب كما في العودة." },
    precision: { title: "الدقة", text: "تكرارات قليلة لكن دقيقة: المحاذاة الصحيحة تسبق مدى الحركة." },
    concentration: { title: "التركيز", text: "العقل يتبع الجسد: اشعر بالعضلات التي تعمل." },
    flow: { title: "الانسيابية", text: "تتسلسل الحركات بسلاسة، كأنها رقصة متناسقة." },
  },
  equipment_title: "المعدات",
  equipment_text: "يكفي بساط سميك. اختياريًا: وسادة تحت الرأس، وكرة صغيرة، وشريط مقاومة مطاطي.",
  safety:
    "يناسب البيلاتس جميع الأعمار وجميع المستويات. في حال ألم الظهر أو الرقبة، أو أثناء الحمل أو إعادة التأهيل، استشر أخصائيًا صحيًا أولًا واختر أسهل نسخة من كل حركة.",
  programs_card_title: "البيلاتس: حركات وفيديوهات وبرامج",
  programs_card_hint: "المئة، ولفّ العمود الفقري، والتيزر… مشروحة بالصور والفيديو.",
} as const;
