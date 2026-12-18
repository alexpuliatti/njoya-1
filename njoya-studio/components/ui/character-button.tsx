"use client";

import type { ButtonHTMLAttributes } from "react";

import { Search } from "lucide-react";
import { useEffect, useRef } from "react";

import styles from "./character-button.module.css";

import { assetPath } from "@/lib/asset-path";

const cast = {
  builder: { strip: "world-builder-turn", frames: 12, fps: 11 },
  explorer: { strip: "explorer-turn", frames: 12, fps: 11 },
  observer: { strip: "observer-dance", frames: 16, fps: 8 },
};

export type Character = keyof typeof cast;
export type DisplayMode = "colour" | "mono" | "original";

const cells = 16;
const pitch = 8;
const size = pitch * cells;

// Read one sample per light from the studio's existing transparent poses.
// Each light stays in place. Only its brightness and colour change.
function paintStrip(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  character: Character,
  mode: DisplayMode,
) {
  const { frames } = cast[character];
  const w = image.naturalWidth / frames;
  const h = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  const sample = document.createElement("canvas");

  sample.width = sample.height = cells;
  const pixels = sample.getContext("2d", { willReadFrequently: true });

  if (!ctx || !pixels) return;
  pixels.imageSmoothingQuality = "high";
  ctx.imageSmoothingQuality = "high";
  const scale = (cells - 1) / Math.max(w, h);
  const width = w * scale;
  const height = h * scale;
  const x = (cells - width) / 2;
  const y = (cells - height) / 2;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let frame = 0; frame < frames; frame++) {
    // Start the two turns facing the viewer, then turn away and return.
    const pose = character === "observer" ? frame : frames - frame - 1;
    const left = frame * size;

    if (mode === "original") {
      ctx.drawImage(
        image,
        pose * w,
        0,
        w,
        h,
        left + x * pitch,
        y * pitch,
        width * pitch,
        height * pitch,
      );
      continue;
    }
    pixels.clearRect(0, 0, cells, cells);
    pixels.drawImage(image, pose * w, 0, w, h, x, y, width, height);
    const { data } = pixels.getImageData(0, 0, cells, cells);

    for (let i = 0; i < cells * cells; i++) {
      const k = i * 4;
      const alpha = data[k + 3];
      const light = alpha > 70;
      const peak = Math.max(data[k], data[k + 1], data[k + 2], 1);
      const boost = (channel: number) =>
        Math.round(44 + (channel / peak) * 211);

      ctx.beginPath();
      ctx.arc(
        left + ((i % cells) + 0.5) * pitch,
        (Math.floor(i / cells) + 0.5) * pitch,
        light ? 3.35 : 2.8,
        0,
        2 * Math.PI,
      );
      if (!light) {
        ctx.fillStyle = "rgba(244,239,231,0.10)";
      } else {
        ctx.fillStyle =
          mode === "mono"
            ? "#fff6e8"
            : `rgb(${boost(data[k])}, ${boost(data[k + 1])}, ${boost(data[k + 2])})`;
        ctx.globalAlpha = Math.min(1, 0.5 + alpha / 320);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  character: Character;
  mode?: DisplayMode;
  playing?: boolean;
  loop?: boolean;
};

export default function CharacterButton({
  character,
  mode = "colour",
  playing = true,
  loop = false,
  children,
  className = "",
  ...props
}: Props) {
  const strip = useRef<HTMLCanvasElement>(null);
  const { frames, fps } = cast[character];

  useEffect(() => {
    const canvas = strip.current;

    if (!canvas) return;
    const sprite = new Image();

    sprite.onload = () => {
      paintStrip(canvas, sprite, character, mode);
      canvas.dataset.ready = "true";
    };
    sprite.src = assetPath("/media/motion/" + cast[character].strip + ".webp");

    return () => {
      sprite.onload = null;
    };
  }, [character, mode]);

  const replay = () => {
    const animation = strip.current?.getAnimations()[0];

    if (playing && animation?.playState === "finished") animation.play();
  };

  return (
    <button
      type="button"
      onFocus={replay}
      onPointerEnter={replay}
      {...props}
      className={`${styles.button} ${className}`}
      data-playing={playing}
    >
      <span aria-hidden="true" className={styles.display}>
        <Search className={styles.fallback} size={19} strokeWidth={1.6} />
        <canvas
          key={character}
          ref={strip}
          className={styles.strip}
          height={size}
          style={{
            width: frames * 100 + "%",
            animationDuration: frames / fps + "s",
            animationTimingFunction: `steps(${frames}, jump-none)`,
            animationIterationCount: loop ? "infinite" : 2,
            animationDirection:
              character === "observer" ? "normal" : "alternate",
          }}
          width={size * frames}
        />
      </span>
      <span>{children}</span>
    </button>
  );
}
