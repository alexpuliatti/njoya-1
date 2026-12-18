"use client";

import type { GalleryEntry } from "@/lib/content/types";
import type { NjoyaCarouselItem } from "@/lib/njoya-carousel-types";
import type { TouchEvent } from "react";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Maximize,
  Play,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import Image from "./studio-image";
import MediaGallery from "./media-gallery";
import { useSearch } from "./search-provider";
import BackLink from "./ui/back-link";
import { StudioDialogHero } from "./ui/studio-dialog";

import { muxThumbnail } from "@/lib/mux";

const pad = (n: number) => String(n).padStart(2, "0");

function thumbnail(entry: GalleryEntry) {
  if (entry.type !== "video") return entry.previewSrc;

  return "src" in entry
    ? entry.poster.previewSrc
    : muxThumbnail(entry.playbackId, { width: 120 });
}

type Props = { item: NjoyaCarouselItem; backLabel: string } & (
  | { backHref: string; onBack?: never }
  | { onBack: () => void; backHref?: never }
);

export default function WorkDetail({
  item,
  backHref,
  backLabel,
  onBack,
}: Props) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const search = useSearch();
  const frames = item.gallery?.length
    ? item.gallery
    : item.cover
      ? [item.cover]
      : [];
  const active = frames[index];
  const count = frames.length;
  const credits = item.metadata.filter(
    (c) => c.label !== "Client / publication",
  );
  const Title = onBack ? "h2" : "h1";
  const returnToSearch =
    !onBack && search?.result?.href === item.href ? search.result : null;

  useEffect(() => {
    const rail = strip.current;
    const frame = rail?.children[index] as HTMLElement | undefined;

    if (!rail || !frame) return;
    rail.scrollTo({
      left: frame.offsetLeft + (frame.offsetWidth - rail.clientWidth) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [index]);

  useEffect(() => {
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
  }, [count]);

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

  const frameSize =
    active && active.type !== "video"
      ? {
          aspectRatio: active.width / active.height,
          width: `min(100%, calc(var(--frame-height) * ${active.width / active.height}))`,
        }
      : undefined;
  const picture = active && active.type !== "video" && (
    <button
      key={index}
      aria-label="View full image"
      className="viewer-enlarge"
      style={frameSize}
      onClick={() => setExpanded(true)}
    >
      <Image
        priority
        alt={active.alt}
        height={active.height}
        image={active}
        sizes="(max-width:767px) 90vw, 46vw"
        src={active.src}
        width={active.width}
      />
      <span>
        <Maximize size={18} />
      </span>
    </button>
  );

  return (
    <article className="viewer">
      <header className="viewer-header">
        {onBack ? (
          <BackLink label={backLabel} onClick={onBack} />
        ) : returnToSearch ? (
          <BackLink
            label="Search"
            onClick={() => search?.openSearch(false, returnToSearch.query)}
          />
        ) : (
          <BackLink href={backHref} label={backLabel} />
        )}
        <Link aria-label="Njoya Studios home" className="viewer-logo" href="/">
          <Image
            priority
            alt=""
            height={1028}
            src="/media/brand/logo-njoya-white.png"
            width={3302}
          />
        </Link>
        <div className="viewer-actions">
          {onBack && item.href && (
            <Link
              aria-label="Open project page"
              className="work-round"
              href={item.href}
              title="Open project page"
            >
              <ArrowUpRight size={19} />
            </Link>
          )}
          <button
            aria-label="Search projects"
            className="work-round"
            onClick={(event) => search?.openSearch(event.detail === 0)}
          >
            <Search size={20} strokeWidth={1.6} />
          </button>
        </div>
      </header>
      <section className="viewer-spread">
        <div className="viewer-media" {...swipe}>
          {onBack ? (
            <StudioDialogHero style={frameSize}>{picture}</StudioDialogHero>
          ) : (
            picture
          )}
          {/* Keep full films in static HTML. Only the current slide can play. */}
          {frames.map(
            (entry, i) =>
              entry.type === "video" &&
              (!onBack || i === index) && (
                <div
                  key={i}
                  className="viewer-film"
                  hidden={i !== index || expanded}
                >
                  <MediaGallery
                    autoplayPreviews={!!onBack && !!item.videoOnly}
                    entries={[entry]}
                  />
                </div>
              ),
          )}
          {active && active.type !== "video" && active.caption && (
            <p className="viewer-caption">{active.caption}</p>
          )}
          {active?.type === "synopsis" && active.text && (
            <p className="synopsis-text">{active.text}</p>
          )}
        </div>
        <div className="viewer-information">
          <div className="viewer-description">
            <p className="eyebrow">
              {item.category}
              {item.year && (
                <>
                  <span> · </span>
                  {item.year}
                </>
              )}
            </p>
            <Title>{item.title}</Title>
            {item.shootSettingLabel && (
              <p className="viewer-setting">{item.shootSettingLabel}</p>
            )}
            {item.metadata.length > 0 && (
              <details>
                <summary>
                  Project credits <small>{pad(credits.length)}</small>
                  <Plus size={18} />
                </summary>
                <dl>
                  {item.metadata.map(({ label, value }, i) => (
                    <div key={i}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
          {count > 0 && (
            <div className="viewer-contact">
              <div className="viewer-frame">
                <p aria-live="polite">
                  {pad(index + 1)} <span>/ {pad(count)}</span>
                </p>
                {arrows}
              </div>
              <div ref={strip} className="viewer-strip">
                {frames.map((entry, i) => (
                  <button
                    key={i}
                    aria-label={`Frame ${i + 1}: ${entry.alt}`}
                    aria-pressed={i === index}
                    onClick={() => setIndex(i)}
                  >
                    <Image
                      alt=""
                      height={76}
                      src={thumbnail(entry)}
                      width={60}
                    />
                    {entry.type === "video" && (
                      <Play fill="currentColor" size={15} />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
      {expanded && active && (
        <dialog
          ref={zoom}
          aria-label={item.title + " gallery"}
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
            <MediaGallery entries={[active]} />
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
      )}
    </article>
  );
}
