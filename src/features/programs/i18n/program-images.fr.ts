/**
 * "program_images" texts: what the program editor tells a member or a coach whose save was refused because a picture
 * of the program (its cover, a coach's photo) is not hosted by SahaFit (programs/lib/sahafit-image.ts).
 */
export const programImagesFr = {
  not_hosted: "Seules les images hébergées par SahaFit sont acceptées. Retire l'adresse d'image que tu as ajoutée pour enregistrer.",
} as const;

export type ProgramImagesTexts = Record<keyof typeof programImagesFr, string>;
