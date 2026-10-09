/**
 * "account" namespace, French, informal "tu": deleting one's account (profile card and public page), and the news e-mails
 * (profile switch, unsubscribe page).
 */
export const accountFr = {
  delete: {
    title: "Supprimer mon compte",
    hint: "Efface définitivement ton compte et tes données.",
    button: "Supprimer mon compte",
    dialog_title: "Supprimer ton compte ?",
    what: "Ton profil, tes séances, tes courses, tes programmes, ton suivi et tes réglages sont supprimés définitivement. C'est irréversible.",
    web_subscription: "Ton abonnement pris sur le site est résilié tout de suite.",
    store_subscription:
      "Ton abonnement {store} n'est pas résilié automatiquement : résilie-le dans {store}, sinon il continue d'être facturé.",
    store_manage: "Résilier dans {store}",
    web_subscription_app: "Ton abonnement en cours est résilié tout de suite.",
    store_subscription_other:
      "Ton abonnement pris sur un autre téléphone n'est pas résilié automatiquement : résilie-le depuis le téléphone où tu l'as pris, sinon il continue d'être facturé.",
    confirm_label: "Pour confirmer, tape ton adresse e-mail : {email}",
    cancel: "Annuler",
    confirm: "Supprimer définitivement",
    deleting: "Suppression…",
    error_email: "Cette adresse ne correspond pas à ton compte.",
    error_admin: "Un compte administrateur ne peut pas se supprimer lui-même.",
    error_billing: "Ton abonnement n'a pas pu être résilié : rien n'a été supprimé. Réessaie dans un instant.",
    error: "La suppression a échoué. Réessaie.",
  },
  deletion_page: {
    title: "Supprimer ton compte SahaFit",
    intro: "Tu peux supprimer ton compte et tes données à tout moment, depuis l'application ou le site.",
    steps_title: "Depuis l'application ou saha-fit.com",
    step_1: "Connecte-toi à ton compte.",
    step_2: "Ouvre ton profil.",
    step_3: "Touche « Supprimer mon compte », tape ton adresse e-mail et confirme.",
    no_access_title: "Sans accès à ton compte",
    no_access: "Écris-nous à {email} depuis l'adresse de ton compte : nous supprimons ton compte sous 30 jours et te le confirmons.",
    deleted_title: "Ce qui est supprimé, tout de suite",
    deleted:
      "Ton profil et toutes les données liées à ton compte : séances et séries, courses, programmes, favoris, suivi, conversations avec le coach IA, réglages et notifications.",
    kept_title: "Ce qui est conservé",
    kept:
      "Les factures des paiements, que la loi impose de garder, chez notre prestataire de paiement. Les achats faits dans Google Play ou l'App Store restent dans l'historique de ton compte Google ou Apple. Les sauvegardes techniques disparaissent d'elles-mêmes sous 30 jours.",
    subscription_title: "Et ton abonnement ?",
    subscription:
      "Un abonnement pris sur le site est résilié automatiquement. Un abonnement pris dans l'application se résilie dans Google Play ou l'App Store.",
    kept_ios:
      "Les factures des paiements, que la loi impose de garder. Les achats faits dans l'App Store restent dans l'historique de ton compte Apple. Les sauvegardes techniques disparaissent d'elles-mêmes sous 30 jours.",
    kept_android:
      "Les factures des paiements, que la loi impose de garder. Les achats faits dans Google Play restent dans l'historique de ton compte Google. Les sauvegardes techniques disparaissent d'elles-mêmes sous 30 jours.",
    subscription_ios:
      "Un abonnement App Store n'est pas résilié avec le compte : résilie-le sur ton iPhone dans Réglages › ton nom › Abonnements, sinon il continue d'être facturé. Avant que tu confirmes la suppression, l'app t'indique ce que devient ton abonnement.",
    subscription_android:
      "Un abonnement Google Play n'est pas résilié avec le compte : résilie-le dans Google Play › Paiements et abonnements › Abonnements, sinon il continue d'être facturé. Avant que tu confirmes la suppression, l'app t'indique ce que devient ton abonnement.",
  },
  /** The profile's switch for the announcement e-mails (off by default) */
  news_email: {
    label: "Recevoir les nouveautés par e-mail",
    hint: "Nouveautés, news et événements de SahaFit. Tu peux te désinscrire à tout moment.",
    error: "Le réglage n'a pas pu être enregistré. Réessaie.",
  },
  /** The page an e-mail's unsubscribe link opens (no account needed) */
  unsubscribed_page: {
    meta_title: "Désinscription des nouveautés",
    ok_title: "Désinscription confirmée",
    ok_text: "Tu ne recevras plus les nouveautés de SahaFit par e-mail. Les e-mails liés à ton compte continuent d'arriver.",
    ok_reenable: "Tu as changé d'avis ? Tu peux les réactiver depuis ton profil.",
    ok_button: "Réactiver depuis mon profil",
    invalid_title: "Ce lien ne fonctionne pas",
    invalid_text: "Le lien de désinscription est incomplet ou a été modifié. Tu peux couper les e-mails de nouveautés depuis ton profil.",
    invalid_button: "Ouvrir mon profil",
    home: "Retour à l'accueil",
  },
} as const;
