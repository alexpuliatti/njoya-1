import type { Metadata } from "next";

import { notFound } from "next/navigation";

import WorkDetail from "@/components/work-detail";
import {
  getCategories,
  getSite,
  getWork,
  getWorks,
  toCarouselItem,
} from "@/lib/content/repository";

export const dynamicParams = false;
export async function generateStaticParams() {
  return (await getWorks()).map((work) => ({ slug: work.slug }));
}
export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const work = await getWork(params.slug);

  return {
    title: work?.title ?? "Project",
    description: work
      ? `${work.title}, ${work.client}. A project by Njoya Studios.`
      : undefined,
  };
}
export default async function ProjectPage({
  params,
}: {
  params: { slug: string };
}) {
  const [work, categories, site] = await Promise.all([
    getWork(params.slug),
    getCategories(),
    getSite(),
  ]);

  if (!work) notFound();
  const category = categories.find((entry) => entry.id === work.categories[0]);

  return (
    <WorkDetail
      backHref={`/work/${category?.id ?? "worlds"}`}
      backLabel={category?.title ?? "Work"}
      item={toCarouselItem(work, categories, site.videoPlaybackEnabled)}
    />
  );
}
