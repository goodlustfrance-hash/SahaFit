/**
 * The fields SahaFit adds to better-auth's user (better-auth.ts).
 *
 * Not the name nor the e-mail address: they are better-auth's own fields. Declared here again, they replaced its
 * definitions and update-user took the address like any other field, so {"email": ""} emptied a member's address
 * (better-auth only refuses a non-empty one). With its own definitions, update-user changes the name (the Apple
 * sign-in names a new account with it, the word filter of better-auth.ts still applies) and never the address.
 *
 * No "role" either: the admin plugin defines it, and no sign-up (e-mail, Google, Apple) can set it: every new account
 * is a "user".
 */
export const USER_ADDITIONAL_FIELDS = {
  firstName: {
    type: "string",
  },
  lastName: {
    type: "string",
  },
  // The language of the site at sign-up (signUpAction): the confirmation e-mail is written in it
  locale: {
    type: "string",
    required: false,
  },
} as const;
