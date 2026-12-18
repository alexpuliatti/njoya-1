import type { ReactNode } from "react";

import { notFound } from "next/navigation";

import ArchiveHeading from "./shoot-heading";

import { getCategories, getWorks } from "@/lib/content/repository";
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
  const [categories, works] = await Promise.all([getCategories(), getWorks()]);
  const category = categories.find((entry) => entry.id === params.category);

  if (!category) notFound();
  const projects = works.filter((work) =>
    work.categories.includes(category.id),
  );
  const filters = shootCategories.includes(category.id)
    ? shootSettingSchema.options.map((id) => ({
        id,
        label: shootSettingLabels[id],
        count: projects.filter((work) => work.shootSetting === id).length,
      }))
    : [];

  return (
    <ArchiveHeading
      category={category.id}
      count={projects.length}
      filters={filters}
      title={category.title}
    >
      {children}
    </ArchiveHeading>
  );
}
