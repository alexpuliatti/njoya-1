"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

import styles from "./shoot-heading.module.css";

import BackLink from "@/components/ui/back-link";

export default function ArchiveHeading({
  category,
  filters,
  title,
}: {
  category: string;
  filters: { id: string; label: string }[];
  title: string;
}) {
  const selected = useSelectedLayoutSegment() ?? "";
  const nav = useRef<HTMLElement>(null);
  const base = `/work/${category}`;

  // The layout stays mounted across filter routes, so the highlight can slide
  // to the measured label without replacing the archive's navigation.
  useLayoutEffect(() => {
    const root = nav.current;
    const link = root?.querySelector<HTMLElement>('[aria-current="page"]');

    if (!root || !link) return;
    const measure = () => {
      root.style.setProperty("--start", link.offsetLeft + "px");
      root.style.setProperty("--width", link.offsetWidth + "px");
    };

    measure();
    const observer = new ResizeObserver(measure);

    observer.observe(root);
    observer.observe(link);

    return () => observer.disconnect();
  }, [selected]);

  return (
    <header className={styles.header}>
      <BackLink href="/work" label="All work" />
      <div className={styles.heading}>
        <h1>{title}</h1>
        {filters.length > 0 && (
          <nav
            ref={nav}
            aria-label={title + " shoot settings"}
            className={styles.filters}
          >
            {[{ id: "", label: "All" }, ...filters].map(({ id, label }) => (
              <Link
                key={id}
                aria-current={selected === id ? "page" : undefined}
                href={id ? base + "/" + id : base}
                prefetch={false}
                scroll={false}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
