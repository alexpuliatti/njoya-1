// Local navigation studies. Reads the existing Pages export, never writes to the app.
const { createServer } = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const app = path.resolve(__dirname, "../../njoya-studio");
const out = path.join(app, "out");
const port = Number(process.env.PORT ?? 4176);
const files = new Set([
  "index.html",
  "review.css",
  "menus.css",
  "review.js",
  "menus.js",
  "site.css",
]);
const types = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css",
  json: "application/json",
  txt: "text/plain",
  avif: "image/avif",
  webp: "image/webp",
  png: "image/png",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  woff2: "font/woff2",
  jpg: "image/jpeg",
  mp4: "video/mp4",
};
if (!fs.existsSync(path.join(out, "work/index.html")))
  throw Error("Build the Pages export at the site root first.");
const content = (name) => require(path.join(app, "content", name + ".json"));
const preview = (image) => image.previewSrc ?? image.src;
const deck = content("52-plus-2-product");
const lab = (name) => preview(content("lab/" + name).gallery[0]);
const cover = (name) => preview(content("work/" + name).cover);
const about = content("about");
const art = {
  cards: deck.cards.map((c) => preview(c.image)),
  film: [
    [cover("pleats-please-issey-miyake-june-2026"), cover("naomi-in-fashion")],
    [lab("brides-de-galaxy"), lab("venture-within")],
    [cover("52-plus-2-exhibition"), preview(deck.poster)],
    [preview(about.portrait), preview(about.team[0].image)],
  ],
};
const shared = new Map([
  ["/study/geist.woff2", path.join(app, "assets/fonts/geist-variable.woff2")],
]);
for (const src of [...art.cards, ...art.film.flat()]) {
  if (!/^\/media\/images\/[\w-]+\.(?:webp|avif)$/.test(src))
    throw Error("Expected prepared artwork");
  shared.set(src, path.join(app, "public", src));
}
createServer(async (req, res) => {
  const finish = (code, msg = "") => {
    res.writeHead(code);
    res.end(msg);
  };
  if (!["GET", "HEAD"].includes(req.method)) return finish(405);
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader(
    "Content-Security-Policy",
    "connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; form-action 'none'",
  );
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    const route = decodeURIComponent(url.pathname);
    if (route.includes("\0")) return finish(400);
    if (route === "/study/art.json") {
      res.setHeader("Content-Type", "application/json");
      return finish(200, JSON.stringify(art));
    }
    const study = route.startsWith("/study/");
    const name =
      route.slice(study ? 7 : 1) + (route.endsWith("/") ? "index.html" : "");
    if (study && !files.has(name) && !shared.has(route)) return finish(404);
    const root = study ? __dirname : out;
    const file = shared.get(route) ?? path.resolve(root, name);
    if (!shared.has(route) && !file.startsWith(root + path.sep))
      return finish(404);
    const type = path.extname(file).slice(1);
    if (!Object.hasOwn(types, type)) return finish(404);
    const info = await fs.promises.stat(file);
    if (!info.isFile()) return finish(404);
    res.setHeader("Content-Type", types[type]);
    if (type === "html" && !study) {
      // Skip the one-time cover, and hide the two native menus for comparison.
      const html = await fs.promises.readFile(file, "utf8");
      return finish(
        200,
        html.replace(
          "</head>",
          '<link rel="stylesheet" href="/study/site.css"><script>document.documentElement.dataset.njoyaIntro="skip"</script></head>',
        ),
      );
    }
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2]
      ? Math.min(info.size - 1, Number(range[2]))
      : info.size - 1;
    if (start > end || start >= info.size) return finish(416);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Length", end - start + 1);
    if (range)
      res.setHeader(
        "Content-Range",
        "bytes " + start + "-" + end + "/" + info.size,
      );
    res.writeHead(range ? 206 : 200);
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(file, { start, end });
    res.on("close", () => stream.destroy());
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  } catch {
    finish(404);
  }
}).listen(port, "127.0.0.1", () =>
  console.log("Njoya · http://127.0.0.1:" + port + "/study/"),
);
