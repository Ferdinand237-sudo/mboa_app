// Génère, dans le navigateur, plusieurs variantes redimensionnées d'une
// image choisie par l'utilisateur (photo de logement, d'article, de
// profil...) — l'équivalent côté upload de scripts/optimize-images.mjs
// (images statiques du site). Zéro coût serveur : tout se fait avant
// l'envoi à Supabase Storage.
import { ENCODE_QUALITY, VARIANT_WIDTHS } from "@/lib/image-config";

export type ImageVariantBlob = { width: number; blob: Blob };

export type ProcessedImage = {
  width: number;
  height: number;
  format: "webp" | "jpeg";
  variants: ImageVariantBlob[];
};

let webpSupportPromise: Promise<boolean> | null = null;

// Certains navigateurs (anciens Safari notamment) ne savent pas encoder du
// WebP via canvas. On détecte une seule fois, puis on bascule tout le
// pipeline en JPEG si besoin — jamais de mélange de formats sur une même
// image.
function supportsWebpEncoding(): Promise<boolean> {
  if (!webpSupportPromise) {
    webpSupportPromise = new Promise((resolve) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      canvas.toBlob((blob) => resolve(blob !== null && blob.type === "image/webp"), "image/webp");
    });
  }
  return webpSupportPromise;
}

function encodeCanvas(canvas: HTMLCanvasElement, format: "webp" | "jpeg"): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Échec de l'encodage de l'image."));
      },
      format === "webp" ? "image/webp" : "image/jpeg",
      ENCODE_QUALITY,
    );
  });
}

export async function processImage(file: File): Promise<ProcessedImage> {
  // imageOrientation: "from-image" applique la rotation EXIF du téléphone
  // avant tout traitement — sans ça, les photos prises en portrait sur
  // mobile ressortent couchées.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width: originalWidth, height: originalHeight } = bitmap;
  const format: "webp" | "jpeg" = (await supportsWebpEncoding()) ? "webp" : "jpeg";

  try {
    const variants: ImageVariantBlob[] = [];
    for (const targetWidth of VARIANT_WIDTHS) {
      const effectiveWidth = Math.min(targetWidth, originalWidth);
      const effectiveHeight = Math.round((effectiveWidth / originalWidth) * originalHeight);

      const canvas = document.createElement("canvas");
      canvas.width = effectiveWidth;
      canvas.height = effectiveHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Contexte canvas indisponible.");
      ctx.drawImage(bitmap, 0, 0, effectiveWidth, effectiveHeight);

      const blob = await encodeCanvas(canvas, format);
      variants.push({ width: targetWidth, blob });
    }

    return { width: originalWidth, height: originalHeight, format, variants };
  } finally {
    bitmap.close();
  }
}
