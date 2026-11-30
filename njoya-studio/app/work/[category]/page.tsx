import type { Metadata } from "next";

import { renderCategoryListing } from "./listing";

import { getCategories } from "@/lib/content/repository";

export const dynamicParams = false;
export async function generateStaticParams() {
  return (await getCategories()).map((category) => ({ category: category.id }));
}
export async function generateMetadata({
  params,
}: {
  params: { category: string };
}): Promise<Metadata> {
  return {
    title:
      (await getCategories()).find(
        (category) => category.id === params.category,
      )?.title ?? "Work",
  };
}
export default function CategoryPage({
  params,
}: {
  params: { category: string };
}) {
  return renderCategoryListing(params.category);
}
