export const studies = [
  ["cast", "The cast"],
  ["proof", "Proof marks"],
  ["swatches", "Swatch book"],
  ["lights", "Light board"],
  ["film", "Contact sheet"],
  ["guide", "The guide"],
];
export const sections = [
  ["Work", "/work/"],
  ["Lab", "/lab/"],
  ["Objects", "/products/"],
  ["About", "/about/"],
];
const art = await fetch("/study/art.json").then((res) => res.json());
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const number = (i) => String(i + 1).padStart(2, "0");
const tile = (what, css = "") =>
  '<span aria-hidden="true" class="' + css + '">' + what + "</span>";
const svg = (view, paths, fit = "xMidYMid meet") =>
  '<svg aria-hidden="true" viewBox="' +
  view +
  '" preserveAspectRatio="' +
  fit +
  '" fill="none">' +
  paths +
  "</svg>";
const photo = (src) => '<img draggable="false" alt="" src="' + src + '">';
const cast = [
  tile("", "actor builder"),
  tile("", "actor explorer"),
  tile([2, 4, 1].map((i) => photo(art.cards[i])).join(""), "hand"),
  tile("", "actor observer"),
];
const proofMark = svg(
  "0 0 130 56",
  '<path d="M92 7C53 1 5 10 4 31s48 25 89 19 41-29 20-39C85 0 48 3 28 10" pathLength="1"/>',
  "none",
);
const shapes = [
  '<path d="M2 5Q2 1 7 1H88L102 15V49Q102 53 98 53H6Q2 53 2 49Z"/>',
  '<path d="M26 1H77A26 26 0 0 1 77 53H26A26 26 0 0 1 26 1Z"/>',
  '<path d="M2 2H102V9L97 13 102 17 97 21 102 25 97 29 102 33 97 37 102 41 97 45 102 49V52H2L7 48 2 44 7 40 2 36 7 32 2 28 7 24 2 20 7 16 2 12 7 8Z"/>',
  '<path d="M20 1H84L103 27 84 53H20L1 27Z"/>',
];
const alpha = {
  W: [17, 17, 17, 17, 21, 21, 10],
  O: [14, 17, 17, 17, 17, 17, 14],
  R: [30, 17, 17, 30, 20, 18, 17],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  J: [7, 2, 2, 2, 2, 18, 12],
  E: [31, 16, 16, 30, 16, 16, 31],
  C: [14, 17, 16, 16, 16, 17, 14],
  T: [31, 4, 4, 4, 4, 4, 4],
  S: [15, 16, 16, 14, 1, 1, 30],
  U: [17, 17, 17, 17, 17, 17, 14],
};
function lamps(label) {
  const circles = [];
  [...label.toUpperCase()].forEach((ch, n) =>
    alpha[ch].forEach((bits, y) => {
      for (let x = 0; x < 5; x++)
        if (bits & (16 >> x))
          circles.push(
            '<circle cx="' +
              (1.5 + 3 * (6 * n + x)) +
              '" cy="' +
              (1.5 + 3 * y) +
              '" r="1.16"/>',
          );
    }),
  );
  return svg("0 0 " + (label.length * 18 - 3) + " 21", circles.join(""));
}
function item(style, i) {
  const label = sections[i][0];
  const text = '<span class="name">' + label + "</span>";
  switch (style) {
    case "cast":
      return tile(cast[i], "portrait") + text;
    case "proof":
      return text + tile(number(i), "folio") + proofMark;
    case "swatches":
      return (
        '<span class="sample">' +
        svg("0 0 104 54", shapes[i]) +
        text +
        "</span>"
      );
    case "lights":
      return tile(lamps(label), "bulbs") + text;
    case "film":
      return tile(art.film[i].map(photo).join(""), "takes") + text;
    case "guide":
      return tile("", "station") + text;
  }
}

// Translate the original eight-pose walking strips. A reversal starts exactly
// where the current step is, even if a different label is crossed mid-stride.
function walkingGuide(nav, links) {
  const walker = document.createElement("span");
  walker.className = "walker";
  walker.setAttribute("aria-hidden", "true");
  walker.innerHTML = "<i></i>";
  nav.append(walker);
  let frame = 0,
    x = null,
    destination = 0;
  const place = (i, still = false) => {
    destination = i;
    const target = links[i].offsetLeft + links[i].offsetWidth / 2;
    cancelAnimationFrame(frame);
    const start = x ?? target;
    const delta = target - start;
    const duration = Math.min(860, 260 + Math.abs(delta) * 1.6);
    const move = (value) => {
      x = value;
      walker.style.transform = "translate3d(" + x + "px,0,0)";
    };
    const stop = () => {
      walker.removeAttribute("data-direction");
      walker.style.removeProperty("--step");
      move(target);
    };
    if (still || reduced.matches || Math.abs(delta) < 1 || !nav.offsetWidth) {
      stop();
      return;
    }
    const time = performance.now();
    walker.dataset.direction = delta > 0 ? "right" : "left";
    const step = (now) => {
      const t = Math.max(0, (now - time) / duration);
      if (t >= 1) {
        stop();
        return;
      }
      const progress = t * t * (3 - 2 * t);
      move(start + delta * progress);
      walker.style.setProperty("--step", Math.floor((now - time) / 62) % 8);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  const observer = new ResizeObserver(() => place(destination, true));
  observer.observe(nav);
  return {
    place,
    remove() {
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}

export function menu(index, parent, go, current = 0) {
  const [style, title] = studies[index];
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", title);
  nav.className = "menu " + style;
  nav.innerHTML = sections
    .map(
      ([label, route], i) =>
        '<a href="#' +
        style +
        route +
        '" aria-label="' +
        label +
        '">' +
        item(style, i) +
        "</a>",
    )
    .join("");
  parent.replaceChildren(nav);
  const links = [...nav.querySelectorAll("a")];
  const guide = style === "guide" ? walkingGuide(nav, links) : null;
  let active = current,
    pointed = -1,
    focused = -1,
    previous = -2,
    timer;
  function paint(initial = false) {
    const target = pointed >= 0 ? pointed : focused >= 0 ? focused : active;
    links.forEach((link, i) => {
      if (active === i) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      link.classList.toggle("on", i === target);
    });
    if (previous !== target || initial)
      guide?.place(Math.max(0, target), initial);
    previous = target;
  }
  links.forEach((link, i) => {
    link.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "touch") return;
      clearTimeout(timer);
      pointed = i;
      paint();
    });
    link.addEventListener("focus", () => {
      if (link.matches(":focus-visible")) {
        focused = i;
        paint();
      }
    });
    link.addEventListener("blur", () => {
      focused = -1;
      paint();
    });
    link.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
        return;
      e.preventDefault();
      go(index, i);
    });
  });
  nav.addEventListener("pointerleave", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      pointed = -1;
      paint();
    }, 60);
  });
  paint(true);
  return {
    select(i) {
      active = i;
      paint();
    },
    destroy() {
      clearTimeout(timer);
      guide?.remove();
      nav.remove();
    },
  };
}
