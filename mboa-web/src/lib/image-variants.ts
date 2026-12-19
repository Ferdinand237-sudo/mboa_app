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
    // Le fichier arrive déjà recadré à 1200px max côté sélection (voir
    // compresserImage dans photo-picker.tsx) : plusieurs largeurs cibles
    // tombent donc souvent sur la même largeur effective une fois bornées
    // par originalWidth (ex. 1080 et 1600 qui donnent toutes les deux
    // originalWidth sur une photo déjà à 900px). On ne encode qu'une fois
    // par largeur effective distincte, et on réutilise le même blob pour
    // les largeurs cibles qui coïncident — moitié moins d'encodages/uploads
    // dans le cas courant (photo de téléphone en portrait).
    const effectiveWidths = VARIANT_WIDTHS.map((w) => Math.min(w, originalWidth));
    const uniqueWidths = [...new Set(effectiveWidths)];

    const uniqueBlobs = await Promise.all(
      uniqueWidths.map(async (effectiveWidth) => {
        const effectiveHeight = Math.round((effectiveWidth / originalWidth) * originalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = effectiveWidth;
        canvas.height = effectiveHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Contexte canvas indisponible.");
        ctx.drawImage(bitmap, 0, 0, effectiveWidth, effectiveHeight);
        return encodeCanvas(canvas, format);
      }),
    );
    const blobByEffectiveWidth = new Map(uniqueWidths.map((w, i) => [w, uniqueBlobs[i]]));

    const variants: ImageVariantBlob[] = VARIANT_WIDTHS.map((targetWidth, i) => ({
      width: targetWidth,
      blob: blobByEffectiveWidth.get(effectiveWidths[i])!,
    }));

    return { width: originalWidth, height: originalHeight, format, variants };
  } finally {
    bitmap.close();
  }
}
