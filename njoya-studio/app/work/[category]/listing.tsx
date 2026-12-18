import type { Work } from "@/lib/content/types";

import { notFound } from "next/navigation";

import NjoyaCarousel from "@/components/njoya-carousel";
import {
  getCategories,
  getSite,
  getWorks,
  toCarouselItem,
} from "@/lib/content/repository";

export async function renderCategoryListing(
  categoryId: string,
  setting?: Work["shootSetting"],
) {
  const [categories, works, site] = await Promise.all([
    getCategories(),
    getWorks(),
    getSite(),
  ]);
  const category = categories.find((entry) => entry.id === categoryId);

  if (!category) notFound();
  const selected = works.filter(
    (work) =>
      work.categories.includes(category.id) &&
      (!setting || work.shootSetting === setting),
  );

  return (
    <>
      {selected.length ? (
        <NjoyaCarousel
          key={setting ?? category.id}
          items={selected.map((work) =>
            toCarouselItem(
              work,
              categories,
              site.videoPlaybackEnabled,
              category.id,
            ),
          )}
          label={category.title}
          loop={category.id === "motion"}
        />
      ) : (
        <section className="empty-state">
          <p>
            {setting
              ? "No projects in this setting yet."
              : "New projects coming soon."}
          </p>
        </section>
      )}
    </>
  );
}
