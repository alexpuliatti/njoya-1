import type { Category, Work } from "@/lib/content/types";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import styles from "./shoot-heading.module.css";

import {
  shootSettingLabels,
  shootSettingSchema,
} from "@/lib/content/shoot-settings.mjs";

export default function ShootHeading({
  category,
  setting,
}: {
  category: Category;
  setting?: Work["shootSetting"];
}) {
  const base = `/work/${category.id}`;

  return (
    <header className={styles.header}>
      <Link className="text-button" href="/work">
        <ArrowLeft aria-hidden="true" size={15} /> All work
      </Link>
      <h1 className={styles.title}>{category.title}</h1>
      <nav
        aria-label={`${category.title} shoot settings`}
        className={styles.filters}
      >
        <Link
          aria-current={setting ? undefined : "page"}
          href={base}
          prefetch={false}
        >
          All
        </Link>
        {shootSettingSchema.options.map((id) => (
          <Link
            key={id}
            aria-current={setting === id ? "page" : undefined}
            href={`${base}/${id}`}
            prefetch={false}
          >
            {shootSettingLabels[id]}
          </Link>
        ))}
      </nav>
    </header>
  );
}
