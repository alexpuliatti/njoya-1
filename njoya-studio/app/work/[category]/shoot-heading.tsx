"use client";

import type { ReactNode } from "react";

import { Columns2, Menu } from "lucide-react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

import styles from "./shoot-heading.module.css";

import BackLink from "@/components/ui/back-link";
import { ArchiveListContext } from "@/components/archive-controls";

export default function ArchiveHeading({
  category,
  filters,
  title,
  children,
}: {
  category: string;
  filters: { id: string; label: string }[];
  title: string;
  children: ReactNode;
}) {
  const selected = useSelectedLayoutSegment() ?? "";
  const [list, setList] = useState(false);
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
    <ArchiveListContext.Provider value={list}>
      <header className={styles.header}>
        <div className={styles.toolbar}>
          <BackLink href="/work" label="All work" />
          <div
            aria-label="Project layout"
            className={styles.views}
            role="group"
          >
            <button
              aria-label="Cards"
              aria-pressed={!list}
              onClick={() => setList(false)}
            >
              <Columns2 size={17} />
            </button>
            <button
              aria-label="List"
              aria-pressed={list}
              onClick={() => setList(true)}
            >
              <Menu size={17} />
            </button>
          </div>
        </div>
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
      {children}
    </ArchiveListContext.Provider>
  );
}
