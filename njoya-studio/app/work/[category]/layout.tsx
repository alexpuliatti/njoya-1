import type { ReactNode } from "react";

import { notFound } from "next/navigation";

import ArchiveHeading from "./shoot-heading";

import { getCategories } from "@/lib/content/repository";
import {
  shootCategories,
  shootSettingLabels,
  shootSettingSchema,
} from "@/lib/content/shoot-settings.mjs";

export default async function CategoryLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: { category: string };
}) {
  const categories = await getCategories();
  const category = categories.find((entry) => entry.id === params.category);

  if (!category) notFound();
  const filters = shootCategories.includes(category.id)
    ? shootSettingSchema.options.map((id) => ({
        id,
        label: shootSettingLabels[id],
      }))
    : [];

  return (
    <>
      <ArchiveHeading
        category={category.id}
        filters={filters}
        title={category.title}
      />
      {children}
    </>
  );
}
