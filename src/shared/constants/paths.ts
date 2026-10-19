export const paths = {
  root: "/",
  /** The 3-step workout builder (the home page links to it). */
  // The workout builder ("Séance sur mesure"); /workout redirects here (next.config.ts)
  workout: "/seance",
  signUp: "auth/signup",
  signIn: "auth/signin",
  forgotPassword: "auth/forgot-password",
  resetPassword: "auth/reset-password",
  verifyEmail: "auth/verify-email",
  profile: "profile",
  privacy: "/legal/privacy",
  terms: "/legal/terms",
  programs: "/programs",
  /** Download page of the Android app (an APK from saha-fit.com: there is no Google Play listing). */
  androidApp: "/android",
  /** SahaFit in Safari on an iPhone, added to the home screen (never shown in the iPhone app). */
  iphone: "/iphone",
} as const;
