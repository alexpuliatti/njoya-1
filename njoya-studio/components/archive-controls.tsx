"use client";

import type { UseEmblaCarouselType } from "embla-carousel-react";
import type { NjoyaCarouselItem } from "@/lib/njoya-carousel-types";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { createContext, useEffect, useState } from "react";

import Image from "./studio-image";

export const ArchiveListContext = createContext(false);
const pad = (n: number) => String(n).padStart(2, "0");
const instant = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function ArchiveControls({
  api,
  items,
}: {
  api: UseEmblaCarouselType[1];
  items: NjoyaCarouselItem[];
}) {
  const [range, setRange] = useState({
    start: 0,
    length: 1,
    prev: false,
    next: false,
  });
  const [peek, setPeek] = useState<number | null>(null);

  useEffect(() => {
    if (!api) return;
    const update = () => {
      const width = api.slideNodes()[0]?.offsetWidth;
      const visible = width
        ? Math.round(api.rootNode().clientWidth / width)
        : 1;

      setRange({
        start: api.selectedScrollSnap() % items.length,
        length: Math.min(items.length, Math.max(1, visible)),
        prev: api.canScrollPrev(),
        next: api.canScrollNext(),
      });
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

    update();
    api.on("select", update).on("reInit", update);
    window.addEventListener("keydown", keyboard);

    return () => {
      api.off("select", update).off("reInit", update);
      window.removeEventListener("keydown", keyboard);
    };
  }, [api, items.length]);

  const last = (range.start + range.length - 1) % items.length;

  if (!range.prev && !range.next) return null;

  return (
    <div className="archive-scrub">
      <p aria-live="polite">
        {pad(range.start + 1)}
        {range.length > 1 && "–" + pad(last + 1)}{" "}
        <span>/ {pad(items.length)}</span>
      </p>
      <div
        aria-label="Jump to a project"
        className="archive-ticks"
        role="group"
      >
        {items.map((item, i) => (
          <button
            key={item.id}
            aria-label={"Show " + item.title}
            data-seen={
              (i - range.start + items.length) % items.length < range.length
            }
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
