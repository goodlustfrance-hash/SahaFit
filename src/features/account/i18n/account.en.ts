/** "account" namespace, English: deleting one's account (profile card and public page). */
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
  },
} as const;
