import { projectCrop } from "@/lib/project-crop.mjs";

const travel = {
  duration: 500,
  easing: "cubic-bezier(0.32, 0.72, 0, 1)",
};

function visible(box: DOMRect) {
  return (
    box.width > 0 &&
    box.height > 0 &&
    box.bottom > 0 &&
    box.top < window.innerHeight &&
    box.right > 0 &&
    box.left < window.innerWidth
  );
}

function measure(frame: HTMLElement, image: HTMLImageElement, aspect: number) {
  const box = frame.getBoundingClientRect();
  const position = getComputedStyle(image).objectPosition.split(" ")[1];
  const alignY = parseFloat(position) / 100 || 0;

  return {
    box,
    radius: getComputedStyle(frame).borderTopLeftRadius,
    photo: projectCrop(box, image.getBoundingClientRect(), aspect, alignY),
  };
}

type View = ReturnType<typeof measure>;

// A playing Motion preview can differ from its cover. Fade its current frame
// into the photograph without starting a second video player.
function previewFrame(card: HTMLElement) {
  const video = card.querySelector("video");

  if (!video || video.readyState < 2) return;
  const { opacity, objectPosition } = getComputedStyle(video);

  if (!Number(opacity)) return;
  const frame = document.createElement("canvas");
  const context = frame.getContext("2d");

  if (!context) return;
  frame.width = video.videoWidth;
  frame.height = video.videoHeight;
  context.drawImage(video, 0, 0);
  Object.assign(frame.style, {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition,
    opacity,
  });

  return frame;
}

/** The clipping frame changes shape, while the photograph only moves and
 * scales uniformly. Both tracks share one easing curve in both directions. */
export function startProjectTransition(
  dialog: HTMLDialogElement,
  panel: HTMLElement,
  hero: HTMLElement,
  source: HTMLImageElement,
) {
  const card = source.closest<HTMLElement>(".project-card-media");
  const target = hero.querySelector("img");

  if (!card || !target || !source.naturalWidth || !source.naturalHeight) return;
  const aspect = source.naturalWidth / source.naturalHeight;
  const start = measure(card, source, aspect);
  const end = measure(hero, target, aspect);

  if (!visible(start.box) || !visible(end.box)) return;
  const previousCard = card.style.visibility;
  const previousHero = hero.style.visibility;
  const content = panel.querySelectorAll<HTMLElement>(
    ".project-dialog-toolbar, .project-dialog-information, .project-dialog-gallery",
  );
  const animations = new Set<Animation>();
  const play = (
    el: HTMLElement,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) => {
    const animation = el.animate(frames, { fill: "both", ...options });

    animations.add(animation);
    animation.finished.catch(() => {});

    return animation;
  };
  const fade = (
    el: HTMLElement,
    from: number,
    to: number,
    duration: number,
    delay = 0,
  ) =>
    play(el, [{ opacity: from }, { opacity: to }], {
      duration,
      delay,
      easing: "ease-out",
    });
  const stop = () => {
    animations.forEach((animation) => animation.cancel());
    animations.clear();
  };
  const proxy = document.createElement("div");
  const photo = new Image();

  proxy.className = "studio-morph-proxy";
  proxy.setAttribute("aria-hidden", "true");
  photo.alt = "";
  photo.src = source.currentSrc || source.src;
  proxy.append(photo);

  // Carry the home caption and shade along the bottom of the moving frame.
  const label = card.querySelector(".project-card-info");
  const shade = card.querySelector(".project-card-shade");
  const overlay = document.createElement("div");
  const preview = previewFrame(card);

  if (preview) overlay.append(preview);
  if (label && shade) overlay.append(shade.cloneNode(), label.cloneNode(true));
  proxy.append(overlay);
  const move = (from: View, to: View, returning: boolean) => {
    const width = Math.max(from.box.width, to.box.width);
    const height = Math.max(from.box.height, to.box.height);
    const photoWidth = Math.max(from.photo.width, to.photo.width);
    const frameAt = ({ box, radius }: View) => ({
      transform: `translate3d(${box.left}px, ${box.top}px, 0)`,
      clipPath: `inset(0px ${width - box.width}px ${height - box.height}px 0px round ${radius})`,
    });
    const photoAt = ({ photo }: View) => ({
      transform: `translate3d(${photo.x}px, ${photo.y}px, 0) scale(${photo.width / photoWidth})`,
    });

    proxy.style.width = `${width}px`;
    proxy.style.height = `${height}px`;
    photo.style.width = `${photoWidth}px`;
    photo.style.height = `${photoWidth / aspect}px`;
    if (overlay.childElementCount) {
      const cardBox = returning ? to.box : from.box;

      overlay.style.width = `${width}px`;
      overlay.style.height = `${cardBox.height}px`;
      if (preview) preview.style.width = `${cardBox.width}px`;
      play(
        overlay,
        [from, to].map(({ box }) => ({
          transform: `translateY(${box.height - cardBox.height}px)`,
        })),
        travel,
      );
      if (returning) fade(overlay, 0, 1, 170, 310);
      else fade(overlay, 1, 0, 110);
    }
    play(photo, [photoAt(from), photoAt(to)], travel);

    return play(proxy, [frameAt(from), frameAt(to)], travel);
  };

  let closing = false;
  let disposed = false;

  dialog.dataset.morph = "true";
  card.style.visibility = "hidden";
  hero.style.visibility = "hidden";
  dialog.append(proxy);
  fade(panel, 0, 1, 190, 65);
  content.forEach((el) => fade(el, 0, 1, 250, 300));
  const opening = move(start, end, false);

  // A fixed moving frame can't track a scrolling or resized destination.
  const settle = () => {
    if (closing || !proxy.isConnected) return;
    animations.forEach((animation) => animation.finish());
  };

  panel.addEventListener("scroll", settle, { once: true });
  window.addEventListener("resize", settle, { once: true });

  // Decode in parallel. On a slow connection keep the already loaded card
  // image inside the scrolling hero until its larger replacement is ready.
  void opening.finished.then(
    () => {
      if (disposed || closing) return;
      hero.style.visibility = previousHero;
      proxy.remove();
      if (target.complete && target.naturalWidth) return;
      photo.getAnimations().forEach((animation) => animation.cancel());
      photo.style.cssText = "position:absolute;inset:0;pointer-events:none";
      hero.prepend(photo);
      void target.decode().then(
        () => {
          if (!closing) photo.remove();
        },
        () => {},
      );
    },
    () => {},
  );

  const close = async () => {
    closing = true;
    const from = measure(hero, target, aspect);
    const to = measure(card, source, aspect);
    const canReturn = visible(from.box) && visible(to.box) && card.isConnected;

    if (canReturn && opening.playState === "running") {
      // A quick second click should retrace the in-flight crop from this frame.
      dialog.dataset.morph = "reversing";
      animations.forEach((animation) => {
        animation.reverse();
        animation.finished.catch(() => {});
      });
      await opening.finished.catch(() => undefined);

      return;
    }
    const opacity = Number(getComputedStyle(panel).opacity);
    const opacities = Array.from(content, (el) =>
      Number(getComputedStyle(el).opacity),
    );

    stop();
    if (!canReturn) {
      card.style.visibility = previousCard;
      hero.style.visibility = previousHero;
      proxy.remove();
      delete dialog.dataset.morph;
      await fade(panel, opacity, 0, 180).finished.catch(() => undefined);

      return;
    }
    content.forEach((el, i) => fade(el, opacities[i], 0, 100));
    fade(panel, opacity, 0, 170, 100);
    hero.style.visibility = "hidden";
    preview?.remove();
    photo.style.cssText = "";
    photo.src = target.naturalWidth ? target.currentSrc : source.currentSrc;
    proxy.prepend(photo);
    dialog.append(proxy);
    await move(from, to, true).finished.catch(() => undefined);
  };

  return {
    close,
    dispose() {
      disposed = true;
      panel.removeEventListener("scroll", settle);
      window.removeEventListener("resize", settle);
      stop();
      proxy.remove();
      photo.remove();
      card.style.visibility = previousCard;
      hero.style.visibility = previousHero;
      delete dialog.dataset.morph;
    },
  };
}
