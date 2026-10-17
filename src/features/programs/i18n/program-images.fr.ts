/**
 * "program_images" texts: what the program editor tells a member or a coach about the pictures of their program (its
 * cover, a coach's photo): only those hosted by SahaFit (programs/lib/sahafit-image.ts), the hint under the fields and
 * the message of a save refused for that reason.
 */
export const programImagesFr = {
  not_hosted: "Seules les images hébergées par SahaFit sont acceptées. Pour enregistrer, retire l'adresse d'image que tu as ajoutée.",
  hosted_only: "Images hébergées par SahaFit uniquement : aucune adresse d'un autre site.",
} as const;

export type ProgramImagesTexts = Record<keyof typeof programImagesFr, string>;
