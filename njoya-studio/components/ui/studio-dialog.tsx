"use client";

import type {
  DialogHTMLAttributes,
  HTMLAttributes,
  ReactNode,
  RefObject,
} from "react";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";

import { startProjectTransition } from "./project-transition";
import { StudioCloseButton } from "./studio-button";

type MorphSource = { image: HTMLImageElement; instant?: boolean };
type DialogContextValue = {
  close: (instant?: boolean) => void;
  panelRef: RefObject<HTMLDivElement>;
  heroRef: RefObject<HTMLDivElement>;
};
const DialogContext = createContext<DialogContextValue | null>(null);
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function useStudioDialog() {
  const context = useContext(DialogContext);

  if (!context)
    throw new Error("StudioDialog parts need a StudioDialog parent.");

  return context;
}

/** Native modality and focus handling, with an optional shared-image transition. */
export function StudioDialog({
  children,
  onClose,
  source,
  instant = false,
  initialFocusRef,
  className = "",
  ...props
}: Omit<DialogHTMLAttributes<HTMLDialogElement>, "onClose"> & {
  children: ReactNode;
  onClose: () => void;
  source?: MorphSource;
  instant?: boolean;
  initialFocusRef?: RefObject<HTMLElement>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<(instant?: boolean) => void>(() => undefined);
  const onCloseRef = useRef(onClose);
  const sourceRef = useRef(source);
  const focusRef = useRef(initialFocusRef);
  const instantRef = useRef(instant);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const panel = panelRef.current;

    if (!dialog || !panel) return;
    const source = sourceRef.current;
    const hero = heroRef.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Set<Animation>();
    let closing = false;
    let disposed = false;
    let outsidePointerDown = false;
    const onPointerDown = (event: PointerEvent) => {
      outsidePointerDown = event.target === dialog;
    };
    const onBackdropClick = (event: MouseEvent) => {
      if (outsidePointerDown && event.target === dialog) closeRef.current();
    };
    const play = (
      element: HTMLElement,
      frames: Keyframe[],
      duration: number,
    ) => {
      const animation = element.animate(frames, {
        duration,
        easing: EASE,
        fill: "both",
      });

      animations.add(animation);

      return animation.finished.catch(() => undefined);
    };
    const stop = () => {
      animations.forEach((animation) => animation.cancel());
      animations.clear();
    };

    document.body.style.overflow = "hidden";
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("click", onBackdropClick);
    dialog.showModal();
    (
      focusRef.current?.current ??
      panel.querySelector<HTMLElement>("button, a[href], input")
    )?.focus({ preventScroll: true });
    const instant = instantRef.current || source?.instant || motion.matches;
    const transition =
      !instant && source && hero
        ? startProjectTransition(dialog, panel, hero, source.image)
        : undefined;

    if (!instant && !transition) {
      void play(
        panel,
        [
          { opacity: 0, transform: "translateY(10px) scale(0.99)" },
          { opacity: 1, transform: "none" },
        ],
        260,
      );
    }

    closeRef.current = async (immediate = false) => {
      if (closing) return;
      closing = true;
      if (instant || immediate || motion.matches) {
        onCloseRef.current();

        return;
      }
      dialog.dataset.closing = "true";
      if (transition) await transition.close();
      else {
        const opacity = getComputedStyle(panel).opacity;

        stop();
        await play(panel, [{ opacity }, { opacity: 0 }], 180);
      }
      if (!disposed) onCloseRef.current();
    };

    return () => {
      disposed = true;
      stop();
      transition?.dispose();
      delete dialog.dataset.closing;
      dialog.close();
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("click", onBackdropClick);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, []);

  const close = useCallback((instant = false) => closeRef.current(instant), []);

  return (
    <DialogContext.Provider value={{ close, panelRef, heroRef }}>
      <dialog
        {...props}
        ref={dialogRef}
        className={`studio-dialog ${className}`}
        onCancel={(event) => {
          // Escape belongs to the topmost dialog, including nested image zoom.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          close(true);
        }}
      >
        {children}
      </dialog>
    </DialogContext.Provider>
  );
}

export function StudioDialogPanel({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const { panelRef } = useStudioDialog();

  return (
    <div
      {...props}
      ref={panelRef}
      className={`studio-dialog-panel ${className}`}
    />
  );
}

export function StudioDialogHero({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const { heroRef } = useStudioDialog();

  return (
    <div
      {...props}
      ref={heroRef}
      className={`studio-dialog-hero ${className}`}
    />
  );
}

export function StudioDialogClose({
  label = "Close dialog",
}: {
  label?: string;
}) {
  const { close } = useStudioDialog();

  return (
    <StudioCloseButton
      label={label}
      onClick={(event) => close(event.detail === 0)}
    />
  );
}
