"use client";

import type { UseEmblaCarouselType } from "embla-carousel-react";
import type { NjoyaCarouselItem } from "@/lib/njoya-carousel-types";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { createContext, useEffect, useRef, useState } from "react";

import Image from "./studio-image";

import { archivePosition } from "@/lib/archive-position.mjs";

export const ArchiveListContext = createContext(false);
const instant = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function ArchiveControls({
  api,
  items,
}: {
  api: UseEmblaCarouselType[1];
  items: NjoyaCarouselItem[];
}) {
  const ticks = useRef<HTMLDivElement>(null);
  const [start, setStart] = useState(0);
  const [range, setRange] = useState({
    length: 1,
    prev: false,
    next: false,
  });
  const [peek, setPeek] = useState<number | null>(null);

  useEffect(() => {
    if (!api) return;
    let length = 1;
    let previousStart = -1;
    let leaving: HTMLElement | undefined;
    let entering: HTMLElement | undefined;

    const track = () => {
      const position = archivePosition(
        api.scrollSnapList(),
        api.scrollProgress(),
        api.internalEngine().options.loop,
      );
      const nearest = Math.round(position) % items.length;

      if (nearest !== previousStart) {
        previousStart = nearest;
        setStart(nearest);
      }

      // Only the two edge ticks change between snaps. Keep per-frame work
      // out of React, including while a pointer is still held down.
      if (!ticks.current || length >= items.length) return;
      const buttons = ticks.current.children;
      const first = Math.floor(position);
      const fraction = position - first;
      const left = buttons[first % items.length] as HTMLElement;
      const right = buttons[(first + length) % items.length] as HTMLElement;

      if (left !== leaving || right !== entering) {
        leaving?.style.removeProperty("--coverage");
        entering?.style.removeProperty("--coverage");
        leaving = left;
        entering = right;
      }
      left.style.setProperty("--coverage", String(1 - fraction));
      right.style.setProperty("--coverage", String(fraction));
    };
    const update = () => {
      setRange({
        length,
        prev: api.canScrollPrev(),
        next: api.canScrollNext(),
      });
    };
    const measure = () => {
      const { containerRect, slideRects } = api.internalEngine();
      const width = slideRects[0]?.width;
      const visible = width ? Math.round(containerRect.width / width) : 1;

      length = Math.min(items.length, Math.max(1, visible));
      update();
      track();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        document.querySelector("dialog[open]") ||
        (event.target instanceof Element &&
          event.target.closest("input,textarea,video,[contenteditable]"))
      )
        return;
      if (event.key === "ArrowLeft") api.scrollPrev(instant());
      if (event.key === "ArrowRight") api.scrollNext(instant());
    };

    measure();
    api
      .on("scroll", track)
      .on("settle", track)
      .on("select", update)
      .on("reInit", measure);
    window.addEventListener("keydown", keyboard);

    return () => {
      api
        .off("scroll", track)
        .off("settle", track)
        .off("select", update)
        .off("reInit", measure);
      leaving?.style.removeProperty("--coverage");
      entering?.style.removeProperty("--coverage");
      window.removeEventListener("keydown", keyboard);
    };
  }, [api, items.length]);

  if (!range.prev && !range.next) return null;

  return (
    <div className="archive-scrub">
      <span aria-live="polite" className="sr-only">
        {range.length === 1 ? "Project " : "Projects "}
        {Array.from(
          { length: range.length },
          (_, i) => ((start + i) % items.length) + 1,
        ).join(", ")}{" "}
        of {items.length}
      </span>
      <div
        ref={ticks}
        aria-label="Jump to a project"
        className="archive-ticks"
        role="group"
      >
        {items.map((item, i) => (
          <button
            key={item.id}
            aria-label={"Show " + item.title}
            data-seen={(i - start + items.length) % items.length < range.length}
            onBlur={() => setPeek(null)}
            onClick={() =>
              api?.scrollTo(
                Math.min(i, api.scrollSnapList().length - 1),
                instant(),
              )
            }
            onFocus={() => setPeek(i)}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setPeek(i);
            }}
            onPointerLeave={() => setPeek(null)}
          >
            <span />
            {peek === i && (
              <span aria-hidden="true" className="archive-peek">
                <Image
                  alt=""
                  height={125}
                  sizes="110px"
                  src={item.cover?.previewSrc ?? item.imageUrl}
                  width={108}
                />
                {item.title}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="archive-arrows">
        <button
          aria-label="Previous projects"
          className="work-round"
          disabled={!range.prev}
          onClick={() => api?.scrollPrev(instant())}
        >
          <ArrowLeft size={20} />
        </button>
        <button
          aria-label="Next projects"
          className="work-round"
          disabled={!range.next}
          onClick={() => api?.scrollNext(instant())}
        >
          <ArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}
