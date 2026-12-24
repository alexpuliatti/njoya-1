"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { StudioIconButton } from "./ui/studio-button";

export default function CategoryBrowser({
  children,
  categoryCount,
}: {
  children: React.ReactNode;
  categoryCount: number;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const element = track.current!;
    const update = () => {
      const { scrollLeft, scrollWidth, clientWidth } = element;

      setAtStart(scrollLeft <= 1);
      setAtEnd(scrollLeft + clientWidth >= scrollWidth - 1);
    };
    const observer = new ResizeObserver(update);

    observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });

    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, []);

  const browse = (direction: number) => {
    const element = track.current;

    if (!element) return;
    const card = element.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
    const distance = (card?.offsetWidth ?? element.clientWidth) + gap;

    element.scrollBy({
      left: direction * distance,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  return (
    <section
      aria-label="Explore our work"
      className="category-stage"
      style={{ "--category-count": categoryCount } as CSSProperties}
    >
      <h1>All work</h1>
      <div ref={track} className="category-track">
        {children}
      </div>
      <div className="category-browser-footer">
        <StudioIconButton
          disabled={atStart}
          label="Previous category"
          variant="outline"
          onClick={() => browse(-1)}
        >
          <ArrowLeft size={19} />
        </StudioIconButton>
        <StudioIconButton
          disabled={atEnd}
          label="Next category"
          variant="outline"
          onClick={() => browse(1)}
        >
          <ArrowRight size={19} />
        </StudioIconButton>
      </div>
    </section>
  );
}
