"use client";

import type { GalleryEntry } from "@/lib/content/types";
import type { TouchEvent } from "react";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import Image from "./studio-image";
import MediaGallery from "./media-gallery";

// The standalone page also navigates inline. A scrolling popup only takes
// over the arrow keys and horizontal swipes while a photo is enlarged.
export default function useGalleryViewer({
  title,
  frames,
  inline = false,
}: {
  title: string;
  frames: GalleryEntry[];
  inline?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const zoom = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const active = frames[index];
  const count = frames.length;

  useEffect(() => {
    if (!inline && !expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !count ||
        (event.target instanceof Element &&
          event.target.closest("video,input,textarea,[contenteditable]"))
      )
        return;
      const dialog = document.querySelector(
        "dialog[open]:not(.project-dialog):not(.viewer-zoom)",
      );

      if (dialog) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const step = event.key === "ArrowLeft" ? -1 : 1;

        setIndex((i) => (i + step + count) % count);
      }
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [count, expanded, inline]);

  useEffect(() => {
    if (expanded) zoom.current?.showModal();
  }, [expanded]);

  const swipe = {
    onTouchStart(e: TouchEvent) {
      const finger = e.touches[0];

      touch.current =
        e.touches.length === 1 && active?.type !== "video"
          ? { x: finger.clientX, y: finger.clientY }
          : null;
    },
    onTouchEnd(e: TouchEvent) {
      const start = touch.current;

      if (!start) return;
      touch.current = null;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;

      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
        setIndex((index + (dx < 0 ? 1 : -1) + count) % count);
    },
  };

  const arrows = count > 1 && (
    <div className="archive-arrows">
      <button
        aria-label="Previous frame"
        className="work-round"
        onClick={() => setIndex((index + count - 1) % count)}
      >
        <ArrowLeft size={20} />
      </button>
      <button
        aria-label="Next frame"
        className="work-round"
        onClick={() => setIndex((index + 1) % count)}
      >
        <ArrowRight size={20} />
      </button>
    </div>
  );

  const zoomDialog = expanded && active && (
    <dialog
      ref={zoom}
      aria-label={title + " gallery"}
      className="viewer-zoom"
      onClose={() => setExpanded(false)}
      {...swipe}
    >
      <button
        aria-label="Close full image"
        className="work-round"
        onClick={() => zoom.current?.close()}
      >
        <X size={20} />
      </button>
      {active.type === "video" ? (
        <MediaGallery key={index} entries={[active]} />
      ) : (
        <Image
          key={index}
          priority
          alt={active.alt}
          height={active.height}
          image={active}
          src={active.src}
          width={active.width}
        />
      )}
      {arrows}
    </dialog>
  );

  const enlarge = (frame: number) => {
    setIndex(frame);
    setExpanded(true);
  };

  return {
    index,
    setIndex,
    active,
    swipe,
    arrows,
    expanded,
    enlarge,
    zoomDialog,
  };
}
