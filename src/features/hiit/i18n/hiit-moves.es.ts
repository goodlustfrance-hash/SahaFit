/**
 * "hiit.moves" dictionary, es (Spanish, Spain, informal "tú"): display name and one short coaching cue per move of
 * src/features/hiit/model/hiit-moves.ts (same keys as hiit-moves.en.ts). Names use the vocabulary of Spanish gyms, keeping
 * the English name where it is the one people use (burpees, jumping jacks, kettlebell).
 * Cues are written by SahaFit's development team, not yet validated by a coach.
 */
export const hiitMovesEs = {
  squat: { name: "Sentadilla", cue: "Cadera atrás, talones en el suelo, espalda recta." },
  lunge: { name: "Zancadas alternas", cue: "Rodilla delantera sobre el pie. Hazlas en el sitio si te falta espacio." },
  jump_squat: { name: "Sentadillas con salto", cue: "Aterriza con suavidad y enlaza enseguida la siguiente sentadilla." },
  split_jump: { name: "Zancadas con salto", cue: "Cambia de pierna en el aire y aterriza con la rodilla delantera flexionada." },
  tuck_jump: { name: "Saltos rodillas al pecho", cue: "Rodillas al pecho, aterriza suave sobre la parte delantera de los pies." },
  skater: { name: "Saltos de patinador", cue: "Salta de un pie al otro y amortigua cada aterrizaje." },
  high_knees: { name: "Rodillas arriba", cue: "Rodillas a la altura de la cadera, quédate sobre la parte delantera de los pies." },
  butt_kicks: { name: "Talones al glúteo", cue: "Talones a los glúteos, pecho arriba, brazos al ritmo." },
  knee_drive: { name: "Rodilla al pecho de pie", cue: "Baja las manos hacia la rodilla que sube, sin saltar, abdomen firme." },
  mountain_climber: { name: "Escaladores", cue: "Cadera baja, hombros sobre las manos, ritmo controlado." },
  plank: { name: "Plancha", cue: "Cuerpo recto de la cabeza a los talones, respira con calma." },
  plank_jack: { name: "Plank jacks", cue: "Separa y junta los pies con un salto, cadera estable." },
  bicycle_crunch: { name: "Abdominales bicicleta", cue: "Codo hacia la rodilla contraria, zona lumbar pegada al suelo." },
  russian_twist: { name: "Giros rusos", cue: "Tronco inclinado atrás, espalda recta, gira desde la cintura." },
  spider_crawl: { name: "Plancha Spiderman", cue: "Rodilla hacia el codo del mismo lado, cadera baja." },
  pushup: { name: "Flexiones", cue: "Cuerpo firme, pecho cerca del suelo, codos a 45°." },
  incline_pushup: { name: "Flexiones inclinadas", cue: "Manos sobre un apoyo estable (mesa, encimera), cuerpo recto." },
  plyo_pushup: { name: "Flexiones pliométricas", cue: "Empuja fuerte para despegar las manos y amortigua con los codos flexionados." },
  shadow_boxing: { name: "Boxeo de sombra", cue: "Guardia alta, barbilla baja, recoge la mano después de cada golpe." },
  jumping_jack: { name: "Jumping jacks", cue: "Aterriza suave sobre la parte delantera de los pies, rodillas flexionadas." },
  step_jack: { name: "Jumping jacks sin salto", cue: "Un pie hacia un lado y luego el otro, brazos arriba, sin saltar." },
  star_jump: { name: "Salto de estrella", cue: "Parte de media sentadilla, abre brazos y piernas en el aire y amortigua." },
  burpee: { name: "Burpees", cue: "Plancha bien recta y luego salta con los brazos por encima de la cabeza." },
  squat_thrust: { name: "Squat thrust", cue: "Pies atrás, recógelos y ponte de pie. Sin flexión." },
  step_back_burpee: { name: "Burpees sin salto", cue: "Lleva un pie atrás y luego el otro, vuelve y ponte de pie." },
  sprawl: { name: "Sprawls", cue: "Lanza las piernas atrás, cadera al suelo y levántate rápido." },
  jump_rope: { name: "Saltar a la comba", cue: "Saltitos sobre la parte delantera de los pies, gira la comba con las muñecas." },
  kb_swing: { name: "Swing con kettlebell", cue: "Empuja con la cadera, espalda recta, la kettlebell sube hasta el pecho." },
  kb_one_arm_swing: { name: "Swing con kettlebell a una mano", cue: "Espalda recta, hombro abajo, cambia de mano a mitad del intervalo." },
  goblet_squat: { name: "Sentadilla goblet", cue: "Kettlebell contra el pecho, codos por dentro de las rodillas." },
  kb_thruster: { name: "Thruster con kettlebell", cue: "Sentadilla y luego empuja la kettlebell por encima de la cabeza en un solo movimiento." },
  kb_high_pull: { name: "Tirón alto sumo", cue: "Pies separados, tira con la cadera y luego sube los codos." },
} as const;
