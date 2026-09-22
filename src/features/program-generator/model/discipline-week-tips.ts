import type { Localized } from "./generator-texts";

const l = (fr: string, en: string, es: string, pt: string, ru: string, zh: string): Localized => ({ fr, en, es, pt, ru, zh });

/**
 * Coaching advice per discipline and per week of the 4-week cycle, appended to the week description.
 * Written by SahaFit's team; to be reviewed by a coach of each discipline.
 */
export const DISCIPLINE_WEEK_TIPS: Record<string, Localized[]> = {
  boxing: [
    l(
      "Objectif de la semaine : garde solide, jab et déplacements. Faites vos rounds de shadow devant un miroir. Pas de puissance au sac cette semaine : précision et retour en garde. Si vous avez un partenaire, 2 rounds de touches légères (mains ouvertes, jab uniquement).",
      "Focus this week: solid guard, jab and footwork. Do your shadow rounds in front of a mirror. No power on the bag yet: accuracy and return to guard. With a partner, 2 rounds of light touch sparring (open hands, jab only).",
      "Objetivo de la semana: guardia sólida, jab y desplazamientos. Sombra frente al espejo, sin potencia en el saco: precisión y vuelta a la guardia.",
      "Objetivo da semana: guarda sólida, jab e deslocamentos. Shadow em frente ao espelho, sem potência no saco: precisão e retorno à guarda.",
      "Цель недели: плотная стойка, джеб и передвижения. Бой с тенью перед зеркалом, без силы на мешке: точность и возврат в стойку.",
      "本周目标：稳固防守、刺拳和步法。对镜空击，沙袋不发力：讲究准确和回防。",
    ),
    l(
      "Objectif : enchaînements à deux et trois coups avec transfert de poids. Au sac, alternez un round technique et un round à 70 % de puissance. Avec un partenaire : 3 rounds de sparring léger, jab et direct seulement, casque et protège-dents obligatoires.",
      "Focus: two- and three-punch combinations with weight transfer. On the bag, alternate a technical round and a round at 70% power. With a partner: 3 rounds of light sparring, jab and cross only, headgear and mouthguard mandatory.",
      "Objetivo: combinaciones de dos y tres golpes con transferencia de peso. En el saco alterna un asalto técnico y uno al 70 % de potencia.",
      "Objetivo: combinações de dois e três golpes com transferência de peso. No saco, alterne um round técnico e um a 70 % de potência.",
      "Цель: комбинации из двух и трёх ударов с переносом веса. На мешке чередуйте технический раунд и раунд на 70 % мощности.",
      "目标：两到三拳组合与重心转移。沙袋上技术回合与七成力回合交替。",
    ),
    l(
      "Objectif : défense et contres. Chaque enchaînement se termine par une esquive, un roulé ou un pas de côté. Au sac, travaillez en mouvement autour du sac. Sparring : 3 rounds où l'un attaque et l'autre ne fait que défendre puis contrer, puis on inverse.",
      "Focus: defence and counters. Every combination ends with a slip, a roll or a side step. On the bag, keep moving around it. Sparring: 3 rounds where one attacks and the other only defends and counters, then switch.",
      "Objetivo: defensa y contras. Cada combinación termina con una esquiva, un roll o un paso lateral. En el saco, muévete alrededor.",
      "Objetivo: defesa e contra-ataques. Cada combinação termina com uma esquiva, um roll ou um passo lateral. No saco, movimente-se ao redor.",
      "Цель: защита и контратаки. Каждая комбинация заканчивается уклоном, нырком или шагом в сторону. Работайте в движении вокруг мешка.",
      "目标：防守与反击。每个组合以躲闪、下潜或侧移结束。围绕沙袋移动。",
    ),
    l(
      "Semaine de pic : rounds au sac à intensité de combat, dernières 30 secondes de chaque round en rafale. Sparring : 4 rounds à intensité modérée avec tout l'arsenal. Sommeil 8 h, hydratation, et allégez la semaine suivante si vous êtes fatigué.",
      "Peak week: bag rounds at fight intensity, last 30 seconds of every round all-out. Sparring: 4 rounds at moderate intensity with the full arsenal. 8 hours of sleep, hydration, and ease off the following week if you feel drained.",
      "Semana pico: asaltos al saco a intensidad de combate, últimos 30 segundos a tope. Duerme 8 horas e hidrátate.",
      "Semana de pico: rounds no saco em intensidade de luta, últimos 30 segundos no máximo. Durma 8 horas e hidrate-se.",
      "Пиковая неделя: раунды на мешке в боевом темпе, последние 30 секунд каждого раунда на максимум. Сон 8 часов, вода.",
      "峰值周：沙袋回合实战强度，每回合最后 30 秒全力。睡足 8 小时，多补水。",
    ),
  ],
  muay_thai: [
    l(
      "Objectif : garde thaï, teep et coup de pied circulaire avec pivot complet. Répétez chaque coup de pied lentement en tenant un mur si l'équilibre manque. Pas de low kick en puissance : les tibias doivent s'habituer progressivement au sac.",
      "Focus: Muay Thai stance, teep and roundhouse kick with a full pivot. Repeat each kick slowly, holding a wall if balance is lacking. No power low kicks yet: the shins must adapt to the bag gradually.",
      "Objetivo: guardia tailandesa, teep y patada circular con pivote completo. Sin low kicks con potencia todavía.",
      "Objetivo: guarda tailandesa, teep e chute circular com pivô completo. Sem low kicks com potência ainda.",
      "Цель: тайская стойка, тип и круговой удар с полным пивотом. Лоу-кики пока без силы: голени привыкают к мешку постепенно.",
      "目标：泰拳站姿、前踢和完整转胯的扫踢。暂不发力低扫：小腿需逐步适应沙袋。",
    ),
    l(
      "Objectif : lier poings et jambes (1-2-low kick, teep-direct). Au sac, 10 coups de pied par jambe par round en plus des enchaînements. Genoux au sac en tenant le haut du sac. Avec un partenaire : travail aux paos si possible.",
      "Focus: linking hands and legs (1-2-low kick, teep-cross). On the bag, 10 kicks per leg per round on top of the combinations. Knees on the bag holding its top. With a partner: pad work if possible.",
      "Objetivo: unir puños y piernas (1-2-low kick, teep-directo). Diez patadas por pierna y asalto en el saco.",
      "Objetivo: ligar mãos e pernas (1-2-low kick, teep-direto). Dez chutes por perna por round no saco.",
      "Цель: связка рук и ног (1-2-лоу-кик, тип-кросс). На мешке 10 ударов ногой каждой ногой за раунд.",
      "目标：拳腿衔接（1-2-低扫、前踢-直拳）。沙袋上每回合每腿 10 次踢击。",
    ),
    l(
      "Objectif : défense des coups de pied (check, saisie) et clinch. Chaque low kick imaginaire est bloqué puis rendu. Clinch au sac : 3 minutes de genoux alternés. Sparring léger : jambes uniquement, protège-tibias obligatoires.",
      "Focus: kick defence (check, catch) and clinch. Every imaginary low kick is checked then returned. Clinch on the bag: 3 minutes of alternating knees. Light sparring: legs only, shin guards mandatory.",
      "Objetivo: defensa de patadas (check, agarre) y clinch. Sparring ligero solo de piernas con espinilleras.",
      "Objetivo: defesa de chutes (check, agarre) e clinch. Sparring leve só de pernas, com caneleiras.",
      "Цель: защита от ударов ногами (чек, захват) и клинч. Лёгкий спарринг только ногами, щитки обязательны.",
      "目标：腿法防守（格挡、接腿）与缠抱。轻量对练只用腿，必须戴护胫。",
    ),
    l(
      "Semaine de pic : rounds pieds-poings à intensité de combat, 5 rounds de 3 minutes minimum. Terminez chaque round par 20 coups de pied en rafale. Massez les tibias, dormez 8 h, allégez la semaine suivante.",
      "Peak week: kickboxing rounds at fight intensity, at least 5 rounds of 3 minutes. Finish every round with 20 rapid kicks. Massage the shins, sleep 8 hours, ease off next week.",
      "Semana pico: asaltos a intensidad de combate, mínimo 5 de 3 minutos, 20 patadas rápidas al final de cada uno.",
      "Semana de pico: rounds em intensidade de luta, no mínimo 5 de 3 minutos, 20 chutes rápidos no fim de cada um.",
      "Пиковая неделя: раунды в боевом темпе, минимум 5 по 3 минуты, 20 быстрых ударов ногами в конце каждого.",
      "峰值周：实战强度回合，至少 5 个 3 分钟，每回合末 20 次快速踢击。",
    ),
  ],
  mma: [
    l(
      "Objectif : garde MMA, changements de niveau et sprawl. Répétez l'entrée en double leg au ralenti jusqu'à ce que le genou touche le sol sans bruit. Frappes techniques, sans puissance. Au sol : crevette et relevé technique tous les jours.",
      "Focus: MMA stance, level changes and sprawl. Drill the double-leg entry slowly until the knee touches the floor silently. Technical strikes, no power. On the ground: hip escape and technical stand-up every day.",
      "Objetivo: guardia de MMA, cambios de nivel y sprawl. Entrada en double leg despacio. En el suelo, crevette y levantamiento técnico a diario.",
      "Objetivo: guarda de MMA, mudanças de nível e sprawl. Entrada de double leg devagar. No solo, fuga de quadril e levantada técnica todo dia.",
      "Цель: стойка ММА, смены уровня и спрол. Проход в ноги медленно. В партере ежедневно: выход бёдрами и технический подъём.",
      "目标：综合格斗站姿、换水平与下压防摔。慢速练抱双腿。地面每日练髋部逃脱和技术起身。",
    ),
    l(
      "Objectif : lier frappe et lutte (1-2 puis entrée, feinte de lutte puis crochet). Au sac au sol : ground and pound en changeant de position toutes les 20 secondes. Avec un partenaire : pummeling 3 minutes, sans projection.",
      "Focus: linking striking and wrestling (1-2 then shoot, wrestling feint then hook). Bag on the floor: ground and pound, changing position every 20 seconds. With a partner: 3 minutes of pummeling, no takedowns.",
      "Objetivo: unir golpeo y lucha (1-2 y entrada, finta de lucha y gancho). Ground and pound cambiando de posición cada 20 s.",
      "Objetivo: ligar trocação e luta (1-2 e entrada, finta de luta e gancho). Ground and pound mudando de posição a cada 20 s.",
      "Цель: связка ударов и борьбы (1-2 и проход, финт борьбы и хук). Граунд-энд-паунд со сменой позиции каждые 20 с.",
      "目标：打摔衔接（1-2 后抱摔、假摔后勾拳）。地面砸击每 20 秒换位。",
    ),
    l(
      "Objectif : défense de la lutte et travail contre le mur (sprawl, poussée de hanches, sortie). Chaque frappe imaginaire est suivie d'un pas hors de la ligne. Sparring léger debout puis lutte à 50 %, 3 rounds, casque et protège-dents.",
      "Focus: takedown defence and wall work (sprawl, hip drive, escape). Every imaginary strike is followed by a step off the line. Light standing sparring then 50% wrestling, 3 rounds, headgear and mouthguard.",
      "Objetivo: defensa de derribos y trabajo contra la pared. Sparring ligero de pie y lucha al 50 %, 3 asaltos.",
      "Objetivo: defesa de quedas e trabalho na parede. Sparring leve em pé e luta a 50 %, 3 rounds.",
      "Цель: защита от прохода в ноги и работа у стены. Лёгкий спарринг в стойке и борьба на 50 %, 3 раунда.",
      "目标：防摔与靠墙训练。轻量站立对练加五成力摔跤，3 回合。",
    ),
    l(
      "Semaine de pic : rounds MMA de 5 minutes (frappe, entrée, sol, relevé) à intensité de combat, 3 rounds minimum. Sparring à intensité modérée avec toutes les phases. Récupération : 8 h de sommeil, semaine suivante allégée.",
      "Peak week: 5-minute MMA rounds (striking, shot, ground, stand-up) at fight intensity, at least 3 rounds. Moderate-intensity sparring across all phases. Recovery: 8 hours of sleep, lighter week to follow.",
      "Semana pico: asaltos de MMA de 5 minutos a intensidad de combate, mínimo 3. Duerme 8 horas.",
      "Semana de pico: rounds de MMA de 5 minutos em intensidade de luta, mínimo 3. Durma 8 horas.",
      "Пиковая неделя: 5-минутные раунды ММА в боевом темпе, минимум 3. Сон 8 часов.",
      "峰值周：5 分钟综合格斗回合实战强度，至少 3 个。睡足 8 小时。",
    ),
  ],
  grappling: [
    l(
      "Objectif : mobilité au sol (crevette, pont, relevé technique, roulade Granby) et rétention de garde. Faites les mouvements au sol chaque jour, 5 minutes, même hors séance. Force : tirage et grip légers, technique parfaite.",
      "Focus: ground mobility (hip escape, bridge, technical stand-up, Granby roll) and guard retention. Do the ground movements every day, 5 minutes, even outside sessions. Strength: light pulling and grip work, perfect technique.",
      "Objetivo: movilidad en el suelo (crevette, puente, levantamiento técnico, Granby) y retención de guardia, 5 minutos diarios.",
      "Objetivo: mobilidade de solo (fuga de quadril, ponte, levantada técnica, Granby) e retenção de guarda, 5 minutos por dia.",
      "Цель: подвижность в партере (выход бёдрами, мост, технический подъём, Гранби) и удержание гарда, 5 минут ежедневно.",
      "目标：地面移动（髋部逃脱、桥、技术起身、格兰比滚翻）与防守保持，每天 5 分钟。",
    ),
    l(
      "Objectif : passages de garde (knee slide, toreando) et balayages. Répétez chaque passage 10 fois par côté lentement, puis 10 fois vite. Avec un partenaire : rouler 3 rounds de 5 minutes en partant de la garde fermée, sans soumission.",
      "Focus: guard passes (knee slide, toreando) and sweeps. Drill each pass 10 times per side slowly, then 10 times fast. With a partner: roll 3 rounds of 5 minutes starting from closed guard, no submissions.",
      "Objetivo: pases de guardia (knee slide, toreando) y barridos. Con compañero: 3 rounds de 5 minutos desde guardia cerrada, sin sumisiones.",
      "Objetivo: passagens de guarda (knee slide, toreando) e raspagens. Com parceiro: 3 rounds de 5 minutos da guarda fechada, sem finalização.",
      "Цель: проходы гарда (knee slide, тореандо) и свипы. С партнёром: 3 раунда по 5 минут из закрытого гарда, без болевых.",
      "目标：过腿（膝切、斗牛）与扫技。搭档练习：从封闭防守开始 3 个 5 分钟回合，不做降服。",
    ),
    l(
      "Objectif : sorties (contrôle latéral, montée) et soumissions depuis la garde (clé de bras, triangle). Tapez tôt, jamais de blocage sur une articulation. Sparring positionnel : partez des mauvaises positions et sortez, 6 rounds de 3 minutes.",
      "Focus: escapes (side control, mount) and submissions from guard (armbar, triangle). Tap early, never lock a joint hard. Positional sparring: start in bad positions and escape, 6 rounds of 3 minutes.",
      "Objetivo: escapes (control lateral, montada) y sumisiones desde la guardia. Sparring posicional: 6 rounds de 3 minutos.",
      "Objetivo: escapes (cem quilos, montada) e finalizações da guarda. Sparring posicional: 6 rounds de 3 minutos.",
      "Цель: выходы (боковое удержание, маунт) и болевые из гарда. Позиционный спарринг: 6 раундов по 3 минуты.",
      "目标：逃脱（侧控、骑乘）与防守位降服。位置对练：6 个 3 分钟回合。",
    ),
    l(
      "Semaine de pic : rounds de lutte à intensité de compétition, 5 rounds de 5 minutes, repos 1 minute. Force : charges lourdes sur le tirage. Récupération : étirements des hanches et du cou chaque soir, 8 h de sommeil, semaine suivante allégée.",
      "Peak week: rolling at competition intensity, 5 rounds of 5 minutes, 1 minute rest. Strength: heavy pulling. Recovery: hip and neck stretches every evening, 8 hours of sleep, lighter week to follow.",
      "Semana pico: rounds a intensidad de competición, 5 de 5 minutos con 1 minuto de descanso. Estira caderas y cuello cada noche.",
      "Semana de pico: rounds em intensidade de competição, 5 de 5 minutos com 1 minuto de descanso. Alongue quadris e pescoço todas as noites.",
      "Пиковая неделя: раунды в соревновательном темпе, 5 по 5 минут с отдыхом 1 минута. Растяжка бёдер и шеи каждый вечер.",
      "峰值周：比赛强度回合，5 个 5 分钟，休息 1 分钟。每晚拉伸髋部和颈部。",
    ),
  ],
};
