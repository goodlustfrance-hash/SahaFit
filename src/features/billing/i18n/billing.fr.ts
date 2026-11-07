/** "billing" namespace, French, informal "tu": offers page, locks on the Premium features, "Mon abonnement". */
export const billingFr = {
  meta_title: "Abonnements SahaFit : Premium et formules coach",
  meta_description:
    "SahaFit Premium : tous les programmes à tous les niveaux, course GPS, rounds guidés, pouls par la caméra, Coach IA et Chef IA chaque mois. Formules coach de 5 élèves à illimité. Essai gratuit, sans engagement.",
  page_title: "Choisis ta formule",
  page_subtitle: "Entraîne-toi sans limite, ou fais grandir ton activité de coach avec ta propre marque.",
  tab_athlete: "Sportif",
  tab_coach: "Coach",
  monthly: "Mensuel",
  yearly: "Annuel",
  yearly_saving: "-{percent} %",
  per_month: "/ mois",
  per_year: "/ an",
  equivalent: "soit {price} / mois",
  trial: "{days} jours gratuits",
  trial_24h: "24 h gratuites",
  no_commitment: "Sans engagement",
  popular: "Le plus choisi",
  plans: {
    free: { name: "Gratuit", tagline: "Pour découvrir SahaFit" },
    premium: { name: "Premium", tagline: "Pour aller plus loin, à tous les niveaux" },
    coach_starter: { name: "Coach Starter", tagline: "Pour lancer ton activité", students: "Jusqu'à 5 élèves" },
    coach_pro: { name: "Coach Pro", tagline: "Pour les coachs en salle", students: "Jusqu'à 30 élèves" },
    coach_elite: { name: "Coach Elite", tagline: "Clubs, salles et influenceurs", students: "Élèves illimités" },
    premium_monthly: "Premium mensuel",
    premium_yearly: "Premium annuel",
  },
  features: {
    free_workout: "Séance sur mesure et suivi de tes séries",
    free_timers: "Minuteurs Tabata, HIIT et rounds",
    free_calculators: "Calculateurs : IMC, calories, 1RM, zones cardio",
    free_beginner: "Programmes niveau Débutant : fitness, Pilates et combat",
    free_videos: "Séances vidéo à suivre, tous niveaux",
    free_ai: "2 analyses photo IA et 20 messages au coach IA offerts",
    premium_levels: "Tous les programmes, tous niveaux : fitness, Pilates, boxe, MMA, boxe thaï, grappling",
    premium_gps: "Course à pied avec GPS : parcours, allure, pas et calories",
    premium_rounds: "Rounds guidés au sac et en shadow, tous niveaux",
    premium_fridge: "Chef IA : 30 analyses photo ou menus par mois (recettes et macros)",
    premium_heart: "Mesure du pouls avec la caméra du téléphone",
    premium_ai: "Coach IA : 100 messages par mois",
    coach_premium: "Premium inclus pour toi",
    coach_logo: "Ton logo sur tes programmes et tes e-mails",
    coach_programs: "Programmes personnalisés envoyés à tes élèves",
    coach_alerts: "Alertes du coach IA sur tes élèves (douleurs, motivation)",
    coach_discount: "-20 % sur Premium pour tes élèves",
  },
  cta_trial: "Essayer {days} jours gratuits",
  cta_trial_24h: "Essayer 24 h gratuitement",
  cta_subscribe: "M'abonner",
  cta_current: "Ta formule actuelle",
  cta_change: "Changer de formule",
  cta_signup: "Créer mon compte pour commencer",
  cta_free: "Commencer gratuitement",
  consent_terms: "J'accepte les {link} de SahaFit.",
  consent_terms_link: "conditions générales de vente",
  consent_withdrawal: "Je demande l'accès immédiat et je renonce à mon droit de rétractation de 14 jours.",
  consent_required: "Coche les deux cases pour continuer.",
  payments_off: "Le paiement en ligne ouvre très bientôt.",
  error_checkout: "Le paiement n'a pas pu démarrer. Réessaie dans un instant.",
  redirecting: "Redirection vers le paiement sécurisé…",
  secure: "Paiement sécurisé par Stripe (carte, Apple Pay, Google Pay). Résiliable à tout moment en quelques clics. Prix TTC.",
  student_discount: "Ton coach t'offre -{percent} % sur Premium : la remise s'applique au paiement.",
  current: {
    title: "Mon abonnement",
    free: "Tu utilises la version gratuite de SahaFit.",
    plan: "Formule : {plan}",
    trial_until: "Essai gratuit jusqu'au {date}",
    renews: "Renouvellement le {date}",
    ends: "Ton abonnement se termine le {date}",
    past_due: "Le dernier paiement a échoué : mets à jour ta carte pour garder ton accès.",
    grant: "Accès Premium offert par SahaFit",
    grant_until: "Accès Premium offert jusqu'au {date}",
    admin: "Compte administrateur : tout est débloqué.",
    manage: "Gérer mon abonnement",
    manage_hint: "Changer de formule ou de carte, factures, résiliation.",
    see_offers: "Voir les formules",
    students: "Élèves : {used} / {max}",
    students_unlimited: "Élèves : {used} (illimité)",
  },
  success: {
    title: "Bienvenue dans SahaFit {plan} !",
    text: "Ton accès est actif. Stripe t'envoie ton reçu par e-mail.",
    pending: "Paiement reçu : ton accès s'active dans quelques secondes. Recharge la page si besoin.",
  },
  cancelled: "Paiement annulé : rien n'a été débité.",
  faq_title: "Questions fréquentes",
  faq: {
    cancel_q: "Puis-je résilier quand je veux ?",
    cancel_a: "Oui, en quelques clics depuis « Gérer mon abonnement ». Tu gardes ton accès jusqu'à la fin de la période payée.",
    cancel_a_ios:
      "Oui, à tout moment : touche « {manage} » dans « {section} », ou ouvre les réglages de ton compte Apple, puis Abonnements. Résilie au moins 24 heures avant le renouvellement. Tu gardes ton accès jusqu'à la fin de la période payée.",
    trial_q: "Comment marche l'essai gratuit ?",
    trial_a: "Tu ne paies rien pendant l'essai. Si tu résilies avant la fin, rien n'est débité. Un seul essai par compte.",
    trial_a_ios:
      "Quand un essai gratuit est indiqué sous le bouton, tu ne paies rien pendant l'essai. Si tu résilies au moins 24 heures avant la fin, rien n'est débité. Un seul essai par compte Apple.",
    coach_q: "Que se passe-t-il si j'atteins la limite d'élèves ?",
    coach_a: "Tes élèves actuels gardent leurs programmes. Pour en ajouter d'autres, passe à la formule supérieure en un clic.",
    student_q: "Je suis l'élève d'un coach, ai-je une remise ?",
    student_a: "Oui : si ton coach a la formule Pro ou Elite, tu as -20 % sur Premium, appliqués automatiquement au paiement.",
  },
  lock: {
    badge: "Premium",
    cta: "Débloquer avec Premium",
    cta_coach: "Voir les formules coach",
    close: "Fermer",
    gps: {
      title: "La course avec GPS est réservée à Premium",
      text: "Parcours sur la carte, allure, pas, calories et historique complet sont inclus dans Premium.",
    },
    heart_live: {
      title: "La mesure par la caméra est réservée à Premium",
      text: "En gratuit, compte tes battements au toucher ou saisis ton pouls. Premium mesure ton cœur avec la caméra.",
    },
    bag_levels: {
      title: "Niveaux intermédiaire et avancé : Premium",
      text: "Le niveau Débutant est gratuit. Premium débloque tous les enchaînements guidés au sac et en shadow.",
    },
    programs: {
      title: "Ce programme est réservé à Premium",
      text: "Les programmes Débutant sont gratuits. Premium débloque tous les programmes de fitness, de Pilates et de combat.",
    },
    fridge: {
      title: "Tes analyses offertes sont utilisées",
      text: "Avec Premium : 30 analyses photo ou menus par mois, avec recettes et macros. Ensuite, tes crédits IA prennent le relais.",
    },
    coach: {
      title: "Choisis ta formule coach",
      text: "Ton logo, l'envoi de programmes à tes élèves et les alertes du coach IA font partie des formules coach.",
    },
    coach_seats: {
      title: "Limite d'élèves atteinte",
      text: "Ta formule compte {max} élèves. Passe à la formule supérieure pour en suivre plus.",
    },
    coach_full: "Ce coach a atteint la limite d'élèves de sa formule. Demande-lui de passer à la formule supérieure.",
  },
  terms: {
    title: "Conditions générales de vente",
    updated: "Dernière mise à jour : 12 octobre 2026",
    seller:
      "Les abonnements SahaFit sont vendus par Software4u LLC, éditeur de SahaFit (saha-fit.com). Contact : via le formulaire de contact de l'application.",
    offers:
      "Offres : SahaFit Premium (mensuel ou annuel) et formules Coach Starter, Pro et Elite (mensuelles). Le contenu de chaque offre est décrit sur la page des abonnements. Les prix sont affichés toutes taxes comprises.",
    payment:
      "Paiement sur saha-fit.com et dans l'application Android : par carte bancaire, Apple Pay ou Google Pay, via Stripe. SahaFit ne voit ni ne conserve jamais tes données de carte. L'abonnement est payé à l'avance pour chaque période.",
    store:
      "Abonnements pris dans l'application iPhone : ils sont payés par achat intégré, via l'App Store et le moyen de paiement de ton compte Apple, au prix affiché dans l'application (toutes taxes comprises). Ils se renouvellent et se résilient dans les réglages d'abonnements de ton compte Apple ou depuis « Mon abonnement » dans l'application ; l'accès reste ouvert jusqu'à la fin de la période payée. Les remboursements et le droit de rétractation de ces achats suivent les conditions de l'App Store. L'application Android, elle, utilise le même paiement que le site.",
    renewal:
      "Durée et renouvellement : l'abonnement se renouvelle automatiquement à la fin de chaque période (mois ou année) tant qu'il n'est pas résilié. Un rappel est envoyé avant le renouvellement annuel.",
    trial:
      "Essai gratuit : quand une offre propose un essai gratuit, sa durée (de 24 heures à 7 jours) est indiquée sur la page des abonnements et avant le paiement. Il n'est accordé qu'une fois par compte. Sans résiliation avant la fin de l'essai, la première période est débitée.",
    cancel:
      "Résiliation : à tout moment et en quelques clics depuis « Gérer mon abonnement ». L'accès reste ouvert jusqu'à la fin de la période déjà payée ; aucune période commencée n'est remboursée au prorata.",
    withdrawal:
      "Droit de rétractation : l'accès aux contenus numériques commence dès le paiement. En cochant la case prévue avant le paiement, tu demandes cet accès immédiat et tu renonces expressément à ton droit de rétractation de 14 jours (article L221-28 du Code de la consommation).",
    student:
      "Remise élève : l'élève d'un coach abonné à la formule Pro ou Elite bénéficie de 20 % de remise sur Premium, appliquée au paiement, pour toute la durée de son abonnement.",
    coach:
      "Formules coach : chaque formule fixe un nombre maximal d'élèves suivis (5, 30 ou illimité). Un élève compte dès qu'il suit un programme du coach ou qu'une invitation lui a été envoyée.",
    credits:
      "Crédits IA : des packs de 100, 300 ou 1 000 crédits s'achètent en paiement unique, sans abonnement, sur saha-fit.com et dans l'application Android, ou dans l'application iPhone (achat intégré, aux conditions de l'App Store). Ils servent une fois épuisés les messages et utilisations offerts avec le compte (ou les quotas du mois avec Premium) : 1 crédit par message au Coach IA, 5 crédits par analyse photo ou menu du Chef IA. Un crédit pris pour une demande qui échoue est rendu automatiquement. Les crédits n'expirent pas, ne sont pas remboursables (sauf obligation légale) ni convertibles en argent, et disparaissent avec le compte s'il est supprimé. Le renoncement au droit de rétractation décrit plus haut s'applique aussi à leur achat sur le site et dans l'application Android.",
    credits_web:
      "Crédits IA : des packs de 100, 300 ou 1 000 crédits s'achètent en paiement unique, sans abonnement, sur saha-fit.com et dans l'application Android. Ils servent une fois épuisés les messages et utilisations offerts avec le compte (ou les quotas du mois avec Premium) : 1 crédit par message au Coach IA, 5 crédits par analyse photo ou menu du Chef IA. Un crédit pris pour une demande qui échoue est rendu automatiquement. Les crédits n'expirent pas, ne sont pas remboursables (sauf obligation légale) ni convertibles en argent, et disparaissent avec le compte s'il est supprimé. Le renoncement au droit de rétractation décrit plus haut s'applique aussi à leur achat sur le site et dans l'application Android.",
    changes:
      "Évolution des prix : un changement de prix ne s'applique pas aux abonnements en cours avant d'avoir été annoncé par e-mail au moins 30 jours à l'avance, avec la possibilité de résilier.",
    law: "Droit applicable : ces conditions sont soumises au droit français pour les consommateurs résidant en France. En cas de litige, tu peux recourir gratuitement à un médiateur de la consommation.",
  },
  /** Terms of sale in the iPhone app: purchases through the App Store only ({store}), nothing about the website's payment. */
  terms_store: {
    /** The store's name inside a sentence (with its article where the language needs one) */
    store_ios: "l'App Store",
    seller:
      "Dans l'application, les abonnements SahaFit et les crédits IA sont proposés par Software4u LLC, éditeur de SahaFit, et vendus via {store}, qui encaisse le paiement. Contact : via le formulaire de contact de l'application.",
    offers:
      "Offres : SahaFit Premium (mensuel ou annuel), formules Coach Starter, Pro et Elite (mensuelles) et packs de crédits IA. Le contenu de chaque offre, son prix et sa période sont affichés dans l'application avant l'achat. Les prix sont fixés par {store} dans la devise de ton pays.",
    payment:
      "Paiement : chaque achat dans l'application est un achat intégré. Il est débité par {store} sur le moyen de paiement de ton compte quand tu confirmes l'achat, ou à la fin de l'essai gratuit. SahaFit ne voit jamais tes données de paiement.",
    account:
      "Ton compte SahaFit : les achats appartiennent au compte SahaFit connecté au moment de l'achat, sur chaque téléphone où tu t'y connectes. Le bouton « {restore} » de la page des abonnements les récupère après une réinstallation ou sur un nouveau téléphone.",
    renewal_ios:
      "Durée et renouvellement : l'abonnement se renouvelle automatiquement à la fin de chaque période (mois ou année), sauf s'il est résilié au moins 24 heures avant la fin de la période. Le renouvellement est débité dans les 24 heures qui précèdent la fin de la période.",
    trial_ios:
      "Essai gratuit : quand ton compte Apple peut en bénéficier, l'application affiche sa durée et le prix débité ensuite, avant l'achat. Apple ne l'accorde qu'une fois par compte Apple. Sans résiliation au moins 24 heures avant la fin de l'essai, la première période est débitée.",
    cancel_ios:
      "Résiliation : à tout moment dans les réglages de ton compte Apple (Abonnements), ou avec « {manage} » sur la page des abonnements. L'accès reste ouvert jusqu'à la fin de la période déjà payée.",
    refunds:
      "Remboursements et droit de rétractation : les achats intégrés suivent les conditions de {store}, auprès duquel se demandent les remboursements.",
    credits:
      "Crédits IA : des packs de 100, 300 ou 1 000 crédits s'achètent dans l'application en achat intégré unique, sans abonnement. Ils servent une fois épuisés les messages et utilisations offerts avec le compte (ou les quotas du mois avec Premium) : 1 crédit par message au Coach IA, 5 crédits par analyse photo ou menu du Chef IA. Un crédit pris pour une demande qui échoue est rendu automatiquement. Les crédits n'expirent pas, ne sont pas convertibles en argent et disparaissent avec le compte s'il est supprimé.",
    changes:
      "Évolution des prix : avant qu'un nouveau prix s'applique à un abonnement en cours, tu es prévenu par {store}, qui te demande ton accord quand ses règles l'exigent.",
  },
  /** iPhone app (App Store, through RevenueCat): purchases through the store, {store} is its name. */
  store: {
    loading: "Chargement des offres {store}…",
    unavailable: "Les offres {store} ne sont pas disponibles pour le moment. Réessaie plus tard.",
    error: "L'achat n'a pas abouti. Réessaie.",
    pending: "Achat en attente de validation par {store} : ton accès s'ouvrira dès sa confirmation.",
    success: "C'est fait : ton abonnement est actif.",
    restore: "Restaurer mes achats",
    restored: "Achats restaurés.",
    nothing_to_restore: "Aucun abonnement SahaFit trouvé sur ce compte {store}.",
    manage: "Gérer dans {store}",
    managed_in_store: "Géré dans {store}",
    managed_elsewhere: "Cet abonnement n'a pas été pris dans cette application : il se gère là où tu l'as pris.",
    secure: "Paiement sécurisé par {store}. Résiliable à tout moment dans {store}.",
    terms: "En t'abonnant, tu acceptes les {link}.",
    /** Under each purchase button: the trial (when the store account can get it), then the price and its period */
    price_after_trial: "{trial}, puis {price} {period}",
    price: "{price} {period}",
    /** App Store: Apple asks for the 24-hour notice and where to cancel */
    renewal_ios:
      "Renouvellement automatique, sauf si tu résilies au moins 24 heures avant la fin de la période, dans les réglages de ton compte Apple.",
  },
  /** Android app: Stripe's pages open in a browser tab, then the member comes back into the app */
  app_payment: {
    tab_hint: "Le paiement s'ouvre dans ton navigateur, puis tu reviens dans l'app.",
    refreshing: "De retour dans l'app : mise à jour en cours…",
  },
  /** The page at the end of that tab (no session there): how it went, and the way back into the app */
  app_return: {
    success_title: "Paiement validé",
    checkout_text: "Ton abonnement s'active. Reviens dans l'app SahaFit pour en profiter.",
    credits_text: "Tes crédits IA arrivent sur ton compte. Reviens dans l'app SahaFit pour les utiliser.",
    cancel_title: "Paiement annulé",
    cancel_text: "Rien n'a été débité. Tu peux revenir dans l'app SahaFit.",
    back_title: "Retour à SahaFit",
    portal_text: "Les changements de ton abonnement s'affichent dans l'app SahaFit d'ici quelques secondes.",
    button: "Revenir dans l'app SahaFit",
    close_hint: "L'app ne s'ouvre pas ? Ferme simplement cet onglet.",
  },
} as const;
