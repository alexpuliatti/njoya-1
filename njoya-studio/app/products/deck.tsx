"use client";

import type { getDeck } from "@/lib/content/repository";

import useEmblaCarousel from "embla-carousel-react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { createCardWheel } from "./card-wheel.mjs";
import styles from "./deck.module.css";

import TiltedCard from "@/components/react-bits/tilted-card";
import StudioImage from "@/components/studio-image";
import { StudioButton, StudioIconButton } from "@/components/ui/studio-button";
import {
  StudioDialog,
  StudioDialogClose,
  StudioDialogPanel,
} from "@/components/ui/studio-dialog";
import SurfaceLight from "@/components/ui/surface-light";
import { assetPath } from "@/lib/asset-path";

type DeckContent = Awaited<ReturnType<typeof getDeck>>;

function CardViewer({
  cards,
  initial,
  instant,
  onClose,
}: {
  cards: DeckContent["cards"];
  initial: number;
  instant: boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initial);
  const touchStart = useRef<React.Touch | null>(null);
  const [viewport, carousel] = useEmblaCarousel({
    align: "start",
    startIndex: initial,
    loop: true,
    duration: 16,
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });

  useEffect(() => {
    if (!carousel) return;
    const select = () => setIndex(carousel.selectedScrollSnap());
    const dialog = carousel.rootNode().closest("dialog");
    const step = createCardWheel();
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const direction = step(event);

      if (direction > 0) carousel.scrollNext();
      if (direction < 0) carousel.scrollPrev();
    };

    carousel.on("select", select);
    dialog?.addEventListener("wheel", wheel, { passive: false });

    return () => {
      carousel.off("select", select);
      dialog?.removeEventListener("wheel", wheel);
    };
  }, [carousel]);

  return (
    <StudioDialog
      aria-label="52+2 card preview"
      className={`${styles.lightbox} ${styles.cardDialog}`}
      instant={instant}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          carousel?.scrollPrev(true);
        }
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          carousel?.scrollNext(true);
        }
      }}
      onTouchCancel={() => {
        touchStart.current = null;
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;

        touchStart.current = null;
        if (!start || !carousel) return;
        const end = event.changedTouches[0];
        const x = start.clientX - end.clientX;
        const y = start.clientY - end.clientY;
        const horizontal = Math.abs(x) > Math.abs(y);

        // Embla already follows horizontal drags on the card itself.
        if (horizontal && carousel.rootNode().contains(event.target as Node))
          return;
        const delta = horizontal ? x : y;

        if (Math.abs(delta) < 32) return;
        if (event.cancelable) event.preventDefault();
        if (delta > 0) carousel.scrollNext();
        else carousel.scrollPrev();
      }}
      onTouchMove={(event) => {
        if (event.defaultPrevented) touchStart.current = null;
      }}
      onTouchStart={(event) => {
        touchStart.current =
          event.touches.length === 1 ? event.touches[0] : null;
      }}
    >
      <StudioDialogPanel className={styles.viewer}>
        <StudioDialogClose label="Close cards" />
        <TiltedCard className={styles.tilt} entry="instant" rotateAmplitude={6}>
          <div ref={viewport} className={styles.face}>
            <div className={styles.slides}>
              {cards.map(({ name, image }, position) => (
                <div
                  key={name}
                  aria-hidden={index !== position}
                  className={styles.slide}
                >
                  <StudioImage
                    fill
                    alt={image.alt}
                    draggable={false}
                    image={image}
                    loading="eager"
                    priority={initial === position}
                    sizes="min(84vw, 50svh)"
                    src={image.src}
                  />
                </div>
              ))}
            </div>
            <SurfaceLight />
          </div>
        </TiltedCard>
        <div className={styles.paging}>
          <StudioIconButton
            label="Previous card"
            onClick={(event) => carousel?.scrollPrev(event.detail === 0)}
          >
            <ArrowLeft size={19} />
          </StudioIconButton>
          <p aria-atomic="true" aria-live="polite">
            {cards[index].name}
            <span>
              0{index + 1} / 0{cards.length}
              <span aria-hidden="true" className={styles.hint}>
                <span>Scroll</span>
                <span>Swipe</span> to browse
              </span>
            </span>
          </p>
          <StudioIconButton
            label="Next card"
            onClick={(event) => carousel?.scrollNext(event.detail === 0)}
          >
            <ArrowRight size={19} />
          </StudioIconButton>
        </div>
      </StudioDialogPanel>
    </StudioDialog>
  );
}

export default function Deck({ deck }: { deck: DeckContent }) {
  const story = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const sequence = useRef<HTMLVideoElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{
    item: "film" | number;
    instant: boolean;
  } | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [still, setStill] = useState(true);
  const [spread, setSpread] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    const section = story.current!;
    const sticky = stage.current!;
    const video = sequence.current!;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    let source: string | undefined;
    let loading = false;
    let frame = 0;
    let target = 0;

    // Only one seek at a time. During a fast swipe, decode the latest
    // requested frame as soon as the previous seek completes.
    function seek() {
      if (
        video.seeking ||
        video.readyState < 1 ||
        !Number.isFinite(video.duration)
      )
        return;
      const seconds = target * (video.duration - 1 / 48);

      if (video.readyState >= 2) video.style.opacity = target === 0 ? "0" : "1";
      if (Math.abs(video.currentTime - seconds) > 1 / 48) {
        video.currentTime = seconds;

        return;
      }
      setSpread(target >= 0.98);
    }

    function sync() {
      frame = 0;
      const distance = section.offsetHeight - sticky.offsetHeight;
      const offset =
        sticky.getBoundingClientRect().top -
        section.getBoundingClientRect().top;

      // Hold the last frame so the entire fan is easy to select.
      target =
        distance > 0 ? Math.min(1, Math.max(0, offset / (distance * 0.9))) : 0;
      if (progress.current)
        progress.current.style.transform = "scaleX(" + target + ")";
      if (target < 0.98) {
        setSpread(false);
        setHovered(null);
      }
      seek();
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(sync);
    }

    function fallback() {
      setStill(true);
      setLoaded(0);
      setSpread(false);
      video.style.opacity = "0";
    }

    async function setup() {
      if (motion.matches) return fallback();
      if (loading) return;
      setStill(false);
      if (!source) {
        // Keep the short scrub sequence seekable even on hosts without
        // byte-range support. The longer film only loads on request.
        loading = true;
        try {
          const response = await fetch(assetPath(deck.opening), {
            signal: controller.signal,
          });

          if (!response.ok) return fallback();
          const clip = await response.blob();

          if (controller.signal.aborted || motion.matches) return;
          source = URL.createObjectURL(clip);
          video.src = source;
        } catch {
          if (!controller.signal.aborted) fallback();
        } finally {
          loading = false;
        }
      }
      schedule();
    }

    const resize = new ResizeObserver(schedule);

    resize.observe(section);
    motion.addEventListener("change", setup);
    video.addEventListener("loadeddata", schedule);
    video.addEventListener("seeked", seek);
    video.addEventListener("error", fallback);
    window.addEventListener("scroll", schedule, { passive: true });
    setup();

    return () => {
      resize.disconnect();
      motion.removeEventListener("change", setup);
      video.removeEventListener("loadeddata", schedule);
      video.removeEventListener("seeked", seek);
      video.removeEventListener("error", fallback);
      window.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  }, [deck.opening]);

  function togglePack(event: React.MouseEvent<HTMLButtonElement>) {
    const section = story.current!;
    const sticky = stage.current!;
    const top =
      section.getBoundingClientRect().top -
      parseFloat(getComputedStyle(sticky).top);
    const distance = section.offsetHeight - sticky.offsetHeight;

    window.scrollBy({
      top: top + (spread ? 0 : distance * 0.92),
      behavior: event.detail === 0 ? "auto" : "smooth",
    });
  }

  return (
    <section
      ref={story}
      aria-labelledby="deck-title"
      className={styles.story}
      data-still={still}
    >
      <div ref={stage} className={styles.stage}>
        <header className={styles.title}>
          <h1 id="deck-title">52+2</h1>
          <p>Playing cards</p>
          <p>Ibby Njoya &amp; Julian Song</p>
        </header>
        <div
          className={styles.visual}
          data-interactive={spread && loaded === deck.cards.length}
        >
          <div className={styles.render}>
            <StudioImage
              fill
              priority
              alt={deck.poster.alt}
              image={deck.poster}
              sizes="(max-width: 767px) 100vw, min(56vw, 80svh)"
              src={deck.poster.src}
            />
            <video
              ref={sequence}
              disablePictureInPicture
              muted
              playsInline
              aria-hidden="true"
              preload="auto"
              tabIndex={-1}
            />
          </div>
          {!still && (
            <div
              aria-hidden={!spread}
              aria-label="Select a card"
              className={styles.fan}
              role="group"
            >
              {deck.cards.map(({ name, image }, index) => (
                <button
                  key={name}
                  aria-label={name}
                  data-highlighted={hovered === index}
                  disabled={!spread}
                  type="button"
                  onBlur={() => setHovered(null)}
                  onClick={(event) =>
                    setView({ item: index, instant: event.detail === 0 })
                  }
                  onFocus={(event) => {
                    if (event.currentTarget.matches(":focus-visible"))
                      setHovered(index);
                  }}
                  onPointerLeave={() => setHovered(null)}
                  onPointerMove={(event) => {
                    if (event.pointerType === "mouse" && hovered !== index)
                      setHovered(index);
                  }}
                >
                  <span>
                    <StudioImage
                      fill
                      alt=""
                      draggable={false}
                      src={image.previewSrc}
                      onLoad={() => setLoaded((count) => count + 1)}
                    />
                  </span>
                </button>
              ))}
            </div>
          )}
          {!spread && !still && (
            <button
              aria-label="Open pack"
              className={styles.open}
              tabIndex={-1}
              type="button"
              onClick={togglePack}
            />
          )}
        </div>
        <div className={styles.actions}>
          <StudioButton
            onClick={(event) =>
              setView({ item: 0, instant: event.detail === 0 })
            }
          >
            <svg
              aria-hidden="true"
              className={styles.cardIcon}
              fill="var(--studio-bg)"
              height="22"
              stroke="currentColor"
              strokeWidth="1.3"
              viewBox="0 0 24 24"
              width="22"
            >
              <rect height="15" rx="1.6" width="10" x="7" y="4" />
              <rect height="15" rx="1.6" width="10" x="7" y="4" />
              <rect height="15" rx="1.6" width="10" x="7" y="4" />
            </svg>
            View cards
          </StudioButton>
          <StudioButton
            onClick={(event) =>
              setView({ item: "film", instant: event.detail === 0 })
            }
          >
            <Play aria-hidden="true" size={16} strokeWidth={1.5} />
            Play film
          </StudioButton>
        </div>
        {!still && (
          <div className={styles.guide}>
            {spread && (
              <p>
                {hovered === null ? "Choose a card" : deck.cards[hovered].name}
              </p>
            )}
            <button type="button" onClick={togglePack}>
              {spread ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
              {spread ? "Close pack" : "Scroll to open"}
            </button>
            <div className={styles.track}>
              <div ref={progress} />
            </div>
          </div>
        )}
      </div>
      {typeof view?.item === "number" && (
        <CardViewer
          cards={deck.cards}
          initial={view.item}
          instant={view.instant}
          onClose={() => setView(null)}
        />
      )}
      {view?.item === "film" && (
        <StudioDialog
          aria-label="52+2 film"
          className={styles.lightbox}
          instant={view.instant}
          onClose={() => setView(null)}
        >
          <StudioDialogPanel className={styles.viewer}>
            <StudioDialogClose label="Close film" />
            <video
              autoPlay
              controls
              muted
              playsInline
              aria-label="The 52+2 pack opens and five cards appear one by one"
              className={styles.film}
              poster={assetPath(deck.poster.src)}
              src={assetPath(deck.film)}
            />
          </StudioDialogPanel>
        </StudioDialog>
      )}
    </section>
  );
}
