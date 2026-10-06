import { prisma } from "@/shared/lib/prisma";

/**
 * Where each stored file is used, so the library can say it and warn before deleting it: the exercises (video or
 * photo), the program covers, the coach pictures of programs and the media of a program's exercise. Server only.
 */
export async function exercisesUsingMedia(urls: string[]): Promise<Record<string, string[]>> {
  if (urls.length === 0) return {};
  const [exercises, programs, coaches, sessionExercises] = await Promise.all([
    prisma.exercise.findMany({
      where: { OR: [{ fullVideoUrl: { in: urls } }, { fullVideoImageUrl: { in: urls } }] },
      select: { name: true, fullVideoUrl: true, fullVideoImageUrl: true },
      orderBy: { name: "asc" },
    }),
    prisma.program.findMany({ where: { image: { in: urls } }, select: { title: true, image: true } }),
    prisma.programCoach.findMany({ where: { image: { in: urls } }, select: { name: true, image: true, program: { select: { title: true } } } }),
    prisma.programSessionExercise.findMany({
      where: { OR: [{ videoUrl: { in: urls } }, { imageUrl: { in: urls } }] },
      select: { videoUrl: true, imageUrl: true, exercise: { select: { name: true } }, session: { select: { week: { select: { program: { select: { title: true } } } } } } },
      take: 200,
    }),
  ]);
  const wanted = new Set(urls);
  const usage: Record<string, string[]> = {};
  const add = (url: string | null | undefined, label: string) => {
    if (!url || !wanted.has(url)) return;
    const list = (usage[url] ??= []);
    if (!list.includes(label)) list.push(label);
  };
  for (const exercise of exercises) {
    for (const url of new Set([exercise.fullVideoUrl, exercise.fullVideoImageUrl])) add(url, exercise.name);
  }
  for (const program of programs) add(program.image, `Programme : ${program.title}`);
  for (const coach of coaches) add(coach.image, `Coach ${coach.name} : ${coach.program.title}`);
  for (const item of sessionExercises) {
    for (const url of new Set([item.videoUrl, item.imageUrl])) add(url, `${item.session.week.program.title} : ${item.exercise.name}`);
  }
  return usage;
}
