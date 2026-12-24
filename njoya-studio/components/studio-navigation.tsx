"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import styles from "./studio-navigation.module.css";

import { siteConfig } from "@/config/site";
import { assetPath } from "@/lib/asset-path";

// One unit is one link. Relative transforms keep the feet centred on resize,
// including midway through a walk and when rotating a phone.
const translate = (index: number) => `translateX(${index * 100}%)`;
const sheet = (name: string) =>
  assetPath(`/media/motion/observer-${name}.webp`);
const steps = ["walk-left", "walk-right"];

function Observer({ target }: { target: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const position = useRef(target);

  useEffect(() => {
    // Keep the standing pose until both directions are decoded, even on a
    // cold connection. The artwork on the page gets network priority.
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const prepare = async () => {
      try {
        await Promise.all(
          steps.map((name) => {
            const image = new Image();

            image.setAttribute("fetchpriority", "low");
            image.src = sheet(name);

            return image.decode();
          }),
        );
        if (ref.current) ref.current.dataset.ready = "true";
      } catch {
        // The standing pose can still follow the selected section.
      }
    };

    if (motion.matches) void prepare();
    else motion.addEventListener("change", prepare, { once: true });

    return () => motion.removeEventListener("change", prepare);
  }, []);

  useLayoutEffect(() => {
    const walker = ref.current;
    const start = position.current;
    const distance = target - start;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    position.current = target;
    if (!walker || !distance || reduced.matches || document.hidden) return;

    const walk = walker.animate(
      [{ transform: translate(start) }, { transform: translate(target) }],
      { duration: 245 + Math.abs(distance) * 165, easing: "ease-in-out" },
    );

    walker.dataset.direction = distance < 0 ? "left" : "right";
    const settle = () => {
      delete walker.dataset.direction;
      document.removeEventListener("visibilitychange", finish);
      reduced.removeEventListener("change", finish);
    };
    const finish = () => walk.finish();

    walk.onfinish = settle;
    document.addEventListener("visibilitychange", finish);
    reduced.addEventListener("change", finish);

    return () => {
      // Retarget from the current eased position without measuring the DOM.
      const progress = walk.effect?.getComputedTiming().progress ?? 1;

      position.current = start + distance * progress;
      walk.onfinish = null;
      walk.cancel();
      settle();
    };
  }, [target]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={styles.walker}
      style={{ transform: translate(target) }}
    >
      <span className={styles.pose}>
        {["dance", ...steps].map((strip) => (
          <span
            key={strip}
            data-strip={strip}
            style={{ backgroundImage: `url("${sheet(strip)}")` }}
          />
        ))}
      </span>
    </span>
  );
}

export default function StudioNavigation() {
  const path = usePathname();
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const active = siteConfig.navItems.findIndex(
    ({ href }) => path === href || path.startsWith(`${href}/`),
  );

  return (
    <nav
      aria-label="Main navigation"
      className={`studio-navigation ${styles.navigation}`}
      onPointerLeave={() => setHovered(null)}
    >
      <div className={styles.line}>
        {siteConfig.navItems.map(({ href, label }, index) => (
          <Link
            key={href}
            aria-current={index === active ? "page" : undefined}
            href={href}
            onBlur={() => setFocused(null)}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible"))
                setFocused(index);
            }}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setHovered(index);
            }}
          >
            {label}
          </Link>
        ))}
        <Observer target={hovered ?? focused ?? Math.max(0, active)} />
      </div>
    </nav>
  );
}
