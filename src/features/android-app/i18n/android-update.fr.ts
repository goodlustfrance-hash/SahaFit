/**
 * "android_update" texts: what the browser shows about the Android app (the update banner and the blocking card of the
 * app, the installed version on saha-fit.com/android, the recommendation of the share page). Short on purpose: these
 * texts travel with the page, in every language.
 */
export const androidUpdateFr = {
  banner_title: "Nouvelle version de SahaFit",
  banner_text: "La version {version} est prête.",
  update_button: "Mettre à jour",
  later_button: "Plus tard",
  required_title: "Mise à jour nécessaire",
  required_text: "Cette version de SahaFit n'est plus prise en charge. Installe la version {version} pour continuer.",
  install_hint: "Une fois le fichier téléchargé, ouvre-le et touche « Mettre à jour ». Tes données restent.",
  samsung_hint:
    "Sur Samsung, si l'installation est bloquée par le « Bloqueur automatique » : Paramètres > Sécurité et confidentialité > Bloqueur automatique.",
  in_app_title: "Tu utilises déjà l'app",
  installed_version: "Version installée : {version}",
  check_button: "Vérifier les mises à jour",
  checking: "Vérification…",
  up_to_date: "Tu as la dernière version.",
  update_available: "La version {version} est disponible.",
  check_failed: "Vérification impossible. Vérifie ta connexion et réessaie.",
  share_badge: "Recommandé",
  share_title: "L'app Android, GPS écran éteint",
  share_text: "Ta course reste enregistrée écran verrouillé, avec les notifications et la voix naturelle. Même compte que sur le site.",
  share_button: "Télécharger l'app Android",
  share_alternative: "Autre option, sans fichier à télécharger : l'app web. Son GPS ne marche qu'écran allumé.",
  reinstall_title: "Réinstalle SahaFit depuis le site",
  reinstall_text:
    "Cette copie (Google Play ou version de test) ne peut pas installer les mises à jour de saha-fit.com. Désinstalle-la, puis installe l'app depuis saha-fit.com/android : tes courses, ton abonnement et ton historique sont sur ton compte.",
  reinstall_button: "Ouvrir saha-fit.com/android",
  reinstall_apk_hint:
    "Le fichier se télécharge dans Chrome. Désinstalle cette copie, puis ouvre le fichier depuis les téléchargements de Chrome.",
  open_in_chrome: "Cette copie ne peut pas ouvrir Chrome. Copie ce lien et ouvre-le dans Chrome :",
  copy_link: "Copier le lien",
  link_copied: "Lien copié",
  app_version: "Version de l'app",
} as const;

export type AndroidUpdateTexts = Record<keyof typeof androidUpdateFr, string>;
