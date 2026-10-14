/**
 * "android_page" texts: saha-fit.com/android, the download page of the Android app (rendered on the server). The
 * buttons quoted in the install steps are the ones Chrome and Android show in this language.
 */
export const androidPageFr = {
  meta_title: "Télécharger l'app Android",
  meta_description:
    "Télécharge l'app Android SahaFit sur saha-fit.com : le GPS enregistre ta course écran éteint, avec les notifications et une voix naturelle. Même compte que sur le site.",
  eyebrow: "SahaFit pour Android",
  title: "L'app Android, GPS même écran éteint",
  subtitle: "Télécharge l'app directement sur saha-fit.com. Ton compte, ton abonnement et ton historique sont les mêmes que sur le site.",
  download_button: "Télécharger l'app",
  download_details: "Version {version} · {size} · {date}",
  download_note: "Fichier APK signé par SahaFit et hébergé par saha-fit.com : l'app n'est pas sur Google Play.",
  signature_title: "Empreintes SHA-256",
  signature_text: "Chaque version est signée avec la même clé SahaFit. Pour vérifier un fichier, compare ces empreintes.",
  certificate_label: "Certificat de signature",
  file_label: "Fichier APK",
  soon_title: "Bientôt disponible",
  soon_text: "L'app Android arrive très bientôt sur cette page.",
  soon_web_app: "En attendant, installe l'app web depuis Chrome : menu ⋮ > « Installer l'application ».",
  iphone_note: "Sur iPhone, l'app SahaFit arrive sur l'App Store.",
  desktop_note: "Sur ordinateur ? Ouvre saha-fit.com/android sur ton téléphone Android pour installer l'app.",
  why_title: "Pourquoi l'app ?",
  why_gps_title: "GPS écran éteint",
  why_gps_text: "Ta course est enregistrée écran verrouillé, téléphone dans la poche. Dans Chrome, le GPS s'arrête dès que l'écran s'éteint.",
  why_notifications_title: "Notifications",
  why_notifications_text: "Rappels, messages de ton coach et nouveautés arrivent directement sur ton téléphone.",
  why_voice_title: "Voix naturelle",
  why_voice_text: "Les annonces de la course, du HIIT et des rounds avec la voix la plus naturelle de ton téléphone.",
  why_account_title: "Le même compte",
  why_account_text: "Connecte-toi comme sur le site : ton abonnement, ton historique et tes programmes sont déjà là.",
  install_title: "Installer l'app",
  install_intro: "Ce que tu vois dans Chrome sur Android, étape par étape.",
  step_download_title: "Télécharge le fichier",
  step_download_text:
    "Touche « Télécharger l'app ». Chrome prévient que ce type de fichier peut être dangereux : touche « Télécharger quand même ».",
  step_open_title: "Ouvre le fichier",
  step_open_text: "À la fin du téléchargement, touche « Ouvrir ». Le fichier est aussi dans les téléchargements de Chrome.",
  step_allow_title: "Autorise Chrome",
  step_allow_text:
    "La première fois, Android bloque l'installation : touche « Paramètres », active « Autoriser cette source » sur l'écran « Installer des applis inconnues », reviens en arrière puis touche « Installer ».",
  step_protect_title: "Google Play Protect",
  step_protect_text:
    "Si Play Protect affiche un avertissement, touche « Plus de détails » puis « Installer quand même ». S'il propose « Analyser l'appli », accepte : l'installation continue après l'analyse.",
  step_signin_title: "Ouvre SahaFit",
  step_signin_text: "Touche « Ouvrir » et connecte-toi avec le même compte que sur le site : ton abonnement et ton historique te suivent.",
  play_copy_note:
    "Tu avais l'app de Google Play ? Désinstalle-la d'abord, sinon Android affiche « Application non installée ». Tu ne perds rien : tout est sur ton compte.",
  samsung_title: "Sur un téléphone Samsung",
  samsung_blocker_title: "Bloqueur automatique (Auto Blocker)",
  samsung_text:
    "Sur beaucoup de Samsung récents, le « Bloqueur automatique » est activé d'origine. Cette protection de Samsung n'autorise que les applis du Galaxy Store et de Google Play : tant qu'elle est activée, l'installation et les mises à jour de SahaFit depuis ce site sont bloquées, et « Autoriser cette source » reste grisé.",
  samsung_setting_text:
    "Pour le régler : Paramètres > Sécurité et confidentialité > Bloqueur automatique. Si l'appli est de confiance, Samsung indique de le désactiver le temps de l'installation, puis de réessayer.",
  samsung_choice_text:
    "C'est ton choix : cette protection bloque aussi les applis malveillantes. Si tu la réactives ensuite, il faudra refaire la même chose à chaque mise à jour de SahaFit.",
  after_title: "Après l'installation",
  after_intro: "Deux réglages pour qu'Android n'arrête jamais une course en cours.",
  after_battery_title: "Batterie « Non restreinte »",
  after_battery_text: "Paramètres > Applications > SahaFit > Batterie > « Non restreinte ».",
  after_samsung_text:
    "Sur Samsung, ajoute aussi SahaFit dans Paramètres > Batterie > Limites d'utilisation en arrière-plan > « Applications jamais mises en veille ».",
  after_location_title: "Position et notifications",
  after_location_text:
    "Quand SahaFit demande ta position, choisis « Lorsque vous utilisez l'appli ». Autorise aussi les notifications : la course en cours s'y affiche et continue écran verrouillé. Autorise enfin « Activité physique » : le podomètre du téléphone compte alors tes pas, même écran verrouillé.",
  updates_title: "Mises à jour",
  updates_text:
    "Quand une nouvelle version sort, l'app affiche un message. Touche « Mettre à jour », ouvre le fichier téléchargé puis touche « Mettre à jour » : tes données restent.",
  unavailable_title: "Téléchargement momentanément indisponible",
  unavailable_text: "Le site n'arrive pas à lire la dernière version pour l'instant. Réessaie dans une minute.",
  retry_button: "Réessayer",
} as const;

export type AndroidPageTexts = Record<keyof typeof androidPageFr, string>;
