import { notFound } from "next/navigation";

import BackLink from "@/components/ui/back-link";
import NjoyaCarousel from "@/components/njoya-carousel";
import {
  getCategories,
  getCollection,
  getCollections,
  getSite,
  getWorks,
  toCarouselItem,
} from "@/lib/content/repository";
export const dynamicParams = false;
export async function generateStaticParams() {
  return (await getCollections()).map((collection) => ({
    slug: collection.slug,
  }));
}
export default async function CollectionPage({
  params,
}: {
  params: { slug: string };
}) {
  const [collection, works, categories, site] = await Promise.all([
    getCollection(params.slug),
    getWorks(),
    getCategories(),
    getSite(),
  ]);

  if (!collection) notFound();
  const selected = works.filter((work) => collection.workIds.includes(work.id));

  return (
    <>
      <div className="listing-heading">
        <BackLink href="/work" label="All work" />
        <h1>{collection.title}</h1>
      </div>
      <NjoyaCarousel
        items={selected.map((work) =>
          toCarouselItem(work, categories, site.videoPlaybackEnabled),
        )}
        label={collection.title}
      />
    </>
  );
}
