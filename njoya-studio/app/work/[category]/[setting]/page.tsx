import type { Metadata } from "next";

import { notFound } from "next/navigation";

import { renderCategoryListing } from "../listing";

import { getCategories } from "@/lib/content/repository";
import {
  shootCategories,
  shootSettingLabels,
  shootSettingSchema,
} from "@/lib/content/shoot-settings.mjs";

type RouteParams = { category: string; setting: string };

export const dynamicParams = false;

export function generateStaticParams() {
  return shootCategories.flatMap((category) =>
    shootSettingSchema.options.map((setting) => ({ category, setting })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const category = (await getCategories()).find(
    (entry) => entry.id === params.category,
  );
  const setting = shootSettingSchema.safeParse(params.setting);

  if (!category || !shootCategories.includes(category.id) || !setting.success)
    notFound();

  return { title: `${shootSettingLabels[setting.data]} · ${category.title}` };
}

export default function SettingPage({ params }: { params: RouteParams }) {
  const setting = shootSettingSchema.safeParse(params.setting);

  if (!shootCategories.includes(params.category) || !setting.success)
    notFound();

  return renderCategoryListing(params.category, setting.data);
}
