/** Turn an article into Canva elements: a heading, a description, its key stats and its cover image. */
import type { ImageMimeType } from "@canva/asset";
import { upload } from "@canva/asset";
import type { addElementAtCursor, addElementAtPoint } from "@canva/design";
import type { Article } from "./api";

export type AddElement = typeof addElementAtPoint | typeof addElementAtCursor;

const MIME: readonly ImageMimeType[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/svg+xml",
  "image/heic",
  "image/tiff",
];

/** Canva needs the image's type before it uploads it; Polar Rank serves covers as PNG, JPEG or WebP. */
export async function imageMimeType(url: string): Promise<ImageMimeType> {
  const res = await fetch(url, { method: "HEAD" });
  if (!res.ok) throw new Error(`The cover image answered ${res.status}`);
  const type =
    (res.headers.get("content-type") ?? "").split(";", 1)[0]?.trim() ?? "";
  const mime = MIME.find((m) => m === type);
  if (!mime) throw new Error(`Canva can't use a ${type || "typeless"} image`);
  return mime;
}

export type StatLabels = {
  keyword: (keyword: string) => string;
  searches: (n: number) => string;
  words: (n: number) => string;
  published: (date: Date) => string;
};

/** One line per stat Polar Rank has, joined with a middle dot. */
export function statsLine(article: Article, labels: StatLabels): string {
  const parts = [labels.keyword(article.keyword)];
  if (article.searchVolume) parts.push(labels.searches(article.searchVolume));
  if (article.wordCount) parts.push(labels.words(article.wordCount));
  if (article.publishedAt)
    parts.push(labels.published(new Date(article.publishedAt)));
  return parts.join(" · ");
}

export async function addTitle(add: AddElement, article: Article) {
  await add({
    type: "text",
    children: [article.title],
    fontSize: 48,
    fontWeight: "bold",
  });
}

export async function addDescription(add: AddElement, article: Article) {
  if (!article.metaDescription) return;
  await add({
    type: "text",
    children: [article.metaDescription],
    fontSize: 24,
  });
}

export async function addStats(add: AddElement, text: string) {
  await add({ type: "text", children: [text], fontSize: 18 });
}

/** Upload the cover to the user's Canva uploads and place it; resolves once Canva has the file. */
export async function addCover(add: AddElement, article: Article) {
  if (!article.coverImageUrl) return;
  const asset = await upload({
    type: "image",
    name: article.title.slice(0, 255),
    url: article.coverImageUrl,
    thumbnailUrl: article.coverImageUrl,
    mimeType: await imageMimeType(article.coverImageUrl),
    // Polar Rank covers can carry an AI-generated illustration.
    aiDisclosure: "app_generated",
  });
  await add({
    type: "image",
    ref: asset.ref,
    altText: { text: article.title, decorative: false },
  });
  await asset.whenUploaded();
}
