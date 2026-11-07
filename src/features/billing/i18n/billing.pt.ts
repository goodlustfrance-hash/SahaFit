/**
 * "billing" namespace, European Portuguese (formal register, like the rest of the Portuguese app): offers page, locks on
 * the Premium features, "My subscription".
 */
export const billingPt = {
  meta_title: "Subscrições SahaFit: Premium e planos para treinadores",
  meta_description:
    "SahaFit Premium: todos os programas de todos os níveis, corrida com GPS, rounds guiados, pulso pela câmara, Coach IA e Chef IA todos os meses. Planos para treinadores de 5 alunos a ilimitados. Teste gratuito, sem fidelização.",
  page_title: "Escolha o seu plano",
  page_subtitle: "Treine sem limites ou faça crescer a sua atividade de treinador com a sua própria marca.",
  tab_athlete: "Desportista",
  tab_coach: "Treinador",
  monthly: "Mensal",
  yearly: "Anual",
  yearly_saving: "-{percent}%",
  per_month: "/ mês",
  per_year: "/ ano",
  equivalent: "ou seja, {price} / mês",
  trial: "{days} dias grátis",
  trial_24h: "24 h grátis",
  no_commitment: "Sem fidelização",
  popular: "O mais escolhido",
  plans: {
    free: { name: "Gratuito", tagline: "Para descobrir o SahaFit" },
    premium: { name: "Premium", tagline: "Para ir mais longe, em todos os níveis" },
    coach_starter: { name: "Coach Starter", tagline: "Para lançar a sua atividade", students: "Até 5 alunos" },
    coach_pro: { name: "Coach Pro", tagline: "Para treinadores de ginásio", students: "Até 30 alunos" },
    coach_elite: { name: "Coach Elite", tagline: "Clubes, ginásios e influenciadores", students: "Alunos ilimitados" },
    premium_monthly: "Premium mensal",
    premium_yearly: "Premium anual",
  },
  features: {
    free_workout: "Treino à medida e registo das suas séries",
    free_timers: "Temporizadores Tabata, HIIT e de rounds",
    free_calculators: "Calculadoras: IMC, calorias, 1RM, zonas cardíacas",
    free_beginner: "Programas de nível Principiante: fitness, Pilates e combate",
    free_videos: "Sessões em vídeo para acompanhar, todos os níveis",
    free_ai: "2 análises de fotografias com IA e 20 mensagens ao coach IA oferecidas",
    premium_levels: "Todos os programas, todos os níveis: fitness, Pilates, boxe, MMA, muay thai, grappling",
    premium_gps: "Corrida com GPS: percurso, ritmo, passos e calorias",
    premium_rounds: "Rounds guiados no saco e em shadow boxing, todos os níveis",
    premium_fridge: "Chef IA: 30 análises de fotografias ou menus por mês (receitas e macros)",
    premium_heart: "Pulso medido com a câmara do telemóvel",
    premium_ai: "Coach IA: 100 mensagens por mês",
    coach_premium: "Premium incluído para si",
    coach_logo: "O seu logótipo nos seus programas e e-mails",
    coach_programs: "Programas personalizados enviados aos seus alunos",
    coach_alerts: "Alertas do coach IA sobre os seus alunos (dores, motivação)",
    coach_discount: "-20% no Premium para os seus alunos",
  },
  cta_trial: "Experimentar {days} dias grátis",
  cta_trial_24h: "Experimentar 24 h grátis",
  cta_subscribe: "Subscrever",
  cta_current: "O seu plano atual",
  cta_change: "Mudar de plano",
  cta_signup: "Criar a minha conta para começar",
  cta_free: "Começar gratuitamente",
  consent_terms: "Aceito as {link} do SahaFit.",
  consent_terms_link: "condições gerais de venda",
  consent_withdrawal: "Peço o acesso imediato e renuncio ao meu direito de livre resolução de 14 dias.",
  consent_required: "Assinale as duas caixas para continuar.",
  payments_off: "O pagamento online fica disponível muito em breve.",
  error_checkout: "Não foi possível iniciar o pagamento. Tente novamente dentro de momentos.",
  redirecting: "A redirecionar para o pagamento seguro…",
  secure: "Pagamento seguro com Stripe (cartão, Apple Pay, Google Pay). Cancele a qualquer momento em poucos cliques. Impostos incluídos.",
  student_discount: "O seu treinador oferece-lhe -{percent}% no Premium: o desconto é aplicado no pagamento.",
  current: {
    title: "A minha subscrição",
    free: "Está a utilizar a versão gratuita do SahaFit.",
    plan: "Plano: {plan}",
    trial_until: "Teste gratuito até {date}",
    renews: "Renovação a {date}",
    ends: "A sua subscrição termina a {date}",
    past_due: "O último pagamento falhou: atualize o seu cartão para manter o acesso.",
    grant: "Acesso Premium oferecido pelo SahaFit",
    grant_until: "Acesso Premium oferecido até {date}",
    admin: "Conta de administrador: está tudo desbloqueado.",
    manage: "Gerir a minha subscrição",
    manage_hint: "Mudar de plano ou de cartão, faturas, cancelamento.",
    see_offers: "Ver os planos",
    students: "Alunos: {used} / {max}",
    students_unlimited: "Alunos: {used} (ilimitado)",
  },
  success: {
    title: "Boas-vindas ao SahaFit {plan}!",
    text: "O seu acesso está ativo. A Stripe envia-lhe o recibo por e-mail.",
    pending: "Pagamento recebido: o seu acesso fica ativo dentro de segundos. Recarregue a página, se necessário.",
  },
  cancelled: "Pagamento cancelado: não foi cobrado nada.",
  faq_title: "Perguntas frequentes",
  faq: {
    cancel_q: "Posso cancelar quando quiser?",
    cancel_a: "Sim, em poucos cliques a partir de «Gerir a minha subscrição». Mantém o acesso até ao fim do período pago.",
    cancel_a_ios:
      "Sim, a qualquer momento: toque em «{manage}» em «{section}», ou abra as definições da sua Conta Apple e depois Subscrições. Cancele pelo menos 24 horas antes da renovação. Mantém o acesso até ao fim do período pago.",
    trial_q: "Como funciona o teste gratuito?",
    trial_a: "Não paga nada durante o teste. Se cancelar antes do fim, não é cobrado nada. Um único teste por conta.",
    trial_a_ios:
      "Quando é indicado um teste gratuito por baixo do botão, não paga nada durante o teste. Se cancelar pelo menos 24 horas antes do fim, não é cobrado nada. Um único teste por Conta Apple.",
    coach_q: "O que acontece quando atinjo o limite de alunos?",
    coach_a: "Os seus alunos atuais mantêm os respetivos programas. Para adicionar mais, passe para o plano seguinte com um clique.",
    student_q: "Sou aluno de um treinador, tenho desconto?",
    student_a: "Sim: se o seu treinador tiver o plano Pro ou Elite, tem -20% no Premium, aplicado automaticamente no pagamento.",
  },
  lock: {
    badge: "Premium",
    cta: "Desbloquear com o Premium",
    cta_coach: "Ver os planos para treinadores",
    close: "Fechar",
    gps: {
      title: "A corrida com GPS é exclusiva do Premium",
      text: "Percurso no mapa, ritmo, passos, calorias e histórico completo estão incluídos no Premium.",
    },
    heart_live: {
      title: "A medição pela câmara é exclusiva do Premium",
      text: "Na versão gratuita, toque ao ritmo do pulso ou introduza-o. O Premium mede o seu coração com a câmara.",
    },
    bag_levels: {
      title: "Níveis intermédio e avançado: Premium",
      text: "O nível Principiante é gratuito. O Premium desbloqueia todas as combinações guiadas no saco e em shadow boxing.",
    },
    programs: {
      title: "Este programa é exclusivo do Premium",
      text: "Os programas de nível Principiante são gratuitos. O Premium desbloqueia todos os programas de fitness, de Pilates e de combate.",
    },
    fridge: {
      title: "Já usou as suas análises oferecidas",
      text: "Com o Premium: 30 análises de fotografias ou menus por mês, com receitas e macros. Depois, os seus créditos IA assumem.",
    },
    coach: {
      title: "Escolha o seu plano de treinador",
      text: "O seu logótipo, o envio de programas aos seus alunos e os alertas do coach IA estão incluídos nos planos para treinadores.",
    },
    coach_seats: {
      title: "Limite de alunos atingido",
      text: "O seu plano inclui {max} alunos. Passe para o plano seguinte para acompanhar mais alunos.",
    },
    coach_full: "Este treinador atingiu o limite de alunos do respetivo plano. Peça-lhe que passe para o plano seguinte.",
  },
  terms: {
    title: "Condições gerais de venda",
    updated: "Última atualização: 12 de outubro de 2026",
    seller:
      "As subscrições SahaFit são vendidas pela Software4u LLC, editora do SahaFit (saha-fit.com). Contacto: através do formulário de contacto da aplicação.",
    offers:
      "Ofertas: SahaFit Premium (mensal ou anual) e planos Coach Starter, Pro e Elite (mensais). O conteúdo de cada oferta está descrito na página das subscrições. Os preços incluem impostos.",
    payment:
      "Pagamento em saha-fit.com e na aplicação Android: por cartão, Apple Pay ou Google Pay, através da Stripe. O SahaFit nunca vê nem guarda os dados do seu cartão. A subscrição é paga antecipadamente para cada período.",
    store:
      "Subscrições feitas na aplicação para iPhone: são pagas como compras integradas, através da App Store e do método de pagamento da sua Conta Apple, ao preço indicado na aplicação (impostos incluídos). Renovam-se e cancelam-se nas definições de subscrições da sua Conta Apple ou em «A minha subscrição» na aplicação; o acesso mantém-se até ao fim do período pago. Os reembolsos e o direito de livre resolução destas compras seguem as condições da App Store. A aplicação Android usa o mesmo pagamento que o site.",
    renewal:
      "Duração e renovação: a subscrição renova-se automaticamente no fim de cada período (mês ou ano) até ser cancelada. É enviado um lembrete antes da renovação anual.",
    trial:
      "Teste gratuito: quando uma oferta inclui um teste gratuito, a sua duração (de 24 horas a 7 dias) é indicada na página de assinaturas e antes do pagamento. Só é concedido uma vez por conta. Sem cancelamento antes do fim do teste, o primeiro período é cobrado.",
    cancel:
      "Cancelamento: a qualquer momento, em poucos cliques, a partir de «Gerir a minha subscrição». O acesso mantém-se até ao fim do período já pago; um período iniciado não é reembolsado proporcionalmente.",
    withdrawal:
      "Direito de livre resolução: o acesso aos conteúdos digitais começa no momento do pagamento. Ao assinalar a caixa apresentada antes do pagamento, pede este acesso imediato e renuncia expressamente ao seu direito de livre resolução de 14 dias (artigo L221-28 do Código do Consumo francês).",
    student:
      "Desconto para alunos: o aluno de um treinador com o plano Pro ou Elite beneficia de 20% de desconto no Premium, aplicado no pagamento, durante toda a vigência da sua subscrição.",
    coach:
      "Planos para treinadores: cada plano fixa um número máximo de alunos (5, 30 ou ilimitado). Um aluno é contabilizado a partir do momento em que segue um dos programas do treinador ou em que lhe é enviado um convite.",
    credits:
      "Créditos IA: podem ser comprados pacotes de 100, 300 ou 1000 créditos com pagamento único, sem subscrição, em saha-fit.com e na aplicação Android, ou na aplicação para iPhone (compra integrada, nas condições da App Store). São usados depois de esgotadas as mensagens e utilizações oferecidas com a conta (ou as quotas mensais com Premium): 1 crédito por mensagem ao Coach IA, 5 créditos por análise de foto ou menu do Chef IA. Um crédito usado num pedido que falha é devolvido automaticamente. Os créditos não expiram, não são reembolsáveis (salvo obrigação legal) nem convertíveis em dinheiro, e são eliminados com a conta. A renúncia ao direito de livre resolução descrita acima aplica-se também à sua compra no site e na aplicação Android.",
    credits_web:
      "Créditos IA: podem ser comprados pacotes de 100, 300 ou 1000 créditos com pagamento único, sem subscrição, em saha-fit.com e na aplicação Android. São usados depois de esgotadas as mensagens e utilizações oferecidas com a conta (ou as quotas mensais com Premium): 1 crédito por mensagem ao Coach IA, 5 créditos por análise de foto ou menu do Chef IA. Um crédito usado num pedido que falha é devolvido automaticamente. Os créditos não expiram, não são reembolsáveis (salvo obrigação legal) nem convertíveis em dinheiro, e são eliminados com a conta. A renúncia ao direito de livre resolução descrita acima aplica-se também à sua compra no site e na aplicação Android.",
    changes:
      "Alteração de preços: um novo preço nunca se aplica a uma subscrição em curso sem ter sido anunciado por e-mail com pelo menos 30 dias de antecedência, com a possibilidade de cancelar.",
    law: "Lei aplicável: estas condições estão sujeitas à lei francesa para os consumidores residentes em França. Em caso de litígio, pode recorrer gratuitamente a um mediador de consumo.",
  },
  /** Terms of sale in the iPhone app: purchases through the App Store only ({store}), nothing about the website's payment. */
  terms_store: {
    /** The store's name inside a sentence (with its article where the language needs one) */
    store_ios: "App Store",
    seller:
      "Na aplicação, as subscrições SahaFit e os créditos IA são propostos pela Software4u LLC, editora do SahaFit, e vendidos através da loja {store}, que recebe o pagamento. Contacto: através do formulário de contacto da aplicação.",
    offers:
      "Ofertas: SahaFit Premium (mensal ou anual), planos Coach Starter, Pro e Elite (mensais) e pacotes de créditos IA. O conteúdo de cada oferta, o seu preço e o seu período são indicados na aplicação antes da compra. Os preços são fixados pela loja {store} na moeda do seu país.",
    payment:
      "Pagamento: cada compra na aplicação é uma compra integrada. A loja {store} cobra-a no método de pagamento da sua conta quando confirma a compra, ou no fim do teste gratuito. O SahaFit nunca vê os seus dados de pagamento.",
    account:
      "A sua conta SahaFit: as compras pertencem à conta SahaFit com sessão iniciada no momento da compra, em cada telemóvel onde iniciar sessão nela. O botão «{restore}» da página das subscrições recupera-as depois de uma reinstalação ou num telemóvel novo.",
    renewal_ios:
      "Duração e renovação: a subscrição renova-se automaticamente no fim de cada período (mês ou ano), salvo se for cancelada pelo menos 24 horas antes do fim do período. A renovação é cobrada nas 24 horas anteriores ao fim do período.",
    trial_ios:
      "Teste gratuito: quando a sua Conta Apple pode beneficiar dele, a aplicação indica a sua duração e o preço cobrado depois, antes da compra. A Apple concede-o uma única vez por Conta Apple. Sem cancelamento pelo menos 24 horas antes do fim do teste, o primeiro período é cobrado.",
    cancel_ios:
      "Cancelamento: a qualquer momento nas definições da sua Conta Apple (Subscrições), ou com «{manage}» na página das subscrições. O acesso mantém-se até ao fim do período já pago.",
    refunds: "Reembolsos e direito de livre resolução: as compras integradas seguem as condições da loja {store}, onde se pedem os reembolsos.",
    credits:
      "Créditos IA: os pacotes de 100, 300 ou 1000 créditos compram-se na aplicação com uma compra integrada única, sem subscrição. São usados depois de esgotadas as mensagens e utilizações oferecidas com a conta (ou as quotas mensais com Premium): 1 crédito por mensagem ao Coach IA, 5 créditos por análise de foto ou menu do Chef IA. Um crédito usado num pedido que falha é devolvido automaticamente. Os créditos não expiram, não são convertíveis em dinheiro e são eliminados com a conta.",
    changes:
      "Alteração de preços: a loja {store} avisa-o antes de um novo preço se aplicar a uma subscrição em curso e, quando as suas regras o exigem, pede o seu consentimento.",
  },
  /** iPhone app (App Store, through RevenueCat): purchases through the store, {store} is its name. */
  store: {
    loading: "A carregar as ofertas da loja {store}…",
    unavailable: "As ofertas da loja {store} não estão disponíveis de momento. Tente mais tarde.",
    error: "A compra não foi concluída. Tente de novo.",
    pending: "Compra à espera de confirmação da loja {store}: o seu acesso abre assim que for confirmada.",
    success: "Feito: a sua assinatura está ativa.",
    restore: "Restaurar as minhas compras",
    restored: "Compras restauradas.",
    nothing_to_restore: "Nenhuma assinatura SahaFit encontrada nesta conta {store}.",
    manage: "Gerir na loja {store}",
    managed_in_store: "Gerida na loja {store}",
    managed_elsewhere: "Esta subscrição não foi feita nesta aplicação: gere-se onde a fez.",
    secure: "Pagamento seguro pela loja {store}. Pode cancelar a qualquer momento na loja {store}.",
    terms: "Ao subscrever, aceita as {link}.",
    /** Under each purchase button: the trial (when the store account can get it), then the price and its period */
    price_after_trial: "{trial}, depois {price} {period}",
    price: "{price} {period}",
    /** App Store: Apple asks for the 24-hour notice and where to cancel */
    renewal_ios: "Renova-se automaticamente, salvo se a cancelar pelo menos 24 horas antes do fim do período, nas definições da sua Conta Apple.",
  },
  /** Android app: Stripe's pages open in a browser tab, then the member comes back into the app */
  app_payment: {
    tab_hint: "O pagamento abre-se no seu navegador e, depois, volta à aplicação.",
    refreshing: "De volta à aplicação: a atualizar…",
  },
  /** The page at the end of that tab (no session there): how it went, and the way back into the app */
  app_return: {
    success_title: "Pagamento confirmado",
    checkout_text: "A sua subscrição está a ser ativada. Volte à aplicação SahaFit para a aproveitar.",
    credits_text: "Os seus créditos IA estão a chegar à sua conta. Volte à aplicação SahaFit para os usar.",
    cancel_title: "Pagamento cancelado",
    cancel_text: "Não foi cobrado nada. Pode voltar à aplicação SahaFit.",
    back_title: "Voltar ao SahaFit",
    portal_text: "As alterações da sua subscrição aparecem na aplicação SahaFit dentro de alguns segundos.",
    button: "Voltar à aplicação SahaFit",
    close_hint: "A aplicação não abre? Basta fechar este separador.",
  },
} as const;
