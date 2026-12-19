// Génère, à partir des images sources dans images-src/, des variantes WebP
// pré-calculées dans public/img/ — pour ne plus jamais dépendre de
// l'optimisation à la volée de Vercel (/_next/image), dont le quota gratuit
// (5000 transformations) est limité. Voir image-loader.js pour la façon dont
// next/image retrouve ensuite ces fichiers.
//
// Lancé automatiquement avant chaque build ("prebuild" dans package.json),
// idempotent : un fichier déjà à jour (comparaison des dates de modification)
// n'est pas régénéré.
import { readdir, mkdir, stat } from "node:fs/promises";
import { join, relative, dirname, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(__dirname, "..", "images-src");
const OUT_DIR = join(__dirname, "..", "public", "img");

const WIDTHS = [640, 1080, 1600];
const QUALITY = 78;
const EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

async function listImagesRecursive(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listImagesRecursive(full)));
    } else if (EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      files.push(full);
    }
  }
  return files;
}

async function mtimeOrNull(path) {
  try {
    return (await stat(path)).mtimeMs;
  } catch {
    return null;
  }
}

async function optimizeOne(srcPath) {
  const rel = relative(SRC_DIR, srcPath);
  const relDir = dirname(rel);
  const name = basename(rel, extname(rel));
  const outDir = relDir === "." ? OUT_DIR : join(OUT_DIR, relDir);
  await mkdir(outDir, { recursive: true });

  const srcMtime = await mtimeOrNull(srcPath);
  const image = sharp(srcPath);
  const metadata = await image.metadata();
  const originalWidth = metadata.width ?? Math.max(...WIDTHS);

  // On génère toujours un fichier pour CHAQUE largeur cible (le loader
  // (image-loader.js) s'appuie sur ces noms fixes) : pour une image source
  // plus petite qu'une largeur cible, le fichier est calé sur la taille
  // réelle de l'image (jamais d'agrandissement), mais il existe quand même
  // sous ce nom pour que le loader ne pointe jamais vers un fichier absent.
  let generated = 0;
  let skipped = 0;
  for (const targetWidth of WIDTHS) {
    const outPath = join(outDir, `${name}-${targetWidth}.webp`);
    const outMtime = await mtimeOrNull(outPath);
    if (outMtime !== null && srcMtime !== null && outMtime >= srcMtime) {
      skipped++;
      continue;
    }
    const effectiveWidth = Math.min(targetWidth, originalWidth);
    await sharp(srcPath)
      .resize({ width: effectiveWidth, withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toFile(outPath);
    generated++;
  }
  return { rel, generated, skipped };
}

async function main() {
  let images;
  try {
    images = await listImagesRecursive(SRC_DIR);
  } catch (e) {
    if (e.code === "ENOENT") {
      console.log("optimize-images: aucun dossier images-src/, rien à faire.");
      return;
    }
    throw e;
  }

  if (images.length === 0) {
    console.log("optimize-images: images-src/ est vide, rien à faire.");
    return;
  }

  let totalGenerated = 0;
  let totalSkipped = 0;
  for (const srcPath of images) {
    const { rel, generated, skipped } = await optimizeOne(srcPath);
    totalGenerated += generated;
    totalSkipped += skipped;
    if (generated > 0) {
      console.log(`optimize-images: ${rel} -> ${generated} variante(s) générée(s)${skipped ? `, ${skipped} déjà à jour` : ""}`);
    }
  }
  console.log(
    `optimize-images: terminé — ${totalGenerated} variante(s) générée(s), ${totalSkipped} déjà à jour.`,
  );
}

main().catch((e) => {
  console.error("optimize-images: échec", e);
  process.exit(1);
});
