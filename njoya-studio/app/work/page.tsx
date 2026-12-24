import type { Metadata } from "next";
import type { ContentImage } from "@/lib/content/types";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import Image from "@/components/studio-image";
import { assetPath } from "@/lib/asset-path";
import { coverSize } from "@/lib/image-sources";
import CategoryBrowser from "@/components/category-browser";
import { getCategories, getWorks } from "@/lib/content/repository";

export const metadata: Metadata = { title: "Work" };
// One portrait card, two tablet cards or the full row. Each crop is 3:4.
const mobileCardWidth = "84vw";
const tabletCardWidth = "calc((91.2vw - 18px) / 2)";
const cardSize = (width: string, cover?: ContentImage) =>
  coverSize(width, `calc((${width}) * 4 / 3)`, cover);

export default async function WorkPage() {
  const [categories, works] = await Promise.all([getCategories(), getWorks()]);
  const desktopCardWidth = `calc((91.2vw - ${(categories.length - 1) * 24}px) / ${categories.length})`;

  return (
    <CategoryBrowser categoryCount={categories.length}>
      {categories.map((category, index) => {
        const cover =
          category.cover ??
          works.find((work) => work.id === category.coverWorkId)?.cover;

        return (
          <Link
            key={category.id}
            className="category-card"
            href={`/work/${category.id}`}
          >
            <span className="category-art">
              {cover && (
                <Image
                  fill
                  alt={cover.alt}
                  image={cover}
                  priority={index === 0}
                  sizes={`(min-width: 550px) and (max-height: 520px) ${cardSize("18vw", cover)}, (max-width: 767px) ${cardSize(mobileCardWidth, cover)}, (max-width: 1023px) ${cardSize(tabletCardWidth, cover)}, ${cardSize(desktopCardWidth, cover)}`}
                  src={assetPath(cover.src)}
                />
              )}
            </span>
            <span className="archive-caption">
              {category.title} <ArrowUpRight aria-hidden="true" size={19} />
            </span>
            <span className="sr-only">{category.description}</span>
          </Link>
        );
      })}
    </CategoryBrowser>
  );
}
