"use client";

import type { NjoyaClickPayload } from "@/lib/njoya-carousel-types";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Maximize,
  Search,
  X,
} from "lucide-react";
import { useRef } from "react";

import Image from "./studio-image";
import MediaGallery from "./media-gallery";
import ProjectDescription from "./project-description";
import { useSearch } from "./search-provider";
import BackLink, { SlidingAction } from "./ui/back-link";
import {
  StudioDialog,
  StudioDialogHero,
  StudioDialogPanel,
  useStudioDialog,
} from "./ui/studio-dialog";
import useGalleryViewer from "./use-gallery-viewer";

import { panelImageSize } from "@/lib/image-sources";

function ProjectPanel({
  item,
  backLabel,
}: {
  item: NjoyaClickPayload["item"];
  backLabel: string;
}) {
  const { close, panelRef } = useStudioDialog();
  const search = useSearch();
  const galleryRef = useRef<HTMLElement>(null);
  const gallery = item.gallery ?? [];
  const cover = item.cover;
  const coverIndex = gallery.findIndex(
    (entry) => entry.type !== "video" && entry.src === cover?.src,
  );
  // A separate cover belongs in the lightbox only. The gallery below keeps
  // its published order, including film-only galleries in Motion.
  const extraCover = cover && coverIndex < 0 && !item.videoOnly;
  const frames = extraCover ? [cover, ...gallery] : gallery;
  const { enlarge, zoomDialog } = useGalleryViewer({
    title: item.title,
    frames,
  });
  const showImage = (index: number) => {
    panelRef.current
      ?.querySelectorAll<HTMLVideoElement>("video[controls]")
      .forEach((film) => film.pause());
    enlarge(index);
  };
  const jump = (toGallery: boolean, keyboard: boolean) => {
    const panel = panelRef.current;
    const target = toGallery
      ? galleryRef.current
      : panel?.querySelector<HTMLElement>(".project-dialog-toolbar button");

    if (!panel || !target) return;
    const behavior =
      keyboard || window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth";

    target.focus({ preventScroll: true });
    if (toGallery) target.scrollIntoView({ block: "start", behavior });
    else panel.scrollTo({ top: 0, behavior });
  };
  const galleryLabel = item.videoOnly
    ? gallery.length > 1
      ? "View films"
      : "View film"
    : "View gallery";
  const hero = (
    <Image
      fill
      priority
      alt={item.imageAlt ?? item.title}
      image={cover}
      sizes={panelImageSize(cover)}
      src={item.heroImageUrl ?? item.imageUrl}
    />
  );

  return (
    <StudioDialogPanel className="project-dialog-panel">
      <header className="project-dialog-toolbar">
        <BackLink
          label={backLabel}
          onClick={(event) => close(event.detail === 0)}
        />
        <div className="viewer-actions">
          <button
            aria-label="Search projects"
            className="work-round"
            onClick={(event) => search?.openSearch(event.detail === 0)}
          >
            <Search size={19} strokeWidth={1.6} />
          </button>
          <button
            aria-label="Close project"
            className="work-round"
            onClick={(event) => close(event.detail === 0)}
          >
            <X size={20} strokeWidth={1.65} />
          </button>
        </div>
      </header>
      <div className="project-dialog-overview">
        <StudioDialogHero
          className={
            cover && cover.width > cover.height ? "landscape-cover" : ""
          }
        >
          {item.videoOnly || !cover ? (
            hero
          ) : (
            <button
              aria-label="View full cover"
              className="viewer-enlarge"
              onClick={() => showImage(Math.max(0, coverIndex))}
            >
              {hero}
              <span>
                <Maximize size={18} />
              </span>
            </button>
          )}
        </StudioDialogHero>
        <aside className="project-dialog-information">
          <ProjectDescription popup item={item} />
          <div className="project-dialog-links">
            {gallery.length > 0 && (
              <SlidingAction
                icon={ArrowDown}
                label={galleryLabel}
                onClick={(event) => jump(true, event.detail === 0)}
              />
            )}
            {item.href && (
              <SlidingAction
                ariaLabel="Open project page"
                href={item.href}
                icon={ArrowUpRight}
                label="Project page"
              />
            )}
          </div>
        </aside>
      </div>
      {gallery.length > 0 && (
        <section
          ref={galleryRef}
          aria-label="Project gallery"
          className="project-dialog-gallery"
          tabIndex={-1}
        >
          <MediaGallery
            autoplayPreviews={item.videoOnly}
            entries={gallery}
            onEnlarge={(i) => showImage(extraCover ? i + 1 : i)}
          />
          <SlidingAction
            icon={ArrowUp}
            label="Back to top"
            onClick={(event) => jump(false, event.detail === 0)}
          />
        </section>
      )}
      {zoomDialog}
    </StudioDialogPanel>
  );
}

export default function ProjectDialog({
  clickPayload,
  backLabel,
  onClose,
}: {
  clickPayload: NjoyaClickPayload | null;
  backLabel: string;
  onClose: () => void;
}) {
  if (!clickPayload) return null;
  const { item, imgEl, instant } = clickPayload;

  return (
    <StudioDialog
      key={item.id}
      aria-label={item.title}
      className="project-dialog"
      source={{ image: imgEl, instant }}
      onClose={onClose}
    >
      <ProjectPanel backLabel={backLabel} item={item} />
    </StudioDialog>
  );
}
