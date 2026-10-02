/**
 * "home" namespace, Portuguese ("pt" translation, European Portuguese, formal register like the rest of the Portuguese app:
 * "o seu perfil", "escolha"): the home page (/). Same keys as home.en.ts, which defines the types. Short and upbeat; the
 * challenge texts stay true to the pages they open.
 */
export const homePt = {
  meta_title: "SahaFit: o seu treinador de fitness, comece grátis",
  meta_description:
    "Treinos à medida, HIIT e Tabata guiados, corrida, desportos de combate, programas e treinos em vídeo: comece gratuitamente e vá mais longe com o Premium.",
  greeting_morning: "Bom dia",
  greeting_afternoon: "Boa tarde",
  greeting_evening: "Boa noite",
  greeting_name: "{greeting}, {name}!",
  greeting_guest: "{greeting}!",
  welcome: "Damos-lhe as boas-vindas ao SahaFit!",
  hero_title: "Vamos mexer-nos?",
  hero_subtitle:
    "Com o {brand}, cada pessoa encontra o seu lugar. {members}, criem o vosso perfil e aproveitem sessões à medida: HIIT, corrida, desportos de combate e vídeos guiados. {coaches}, criem o vosso perfil profissional e concebam programas personalizados para os vossos alunos. Uma experiência desportiva pensada para cada ambição, sempre ao alcance da mão.",
  hero_members: "Desportistas",
  hero_coaches: "Treinadores",
  hero_cta: "Criar o meu treino",
  hero_quick: "Apenas 10 min",
  week: {
    title: "A sua semana",
    ring_label: "{count} de {goal} sessões esta semana",
    sessions_unit: "sessões",
    minutes: "{n} min",
    "streak#zero": "Ainda sem sequência",
    "streak#one": "{count} dia seguido",
    "streak#other": "{count} dias seguidos",
    empty: "A sua primeira sessão da semana está à sua espera!",
    progress: "Só mais {n} para atingir o seu objetivo da semana.",
    goal_reached: "Objetivo da semana atingido, parabéns!",
    see_stats: "As minhas estatísticas",
    loading: "A carregar a sua semana…",
  },
  challenge: {
    label: "Desafio do dia",
    minutes: "{n} min",
    cta: "Aceitar o desafio",
  },
  challenges: {
    tabata: { title: "Tabata de 4 minutos", text: "8 rondas de 20 segundos de esforço e 10 segundos de descanso: curto, intenso, eficaz." },
    express_video: { title: "Treino rápido em vídeo", text: "10 minutos com um treinador em vídeo, sem equipamento, onde quer que esteja." },
    run: { title: "20 minutos de corrida", text: "Sem pressa: o GPS mede a distância e o ritmo." },
    shadow: { title: "3 rounds de shadow boxing", text: "As combinações são anunciadas em voz alta, como a partir do canto do ringue." },
    walk: { title: "Caminhada ativa em casa", text: "20 minutos sem saltos, ideal para retomar com calma." },
    builder: { title: "O seu treino à medida", text: "Escolha o equipamento e os músculos, o SahaFit prepara os exercícios." },
    no_jump: { title: "Cardio sem saltos", text: "15 minutos para suar sem incomodar os vizinhos." },
  },
  services_title: "Todo o SahaFit",
  services_subtitle: "Escolha o seu terreno de jogo.",
  services: {
    builder: { title: "Treino à medida", text: "Equipamento, músculos, exercícios: pronto em 3 passos." },
    ai_coach: { title: "Coach IA", text: "Faça a sua pergunta e receba uma resposta à sua medida." },
    hiit: { title: "HIIT & Tabata", text: "Intervalos guiados por voz, com a demonstração de cada movimento." },
    videos: { title: "Treinos em vídeo", text: "Para perder peso: acompanhe um treinador em vídeo." },
    running: { title: "Corrida", text: "GPS, ritmo, objetivos e histórico." },
    combat: { title: "Combate", text: "Boxe, Muay Thai, MMA e grappling." },
    programs: { title: "Programas", text: "Semanas guiadas, sessão após sessão." },
    tools: { title: "Ferramentas", text: "Calorias, IMC, zonas de frequência cardíaca e mais." },
    stats: { title: "O meu progresso", text: "Estatísticas, regularidade e recordes." },
  },
  new_badge: "Novo",
  more_title: "E ainda",
  leaderboard: "Classificação",
  profile: "O meu perfil",
  share: "Partilhar o SahaFit",
} as const;
