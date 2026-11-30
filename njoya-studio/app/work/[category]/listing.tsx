import type { Work } from "@/lib/content/types";

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import ShootHeading from "./shoot-heading";

import NjoyaCarousel from "@/components/njoya-carousel";
import {
  getCategories,
  getSite,
  getWorks,
  toCarouselItem,
} from "@/lib/content/repository";
import { shootCategories } from "@/lib/content/shoot-settings.mjs";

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
      {shootCategories.includes(category.id) ? (
        <ShootHeading
          category={category}
          count={selected.length}
          setting={setting}
        />
      ) : (
        <div className="listing-heading">
          <Link className="text-button" href="/work">
            <ArrowLeft size={15} /> All work
          </Link>
        </div>
      )}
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
          loop={category.id === "motion" ? true : undefined}
        />
      ) : (
        <section className="empty-state">
          {!shootCategories.includes(category.id) && <h1>{category.title}</h1>}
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
