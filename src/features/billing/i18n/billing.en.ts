/** "billing" namespace, English: offers page, locks on the Premium features, "My subscription". */
export const billingEn = {
  meta_title: "SahaFit subscriptions: Premium and coach plans",
  meta_description:
    "SahaFit Premium: every program at every level, GPS running, guided rounds, camera pulse, AI Coach and AI Chef each month. Coach plans from 5 students to unlimited. Free trial, no commitment.",
  page_title: "Choose your plan",
  page_subtitle: "Train without limits, or grow your coaching business under your own brand.",
  tab_athlete: "Athlete",
  tab_coach: "Coach",
  monthly: "Monthly",
  yearly: "Yearly",
  yearly_saving: "-{percent}%",
  per_month: "/ month",
  per_year: "/ year",
  equivalent: "that is {price} / month",
  trial: "{days} days free",
  trial_24h: "24 hours free",
  no_commitment: "No commitment",
  popular: "Most popular",
  plans: {
    free: { name: "Free", tagline: "To discover SahaFit" },
    premium: { name: "Premium", tagline: "Go further, at every level" },
    coach_starter: { name: "Coach Starter", tagline: "To launch your business", students: "Up to 5 students" },
    coach_pro: { name: "Coach Pro", tagline: "For gym coaches", students: "Up to 30 students" },
    coach_elite: { name: "Coach Elite", tagline: "Clubs, gyms and influencers", students: "Unlimited students" },
    premium_monthly: "Premium monthly",
    premium_yearly: "Premium yearly",
  },
  features: {
    free_workout: "Custom workout and set tracking",
    free_timers: "Tabata, HIIT and round timers",
    free_calculators: "Calculators: BMI, calories, 1RM, heart rate zones",
    free_beginner: "Beginner programs: fitness, Pilates and combat",
    free_videos: "Follow-along video sessions, all levels",
    free_ai: "2 AI photo analyses and 20 AI coach messages, free",
    premium_levels: "Every program, all levels: fitness, Pilates, boxing, MMA, Muay Thai, grappling",
    premium_gps: "GPS running: route, pace, steps and calories",
    premium_rounds: "Guided bag and shadow rounds, all levels",
    premium_fridge: "AI Chef: 30 photo analyses or menus a month (recipes and macros)",
    premium_heart: "Pulse measured with the phone camera",
    premium_ai: "AI coach: 100 messages a month",
    coach_premium: "Premium included for you",
    coach_logo: "Your logo on your programs and e-mails",
    coach_programs: "Custom programs sent to your students",
    coach_alerts: "AI coach alerts about your students (pain, motivation)",
    coach_discount: "-20% on Premium for your students",
  },
  cta_trial: "Try {days} days free",
  cta_trial_24h: "Try 24 hours free",
  cta_subscribe: "Subscribe",
  cta_current: "Your current plan",
  cta_change: "Change plan",
  cta_signup: "Create my account to start",
  cta_free: "Start for free",
  consent_terms: "I accept the SahaFit {link}.",
  consent_terms_link: "terms of sale",
  consent_withdrawal: "I ask for immediate access and waive my 14-day right of withdrawal.",
  consent_required: "Tick both boxes to continue.",
  payments_off: "Online payment opens very soon.",
  error_checkout: "The payment could not start. Try again in a moment.",
  redirecting: "Redirecting to the secure payment…",
  secure: "Secure payment by Stripe (card, Apple Pay, Google Pay). Cancel anytime in a few clicks. Taxes included.",
  student_discount: "Your coach gives you -{percent}% on Premium: the discount is applied at payment.",
  current: {
    title: "My subscription",
    free: "You are using the free version of SahaFit.",
    plan: "Plan: {plan}",
    trial_until: "Free trial until {date}",
    renews: "Renews on {date}",
    ends: "Your subscription ends on {date}",
    past_due: "The last payment failed: update your card to keep your access.",
    grant: "Premium access offered by SahaFit",
    grant_until: "Premium access offered until {date}",
    admin: "Administrator account: everything is unlocked.",
    manage: "Manage my subscription",
    manage_hint: "Change plan or card, invoices, cancellation.",
    see_offers: "See the plans",
    students: "Students: {used} / {max}",
    students_unlimited: "Students: {used} (unlimited)",
  },
  success: {
    title: "Welcome to SahaFit {plan}!",
    text: "Your access is active. Stripe is e-mailing you your receipt.",
    pending: "Payment received: your access turns on in a few seconds. Reload the page if needed.",
  },
  cancelled: "Payment cancelled: nothing was charged.",
  faq_title: "Frequently asked questions",
  faq: {
    cancel_q: "Can I cancel whenever I want?",
    cancel_a: "Yes, in a few clicks from “Manage my subscription”. You keep your access until the end of the paid period.",
    cancel_a_ios:
      "Yes, at any time: tap “{manage}” in “{section}”, or open your Apple Account settings, then Subscriptions. Cancel at least 24 hours before the renewal. You keep your access until the end of the paid period.",
    trial_q: "How does the free trial work?",
    trial_a: "You pay nothing during the trial. Cancel before it ends and nothing is charged. One trial per account.",
    trial_a_ios:
      "When a free trial is shown under the button, you pay nothing during it. Cancel at least 24 hours before it ends and nothing is charged. One trial per Apple Account.",
    coach_q: "What happens when I reach the student limit?",
    coach_a: "Your current students keep their programs. To add more, move to the next plan in one click.",
    student_q: "I am a coach's student, do I get a discount?",
    student_a: "Yes: if your coach has the Pro or Elite plan, you get -20% on Premium, applied automatically at payment.",
  },
  lock: {
    badge: "Premium",
    cta: "Unlock with Premium",
    cta_coach: "See the coach plans",
    close: "Close",
    gps: {
      title: "GPS running is a Premium feature",
      text: "Route on the map, pace, steps, calories and full history come with Premium.",
    },
    heart_live: {
      title: "Camera measurement is a Premium feature",
      text: "For free, tap along with your heartbeat or type your pulse. Premium measures your heart with the camera.",
    },
    bag_levels: {
      title: "Intermediate and advanced levels: Premium",
      text: "The beginner level is free. Premium unlocks every guided bag and shadow combination.",
    },
    programs: {
      title: "This program is a Premium feature",
      text: "Beginner programs are free. Premium unlocks every fitness, Pilates and combat program.",
    },
    fridge: {
      title: "Your free analyses are used",
      text: "With Premium: 30 photo analyses or menus a month, with recipes and macros. After that, your AI credits take over.",
    },
    coach: {
      title: "Choose your coach plan",
      text: "Your logo, sending programs to your students and AI coach alerts come with the coach plans.",
    },
    coach_seats: {
      title: "Student limit reached",
      text: "Your plan includes {max} students. Move to the next plan to coach more.",
    },
    coach_full: "This coach has reached the student limit of their plan. Ask them to move to the next plan.",
  },
  terms: {
    title: "Terms of sale",
    updated: "Last updated: 12 October 2026",
    seller: "SahaFit subscriptions are sold by Software4u LLC, publisher of SahaFit (saha-fit.com). Contact: through the contact form of the app.",
    offers:
      "Offers: SahaFit Premium (monthly or yearly) and the Coach Starter, Pro and Elite plans (monthly). What each offer includes is described on the subscriptions page. Prices include taxes.",
    payment:
      "Payment on saha-fit.com and in the Android app: by card, Apple Pay or Google Pay, through Stripe. SahaFit never sees nor keeps your card details. The subscription is paid in advance for each period.",
    store:
      "Subscriptions taken in the iPhone app: they are paid as in-app purchases, through the App Store and the payment method of your Apple Account, at the price shown in the app (taxes included). They are renewed and cancelled in your Apple Account's subscription settings or from “My subscription” in the app; access stays open until the end of the period paid. Refunds and the right of withdrawal for these purchases follow the App Store's terms. The Android app uses the same payment as the website.",
    renewal:
      "Term and renewal: the subscription renews automatically at the end of each period (month or year) until it is cancelled. A reminder is sent before a yearly renewal.",
    trial:
      "Free trial: when an offer includes a free trial, its length (from 24 hours to 7 days) is shown on the subscriptions page and before payment. It is granted once per account. Without cancellation before the trial ends, the first period is charged.",
    cancel:
      "Cancellation: at any time, in a few clicks, from “Manage my subscription”. Access stays open until the end of the period already paid; a period started is not refunded pro rata.",
    withdrawal:
      "Right of withdrawal: access to the digital content starts at payment. By ticking the box shown before the payment, you ask for this immediate access and expressly waive your 14-day right of withdrawal (article L221-28 of the French Consumer Code).",
    student:
      "Student discount: the student of a coach on the Pro or Elite plan gets 20% off Premium, applied at payment, for the whole life of their subscription.",
    coach:
      "Coach plans: each plan sets a maximum number of students (5, 30 or unlimited). A student counts as soon as they follow one of the coach's programs or an invitation was sent to them.",
    credits:
      "AI credits: packs of 100, 300 or 1,000 credits can be bought as a one-time payment, with no subscription, on saha-fit.com and in the Android app, or in the iPhone app (in-app purchase, under the App Store's terms). They are used once the messages and uses offered with the account (or the monthly allowances with Premium) are spent: 1 credit per AI Coach message, 5 credits per AI Chef photo analysis or menu. A credit taken for a request that fails is given back automatically. Credits never expire, cannot be refunded (unless the law requires it) or exchanged for money, and are deleted with the account. The waiver of the right of withdrawal described above also applies to purchases on the website and in the Android app.",
    credits_web:
      "AI credits: packs of 100, 300 or 1,000 credits can be bought as a one-time payment, with no subscription, on saha-fit.com and in the Android app. They are used once the messages and uses offered with the account (or the monthly allowances with Premium) are spent: 1 credit per AI Coach message, 5 credits per AI Chef photo analysis or menu. A credit taken for a request that fails is given back automatically. Credits never expire, cannot be refunded (unless the law requires it) or exchanged for money, and are deleted with the account. The waiver of the right of withdrawal described above also applies to purchases on the website and in the Android app.",
    changes:
      "Price changes: a new price never applies to a running subscription before being announced by e-mail at least 30 days in advance, with the option to cancel.",
    law: "Governing law: these terms are subject to French law for consumers living in France. In case of dispute, you can use a consumer mediator free of charge.",
  },
  /** Terms of sale in the iPhone app: purchases through the App Store only ({store}), nothing about the website's payment. */
  terms_store: {
    /** The store's name inside a sentence (with its article where the language needs one) */
    store_ios: "the App Store",
    seller:
      "In the app, SahaFit subscriptions and AI credits are offered by Software4u LLC, publisher of SahaFit, and sold through {store}, which takes the payment. Contact: through the contact form of the app.",
    offers:
      "Offers: SahaFit Premium (monthly or yearly), the Coach Starter, Pro and Elite plans (monthly) and packs of AI credits. What each offer includes, its price and its period are shown in the app before purchase. Prices are set by {store} in the currency of your country.",
    payment:
      "Payment: every purchase in the app is an in-app purchase. It is charged by {store} to the payment method of your account when you confirm the purchase, or at the end of the free trial. SahaFit never sees your payment details.",
    account:
      "Your SahaFit account: purchases belong to the SahaFit account signed in when you buy, on every phone where you sign in to it. The “{restore}” button of the subscriptions page brings them back after a reinstall or on a new phone.",
    renewal_ios:
      "Term and renewal: the subscription renews automatically at the end of each period (month or year) unless it is cancelled at least 24 hours before the end of the period. The renewal is charged within the 24 hours before the end of the period.",
    trial_ios:
      "Free trial: when your Apple Account can get a free trial, the app shows its length and the price charged after it, before purchase. Apple grants it once per Apple Account. Without cancellation at least 24 hours before the trial ends, the first period is charged.",
    cancel_ios:
      "Cancellation: at any time in your Apple Account settings (Subscriptions), or with “{manage}” on the subscriptions page. Access stays open until the end of the period already paid.",
    refunds: "Refunds and right of withdrawal: in-app purchases follow the terms of {store}, where refunds are requested.",
    credits:
      "AI credits: packs of 100, 300 or 1,000 credits are bought in the app as a one-time in-app purchase, with no subscription. They are used once the messages and uses offered with the account (or the monthly allowances with Premium) are spent: 1 credit per AI Coach message, 5 credits per AI Chef photo analysis or menu. A credit taken for a request that fails is given back automatically. Credits never expire, cannot be exchanged for money and are deleted with the account.",
    changes:
      "Price changes: before a new price applies to a running subscription, {store} tells you and, when its rules require it, asks for your consent.",
  },
  /** iPhone app (App Store, through RevenueCat): purchases through the store, {store} is its name. */
  store: {
    loading: "Loading the {store} offers…",
    unavailable: "The {store} offers are not available right now. Try again later.",
    error: "The purchase did not go through. Try again.",
    pending: "Purchase waiting for {store} to confirm it: your access opens as soon as it does.",
    success: "Done: your subscription is active.",
    restore: "Restore my purchases",
    restored: "Purchases restored.",
    nothing_to_restore: "No SahaFit subscription found on this {store} account.",
    manage: "Manage in {store}",
    managed_in_store: "Managed in {store}",
    /** In the store app, a subscription taken on the website or in the other platform's store: neither is named */
    managed_elsewhere: "This subscription was not taken in this app: it is managed where you took it.",
    secure: "Secure payment by {store}. Cancel anytime in {store}.",
    terms: "By subscribing, you accept the {link}.",
    /** Under each purchase button: the trial (when the store account can get it), then the price and its period */
    price_after_trial: "{trial}, then {price} {period}",
    price: "{price} {period}",
    /** App Store: Apple asks for the 24-hour notice and where to cancel */
    renewal_ios: "Renews automatically unless cancelled at least 24 hours before the end of the period, in your Apple Account settings.",
  },
  /** Android app: Stripe's pages open in a browser tab, then the member comes back into the app */
  app_payment: {
    tab_hint: "The payment opens in your browser, then you come back to the app.",
    refreshing: "Back in the app: updating…",
  },
  /** The page at the end of that tab (no session there): how it went, and the way back into the app */
  app_return: {
    success_title: "Payment confirmed",
    checkout_text: "Your subscription is being activated. Go back to the SahaFit app to enjoy it.",
    credits_text: "Your AI credits are on their way to your account. Go back to the SahaFit app to use them.",
    cancel_title: "Payment cancelled",
    cancel_text: "Nothing was charged. You can go back to the SahaFit app.",
    back_title: "Back to SahaFit",
    portal_text: "The changes to your subscription show in the SahaFit app within a few seconds.",
    button: "Back to the SahaFit app",
    close_hint: "The app does not open? Just close this tab.",
  },
} as const;
