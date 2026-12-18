"use client";

import type { GalleryEntry } from "@/lib/content/types";
import type { NjoyaCarouselItem } from "@/lib/njoya-carousel-types";

import Link from "next/link";
import { Maximize, Play, Search } from "lucide-react";
import { useEffect, useRef } from "react";

import ProjectDescription from "./project-description";
import useGalleryViewer from "./use-gallery-viewer";
import Image from "./studio-image";
import MediaGallery from "./media-gallery";
import { useSearch } from "./search-provider";
import BackLink from "./ui/back-link";

import { muxThumbnail } from "@/lib/mux";

const pad = (n: number) => String(n).padStart(2, "0");

function thumbnail(entry: GalleryEntry) {
  if (entry.type !== "video") return entry.previewSrc;

  return "src" in entry
    ? entry.poster.previewSrc
    : muxThumbnail(entry.playbackId, { width: 120 });
}

export default function WorkDetail({
  item,
  backHref,
  backLabel,
}: {
  item: NjoyaCarouselItem;
  backLabel: string;
  backHref: string;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const search = useSearch();
  const frames = item.gallery?.length
    ? item.gallery
    : item.cover
      ? [item.cover]
      : [];
  const count = frames.length;
  const {
    index,
    setIndex,
    active,
    swipe,
    arrows,
    expanded,
    enlarge,
    zoomDialog,
  } = useGalleryViewer({ title: item.title, frames, inline: true });
  const returnToSearch =
    search?.result?.href === item.href ? search.result : null;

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
      onClick={() => enlarge(index)}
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
        {returnToSearch ? (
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
          {picture}
          {/* Keep full films in static HTML. Only the current slide can play. */}
          {frames.map(
            (entry, i) =>
              entry.type === "video" && (
                <div
                  key={i}
                  className="viewer-film"
                  hidden={i !== index || expanded}
                >
                  <MediaGallery entries={[entry]} />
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
          <ProjectDescription item={item} />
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
      {zoomDialog}
    </article>
  );
}
