import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  aboutSchema,
  categorySchema,
  collectionSchema,
  deckSchema,
  homeSchema,
  labSchema,
  siteSchema,
  workSchema,
  responsiveMediaSchema,
} from "../lib/content/schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const content = path.join(root, "content");
const read = async (file) =>
  JSON.parse(await fs.readFile(path.join(content, file), "utf8"));
async function records(folder, schema) {
  const files = (await fs.readdir(path.join(content, folder))).filter((file) =>
    file.endsWith(".json"),
  );
  return Promise.all(
    files.map(async (file) => {
      try {
        const record = schema.parse(await read(`${folder}/${file}`));
        if (file !== `${record.slug}.json`)
          throw new Error("Filename must match the record slug");
        return record;
      } catch (error) {
        throw new Error(`${folder}/${file}: ${error.message}`);
      }
    }),
  );
}
export async function validateContent({ checkMedia = true } = {}) {
  const [works, collections, lab, categories, home, about] = await Promise.all([
    records("work", workSchema),
    records("collections", collectionSchema),
    records("lab", labSchema),
    read("categories.json").then((value) =>
      z.array(categorySchema).min(1).parse(value),
    ),
    read("home.json").then((value) => homeSchema.parse(value)),
    read("about.json").then((value) => aboutSchema.parse(value)),
    read("site.json").then((value) => siteSchema.parse(value)),
  ]);
  const ids = new Set();
  const slugs = new Set();
  const urls = new Set();
  const imagePaths = new Set();
  const videoPaths = new Set();
  const media = z
    .object({ images: z.record(responsiveMediaSchema) })
    .parse(await read("media-variants.json")).images;
  const categoryIds = new Set(categories.map((category) => category.id));
  if (categoryIds.size !== categories.length)
    throw new Error("Duplicate category IDs");
  const addImage = (image) => {
    if (image) {
      const id = path.basename(image.src).split(/[.-]/)[0];
      const responsive = media[id];
      if (!responsive)
        throw new Error(`Missing responsive media: ${image.src}`);
      if (
        image.src !== responsive.fallback.src ||
        image.previewSrc !== responsive.variants[0].src
      )
        throw new Error(
          `Outdated image reference: ${image.src}. Run npm run media:prepare.`,
        );
      if (
        image.width !== responsive.width ||
        image.height !== responsive.height
      )
        throw new Error(`Incorrect original dimensions: ${image.src}`);
      imagePaths.add(image.src);
      imagePaths.add(image.previewSrc);
      responsive.variants.forEach((variant) => imagePaths.add(variant.src));
    }
  };
  for (const work of works) {
    if (ids.has(work.id) || slugs.has(work.slug))
      throw new Error(`Duplicate ID or slug: ${work.title}`);
    ids.add(work.id);
    slugs.add(work.slug);
    for (const category of work.categories)
      if (!categoryIds.has(category))
        throw new Error(`Unknown category on ${work.slug}`);
    for (const url of work.legacyUrls) {
      if (urls.has(url)) throw new Error(`Duplicate legacy URL ${url}`);
      urls.add(url);
    }
    addImage(work.cover);
    if (work.previewVideoSrc) videoPaths.add(work.previewVideoSrc);
    for (const entry of work.gallery) {
      if (entry.type !== "video") addImage(entry);
      else if ("src" in entry) {
        videoPaths.add(entry.src);
        if (entry.previewVideoSrc) videoPaths.add(entry.previewVideoSrc);
        addImage(entry.poster);
      }
    }
  }
  for (const collection of collections) {
    for (const id of collection.workIds)
      if (!ids.has(id))
        throw new Error(`Broken collection link: ${collection.slug} -> ${id}`);
    addImage(collection.cover);
  }
  for (const category of categories) {
    if (!ids.has(category.coverWorkId))
      throw new Error(`Unknown category cover: ${category.id}`);
    addImage(category.cover);
  }
  const featuredIds = home.featured
    .flatMap((slot) => slot.projects.map((project) => project.workId));
  if (new Set(featuredIds).size !== featuredIds.length)
    throw new Error("Duplicate homepage projects");
  for (const id of featuredIds)
    if (!ids.has(id)) throw new Error(`Unknown featured work ID: ${id}`);
  for (const slot of home.featured)
    for (const project of slot.projects) {
      const work = works.find((work) => work.id === project.workId);
      if (!work.categories.includes(slot.category))
        throw new Error(`Homepage project ${work.slug} is not in ${slot.category}`);
    }
  const deck = deckSchema.parse(await read("52-plus-2-product.json"));
  addImage(deck.poster);
  deck.cards.forEach(({ image }) => addImage(image));
  videoPaths.add(deck.opening);
  videoPaths.add(deck.film);
  addImage(about.portrait);
  about.team.forEach((person) => addImage(person.image));
  lab.forEach((entry) => {
    entry.gallery.forEach(addImage);
    entry.project?.sketches?.forEach(addImage);
    entry.project?.making?.forEach(addImage);
    entry.project?.result?.forEach(addImage);
  });
  const routes = z.record(z.string()).parse(await read("legacy-routes.json"));
  for (const [oldUrl, destination] of Object.entries(routes)) {
    const work = works.find(
      (work) => destination === `/work/projects/${work.slug}`,
    );
    if (!work || !work.legacyUrls.includes(oldUrl))
      throw new Error(`Invalid legacy route ${oldUrl}`);
  }
  if (Object.keys(routes).length !== urls.size)
    throw new Error("Legacy route map is out of sync");
  for (const [id, image] of Object.entries(media)) {
    let previousWidth = 0;
    for (const variant of image.variants) {
      if (
        variant.width <= previousWidth ||
        variant.width > image.width ||
        !variant.src.endsWith(`.${image.format}`)
      )
        throw new Error(`Invalid responsive widths or format: ${id}`);
      previousWidth = variant.width;
    }
    if (
      image.fallback.width !== previousWidth ||
      !image.fallback.src.endsWith(".webp")
    )
      throw new Error(`Missing full-size WebP fallback: ${id}`);
  }
  if (checkMedia)
    await Promise.all(
      [...imagePaths, ...videoPaths].map(async (url) => {
        try {
          if (!(await fs.stat(path.join(root, "public", url))).size)
            throw new Error("Empty image");
        } catch {
          throw new Error(
            `Missing prepared media: ${url}. Prepare the referenced image or video.`,
          );
        }
      }),
    );
  return {
    works,
    collections,
    lab: lab.filter((entry) => entry.published),
    categories,
    home,
    imageFiles: imagePaths.size,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = await validateContent();
  console.log(
    `Validated ${result.works.length} works, ${result.collections.length} collections, ${result.imageFiles} local image files, and all legacy routes.`,
  );
}
