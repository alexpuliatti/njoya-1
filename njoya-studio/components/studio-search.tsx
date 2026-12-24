"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import Image from "./studio-image";
import { SearchField } from "./ui/search-field";
import { StudioDialog, StudioDialogPanel } from "./ui/studio-dialog";

import { matchesSearch } from "@/lib/content/search.mjs";
import { useSearchCatalog } from "@/lib/use-search-catalog";

export default function StudioSearch({
  instant,
  initialQuery,
  onClose,
  onSubmit,
  onOpen,
}: {
  instant: boolean;
  initialQuery: string;
  onClose: () => void;
  onSubmit: (query: string) => void;
  onOpen: (href: string, query: string) => void;
}) {
  const { catalog, loading, error, retry } = useSearchCatalog();
  const [query, setQuery] = useState(initialQuery);
  const [current, select] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const id = useId();
  const hasQuery = !!query.trim();
  const items = useMemo(
    () =>
      query.trim()
        ? catalog.filter((item) => matchesSearch(item, query))
        : catalog.slice(0, 5),
    [catalog, query],
  );
  const active = items[current];

  // A phone keyboard can shrink the visible area without changing dvh.
  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = input.current?.closest("dialog");

    if (!viewport || !dialog) return;
    const resize = () => {
      if (viewport.scale !== 1) return;
      dialog.style.setProperty("--search-height", `${viewport.height}px`);
    };

    resize();
    viewport.addEventListener("resize", resize);

    return () => viewport.removeEventListener("resize", resize);
  }, []);

  function change(text: string) {
    setQuery(text);
    select(0);
    if (results.current) results.current.scrollTop = 0;
  }
  function clear() {
    change("");
    input.current?.focus();
  }

  return (
    <StudioDialog
      aria-label="Search"
      className="studio-search-dialog"
      initialFocusRef={input}
      instant={instant}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape" && query) {
          event.preventDefault();
          event.stopPropagation();
          clear();
        }
      }}
    >
      <StudioDialogPanel className="studio-search-panel">
        <div className="studio-find">
          <SearchField
            ref={input}
            aria-activedescendant={active ? id + current : undefined}
            aria-autocomplete="list"
            aria-controls={id}
            aria-expanded={!!items.length}
            aria-label="Search by project, brand, person or credit"
            autoComplete="off"
            placeholder="Project, brand, person or credit…"
            role="combobox"
            value={query}
            onChange={(event) => change(event.target.value)}
            onClear={clear}
            onKeyDown={(event) => {
              if (!items.length || event.nativeEvent.isComposing) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const next =
                  (current +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    items.length) %
                  items.length;

                select(next);
                results.current?.children[next]?.scrollIntoView({
                  block: "nearest",
                });
              } else if (event.key === "Enter") {
                event.preventDefault();
                (
                  results.current?.children[current] as HTMLElement | undefined
                )?.click();
              }
            }}
          />
          <div className="studio-search-status">
            <span aria-live="polite">
              {loading
                ? "Loading projects…"
                : error
                  ? "Search unavailable"
                  : hasQuery
                    ? `${items.length} ${items.length === 1 ? "project" : "projects"}`
                    : "From the archive"}
            </span>
            {hasQuery && items.length > 0 && (
              <button onClick={() => onSubmit(query.trim())}>
                View all results <ArrowUpRight size={14} />
              </button>
            )}
          </div>
          {error ? (
            <div role="alert">
              Search couldn’t load. <button onClick={retry}>Try again</button>
            </div>
          ) : !loading && !items.length ? (
            <p>Try another name, brand or credit.</p>
          ) : (
            <div
              ref={results}
              aria-label="Projects"
              className="studio-search-results"
              id={id}
              role="listbox"
            >
              {items.map((item, i) => (
                <Link
                  key={item.id}
                  aria-selected={current === i}
                  href={item.href}
                  id={id + i}
                  prefetch={false}
                  role="option"
                  tabIndex={-1}
                  onClick={(event) => {
                    if (
                      !event.metaKey &&
                      !event.ctrlKey &&
                      !event.shiftKey &&
                      !event.altKey
                    )
                      onOpen(item.href, query);
                  }}
                  onPointerMove={(event) => {
                    if (event.pointerType === "mouse" && current !== i)
                      select(i);
                  }}
                >
                  <Image alt="" height={55} src={item.imageUrl} width={45} />
                  <span>
                    {item.title}
                    <small>
                      {item.category}
                      {item.year && " · " + item.year}
                    </small>
                  </span>
                  <ArrowUpRight aria-hidden="true" size={17} />
                </Link>
              ))}
            </div>
          )}
          <footer className="studio-search-footer">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> Browse
            </span>
            <span>
              <kbd>↵</kbd> Open
            </span>
            <button onClick={query ? clear : onClose}>
              <kbd>esc</kbd> {query ? "Clear" : "Close"}
            </button>
          </footer>
        </div>
        <div className="search-preview">
          {active && (
            <Image
              key={active.id}
              alt=""
              height={532}
              src={active.previewUrl ?? active.imageUrl}
              width={393}
            />
          )}
        </div>
      </StudioDialogPanel>
    </StudioDialog>
  );
}
