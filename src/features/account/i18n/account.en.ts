/**
 * "account" namespace, English: deleting one's account (profile card and public page), and the news e-mails
 * (profile switch, unsubscribe page).
 */
export const accountEn = {
  delete: {
    title: "Delete my account",
    hint: "Permanently erases your account and your data.",
    button: "Delete my account",
    dialog_title: "Delete your account?",
    what: "Your profile, workouts, runs, programs, progress and settings are permanently deleted. This cannot be undone.",
    web_subscription: "Your subscription taken on the website is cancelled right away.",
    store_subscription: "Your {store} subscription is not cancelled automatically: cancel it in {store}, otherwise it keeps being charged.",
    store_manage: "Cancel in {store}",
    // In the store app: neither the website nor the other platform's store is named
    web_subscription_app: "Your current subscription is cancelled right away.",
    store_subscription_other:
      "Your subscription bought on another phone is not cancelled automatically: cancel it from the phone you bought it on, otherwise it keeps being charged.",
    confirm_label: "To confirm, type your email address: {email}",
    cancel: "Cancel",
    confirm: "Delete permanently",
    deleting: "Deleting…",
    error_email: "This address does not match your account.",
    error_admin: "An administrator account cannot delete itself.",
    error_billing: "Your subscription could not be cancelled: nothing was deleted. Try again in a moment.",
    error: "The deletion failed. Try again.",
  },
  deletion_page: {
    title: "Delete your SahaFit account",
    intro: "You can delete your account and your data at any time, from the app or the website.",
    steps_title: "From the app or saha-fit.com",
    step_1: "Sign in to your account.",
    step_2: "Open your profile.",
    step_3: "Tap “Delete my account”, type your email address and confirm.",
    no_access_title: "Without access to your account",
    no_access: "Write to us at {email} from your account's address: we delete your account within 30 days and confirm it to you.",
    deleted_title: "What is deleted, right away",
    deleted:
      "Your profile and all the data linked to your account: workouts and sets, runs, programs, favorites, progress, AI coach conversations, settings and notifications.",
    kept_title: "What is kept",
    kept:
      "Payment invoices, which the law requires us to keep, at our payment provider. Purchases made in Google Play or the App Store stay in your Google or Apple account history. Technical backups disappear on their own within 30 days.",
    subscription_title: "What about your subscription?",
    subscription:
      "A subscription taken on the website is cancelled automatically. A subscription taken in the app is cancelled in Google Play or the App Store.",
    // The store app names only its own store (see the delete-account page)
    kept_ios:
      "Payment invoices, which the law requires us to keep. Purchases made in the App Store stay in your Apple Account history. Technical backups disappear on their own within 30 days.",
    kept_android:
      "Payment invoices, which the law requires us to keep. Purchases made in Google Play stay in your Google Account history. Technical backups disappear on their own within 30 days.",
    subscription_ios:
      "An App Store subscription is not cancelled with the account: cancel it on your iPhone in Settings › your name › Subscriptions, otherwise it keeps being charged. Before you confirm the deletion, the app shows what happens to your subscription.",
    subscription_android:
      "A Google Play subscription is not cancelled with the account: cancel it in Google Play › Payments and subscriptions › Subscriptions, otherwise it keeps being charged. Before you confirm the deletion, the app shows what happens to your subscription.",
  },
  /** The profile's switch for the announcement e-mails (off by default) */
  news_email: {
    label: "Get news by e-mail",
    hint: "SahaFit's new features, news and events. You can unsubscribe at any time.",
    error: "The setting could not be saved. Try again.",
  },
  /** The page an e-mail's unsubscribe link opens (no account needed) */
  unsubscribed_page: {
    meta_title: "Unsubscribe from news",
    ok_title: "You're unsubscribed",
    ok_text: "You will no longer get SahaFit news by e-mail. E-mails about your account still arrive.",
    ok_reenable: "Changed your mind? You can turn them back on from your profile.",
    ok_button: "Turn back on in my profile",
    invalid_title: "This link does not work",
    invalid_text: "The unsubscribe link is incomplete or was changed. You can turn off the news e-mails from your profile.",
    invalid_button: "Open my profile",
    home: "Back to home",
  },
} as const;
