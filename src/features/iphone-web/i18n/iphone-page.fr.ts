/**
 * "iphone_page" texts: saha-fit.com/iphone, SahaFit in Safari on an iPhone, added to the home screen (rendered on the
 * server, never in the iPhone app). The buttons quoted in the steps are the ones Safari and iOS show in this language.
 */
export const iphonePageFr = {
  meta_title: "SahaFit sur iPhone",
  meta_description:
    "Utilise SahaFit sur iPhone sans l'App Store : ajoute saha-fit.com à ton écran d'accueil depuis Safari. Mêmes séances, même compte, abonnement sur le site.",
  eyebrow: "SahaFit sur iPhone",
  title: "SahaFit sur ton iPhone, en 4 étapes",
  subtitle:
    "Pas besoin de l'App Store : ajoute SahaFit à ton écran d'accueil depuis Safari. Il s'ouvre en plein écran, comme une app : connecte-toi si SahaFit te le demande et tu retrouves ton compte, ton abonnement et ton historique.",
  installed_title: "C'est fait !",
  installed_text: "Tu utilises SahaFit depuis ton écran d'accueil. Ouvre-le toujours depuis son icône.",
  open_button: "Ouvrir SahaFit",
  other_browser_title: "Ouvre cette page dans Safari",
  other_browser_text:
    "Ce navigateur ne propose pas toujours l'ajout à l'écran d'accueil. Dans une app comme Instagram ou Facebook, touche le menu (⋯) puis l'option qui ouvre la page dans Safari ou dans le navigateur. Sinon, copie le lien et colle-le dans Safari.",
  copy_button: "Copier le lien",
  copied: "Lien copié !",
  desktop_note: "Sur ordinateur ? Ouvre saha-fit.com/iphone sur ton iPhone, dans Safari.",
  android_note: "Sur Android, installe plutôt l'app SahaFit pour Android : son GPS continue écran éteint.",
  android_link: "Télécharger l'app Android",
  steps_title: "Ajouter SahaFit à l'écran d'accueil",
  steps_intro: "Ce que tu vois dans Safari sur iPhone, étape par étape.",
  step_open_title: "Ouvre saha-fit.com dans Safari",
  step_open_text: "Safari, c'est le navigateur de l'iPhone : l'icône de la boussole bleue.",
  step_share_title: "Touche « Partager »",
  step_share_text:
    "Le bouton en forme de carré avec une flèche vers le haut. Il est dans la barre de Safari, en bas ou en haut de l'écran, ou dans son menu (⋯).",
  step_add_title: "Choisis « Sur l'écran d'accueil »",
  step_add_text:
    "Si tu ne le vois pas, fais défiler la liste ou touche le bouton qui affiche plus d'options. Si l'iPhone propose de l'ouvrir comme une app web, laisse l'option activée.",
  step_confirm_title: "Touche « Ajouter »",
  step_confirm_text:
    "L'icône SahaFit apparaît sur ton écran d'accueil. Ouvre SahaFit depuis cette icône : il s'affiche en plein écran, comme une app. Connecte-toi une fois si besoin.",
  what_title: "Ce que tu as sur iPhone",
  what_sessions_title: "Toutes tes séances",
  what_sessions_text:
    "Musculation, HIIT et Tabata, Pilates, sports de combat et vidéos guidées. Annonces à la voix en HIIT, en course et dans les rounds guidés.",
  what_ai_title: "Coach IA et Chef IA",
  what_ai_text: "Pose tes questions au Coach IA, prends ton plat en photo avec le Chef IA pour estimer ses calories.",
  what_account_title: "Le même compte partout",
  what_account_text: "Sur iPhone, Android ou ordinateur : ton abonnement, ton historique et tes programmes te suivent.",
  what_premium_title: "Premium et formules Coach",
  what_premium_text: "Abonne-toi sur le site, avec un paiement sécurisé : tout se débloque aussi sur ton iPhone.",
  run_title: "Pour la course",
  run_text:
    "Dans Safari, le GPS s'arrête quand l'écran se verrouille : garde l'écran allumé pendant ta course. SahaFit le garde allumé tout seul quand l'iPhone le permet.",
  start_button: "Créer mon compte gratuit",
  plans_button: "Voir les formules",
  app_store_title: "Et l'app sur l'App Store ?",
  app_store_text: "Elle n'y est pas encore. Dans Safari, tu as déjà les mêmes séances et le même compte.",
} as const;

export type IphonePageTexts = Record<keyof typeof iphonePageFr, string>;
