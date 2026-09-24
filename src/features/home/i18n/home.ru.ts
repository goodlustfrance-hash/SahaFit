/**
 * "home" namespace, Russian ("ru" translation, informal "ты", like the HIIT and running modules): the home page (/). Same keys
 * as home.en.ts, which defines the types; the streak takes the Russian plural forms ("#few", "#many"). Short and upbeat; the
 * challenge texts stay true to the pages they open.
 */
export const homeRu = {
  meta_title: "SahaFit: твой бесплатный фитнес-тренер",
  meta_description:
    "Тренировки под тебя, HIIT и Tabata с подсказками, бег, единоборства, программы и видеотренировки: всё, чтобы тренироваться бесплатно.",
  greeting_morning: "Доброе утро",
  greeting_afternoon: "Добрый день",
  greeting_evening: "Добрый вечер",
  greeting_name: "{greeting}, {name}!",
  greeting_guest: "{greeting}!",
  welcome: "Добро пожаловать в SahaFit!",
  hero_title: "Ну что, двигаемся?",
  hero_subtitle:
    "В SahaFit каждый найдёт своё место. Занимаетесь для себя? Создайте профиль и тренируйтесь по индивидуальным программам: HIIT, бег, единоборства и видеотренировки. Вы тренер? Создайте профессиональный профиль и составляйте персональные программы для своих учеников. Спорт, продуманный для любых целей, всегда под рукой.",
  hero_cta: "Создать тренировку",
  hero_quick: "Всего 10 мин",
  week: {
    title: "Твоя неделя",
    ring_label: "{count} из {goal} тренировок на этой неделе",
    sessions_unit: "тренировки",
    minutes: "{n} мин",
    "streak#zero": "Серии пока нет",
    "streak#one": "{count} день подряд",
    "streak#few": "{count} дня подряд",
    "streak#many": "{count} дней подряд",
    "streak#other": "{count} дней подряд",
    empty: "Первая тренировка недели ждёт тебя!",
    progress: "Ещё {n} — и цель недели достигнута.",
    goal_reached: "Цель недели достигнута, молодец!",
    see_stats: "Моя статистика",
    loading: "Загружаем твою неделю…",
  },
  challenge: {
    label: "Вызов дня",
    minutes: "{n} мин",
    cta: "Принять вызов",
  },
  challenges: {
    tabata: { title: "Tabata на 4 минуты", text: "8 раундов: 20 секунд работы и 10 секунд отдыха. Коротко, интенсивно, эффективно." },
    express_video: { title: "Экспресс-тренировка по видео", text: "10 минут с тренером на видео, без инвентаря, где угодно." },
    run: { title: "Пробежка на 20 минут", text: "Беги в своём ритме: GPS измеряет дистанцию и темп." },
    shadow: { title: "3 раунда боя с тенью", text: "Комбинации объявляются вслух, как из угла ринга." },
    walk: { title: "Активная ходьба дома", text: "20 минут без прыжков — идеально, чтобы мягко вернуться к тренировкам." },
    builder: { title: "Тренировка под тебя", text: "Выбери инвентарь и мышцы — SahaFit подберёт упражнения." },
    no_jump: { title: "Кардио без прыжков", text: "15 минут, чтобы пропотеть и не мешать соседям." },
  },
  services_title: "Все возможности SahaFit",
  services_subtitle: "Выбери свою площадку.",
  services: {
    builder: { title: "Тренировка под тебя", text: "Инвентарь, мышцы, упражнения: готово за 3 шага." },
    hiit: { title: "HIIT и Tabata", text: "Интервалы с голосовыми подсказками и показом каждого упражнения." },
    videos: { title: "Видеотренировки", text: "Для похудения: занимайся с тренером по видео." },
    running: { title: "Бег", text: "GPS, темп, цели и история." },
    combat: { title: "Единоборства", text: "Бокс, тайский бокс, ММА и грэпплинг." },
    programs: { title: "Программы", text: "План по неделям, тренировка за тренировкой." },
    tools: { title: "Инструменты", text: "Калории, ИМТ, зоны пульса и не только." },
    stats: { title: "Мой прогресс", text: "Статистика, регулярность и рекорды." },
  },
  new_badge: "Новинка",
  more_title: "А также",
  leaderboard: "Рейтинг",
  profile: "Мой профиль",
  share: "Поделиться SahaFit",
} as const;
