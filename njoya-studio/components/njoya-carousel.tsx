"use client";

import type {
  NjoyaCarouselItem,
  NjoyaClickPayload,
} from "@/lib/njoya-carousel-types";

import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import useEmblaCarousel from "embla-carousel-react";

import ArchiveControls, { ArchiveListContext } from "./archive-controls";
import NjoyaCarouselCard from "./njoya-carousel-card";
import ProjectDialog from "./project-dialog";
import StudioIntro from "./studio-intro";

import { archivePosition } from "@/lib/archive-position.mjs";

function subscribeDesktop(callback: () => void) {
  const query = window.matchMedia("(min-width: 768px)");

  query.addEventListener("change", callback);

  return () => query.removeEventListener("change", callback);
}
const desktopSnapshot = () => window.matchMedia("(min-width: 768px)").matches;
const serverDesktopSnapshot = () => false;

export default function NjoyaCarousel({
  items,
  pinned,
  label = "Projects",
  backLabel = label,
  showLoader = false,
  loop,
}: {
  items: NjoyaCarouselItem[];
  pinned?: React.ReactNode;
  label?: string;
  backLabel?: string;
  showLoader?: boolean;
  loop?: boolean;
}) {
  const list = useContext(ArchiveListContext);
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    desktopSnapshot,
    serverDesktopSnapshot,
  );
  // Desktop needs extra slides outside its three-card viewport. On phones,
  // reuse the original players so Safari retains their gesture permission.
  const slides =
    !list && desktop && loop && items.length > 0 && items.length < 6
      ? Array.from(
          { length: items.length * Math.ceil(6 / items.length) },
          (_, index) => items[index % items.length],
        )
      : items;
  const [viewportRef, api] = useEmblaCarousel({
    active: !list,
    align: "start",
    loop: loop ?? (!!pinned && items.length > 3),
    containScroll: "trimSnaps",
  });
  const [payload, setPayload] = useState<NjoyaClickPayload | null>(null);
  const [reset, setReset] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [homeReady, setHomeReady] = useState(!showLoader);
  const dragging = useRef(false);
  const pointerDown = useRef(false);
  const revealHome = useCallback((animated: boolean) => {
    setReveal(animated);
    setHomeReady(true);
  }, []);

  useEffect(() => {
    if (!api || !pinned) return;
    const viewport = api.rootNode();
    const updateEdges = () => {
      const { options, slideRects } = api.internalEngine();
      const position = archivePosition(
        api.scrollSnapList(),
        api.scrollProgress(),
        options.loop,
      );
      // Widen the fade only as far as the card has moved past a snap.
      const distance = Math.abs(position - Math.round(position));
      const pixels = distance * (slideRects[0]?.width ?? 0);

      viewport.style.setProperty(
        "--edge-travel",
        `${Math.min(56, Math.round(pixels))}px`,
      );
    };

    updateEdges();
    api.on("scroll", updateEdges).on("reInit", updateEdges);

    return () => {
      api.off("scroll", updateEdges).off("reInit", updateEdges);
      viewport.style.removeProperty("--edge-travel");
    };
  }, [api, pinned]);

  useEffect(() => {
    if (!api || list) return;
    dragging.current = false;
    pointerDown.current = false;
    const down = () => {
      pointerDown.current = true;
      dragging.current = false;
    };
    const scroll = () => {
      if (pointerDown.current) dragging.current = true;
    };
    const up = () => {
      pointerDown.current = false;
      window.setTimeout(() => {
        dragging.current = false;
      }, 80);
    };

    api.on("pointerDown", down).on("scroll", scroll).on("pointerUp", up);
    const viewport = api.rootNode();
    const wheel = (event: WheelEvent) => {
      if (
        payload ||
        api.scrollSnapList().length < 2 ||
        event.ctrlKey ||
        Math.abs(event.deltaY) + Math.abs(event.deltaX) < 1
      )
        return;
      if (
        window.innerWidth < 768 &&
        Math.abs(event.deltaY) > Math.abs(event.deltaX)
      )
        return;
      event.preventDefault();
      const engine = api.internalEngine();
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      const current = engine.target.get();
      const distance = engine.options.loop
        ? -delta
        : engine.limit.constrain(current - delta) - current;

      // Keep free scrolling, but let Embla update the snap used by Next/Previous.
      engine.scrollBody.useBaseFriction().useBaseDuration();
      engine.scrollTo.distance(distance, false);
    };

    viewport.addEventListener("wheel", wheel, { passive: false });

    return () => {
      api.off("pointerDown", down).off("scroll", scroll).off("pointerUp", up);
      viewport.removeEventListener("wheel", wheel);
    };
  }, [api, payload, list]);
  const close = useCallback(() => {
    payload?.imgEl
      .closest<HTMLElement>('[role="button"]')
      ?.focus({ preventScroll: true });
    setPayload(null);
    setReset((value) => value + 1);
  }, [payload]);

  return (
    <section
      aria-label={label}
      className={`portfolio-stage ${pinned ? "has-statement" : list ? "work-archive archive-list" : "work-archive"} ${reveal ? "intro-reveal" : ""}`}
    >
      {pinned}
      <div className="project-carousel">
        <div
          ref={viewportRef}
          aria-label={label}
          aria-roledescription={list ? undefined : "carousel"}
          className="project-viewport"
          role="region"
        >
          <div className="project-track">
            {slides.map((item, index) => (
              <div
                key={`${item.id}-${index}`}
                aria-label={`${(index % items.length) + 1} of ${items.length}`}
                aria-roledescription={list ? undefined : "slide"}
                className="project-slide"
                role="group"
              >
                <NjoyaCarouselCard
                  home={!!pinned}
                  introDelay={index * 65}
                  introState={
                    homeReady ? (reveal ? "animate" : "instant") : "pending"
                  }
                  item={item}
                  listIndex={list ? index : undefined}
                  previewPaused={!!payload}
                  priority={index < 2}
                  resetSignal={reset}
                  onClick={(next) => {
                    if (!dragging.current) setPayload(next);
                    else setReset((value) => value + 1);
                  }}
                />
              </div>
            ))}
          </div>
        </div>
        {!pinned && !list && <ArchiveControls api={api} items={items} />}
      </div>
      {showLoader && <StudioIntro onReveal={revealHome} />}
      <ProjectDialog
        backLabel={pinned ? "Home" : backLabel}
        clickPayload={payload}
        onClose={close}
      />
    </section>
  );
}
