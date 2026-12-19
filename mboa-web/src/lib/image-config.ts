// Configuration partagée du pipeline d'upload d'images optimisées côté
// navigateur (voir image-variants.ts et upload-image.ts). Les photos
// envoyées par les utilisateurs (logements, articles, profils, boutiques)
// sont redimensionnées et converties en WebP dans le navigateur avant
// l'upload vers Supabase Storage — aucune optimisation à la volée côté
// serveur, donc aucune transformation Vercel consommée.

// Mêmes largeurs que scripts/optimize-images.mjs (images statiques du
// site), pour rester cohérent sur tout le projet.
export const VARIANT_WIDTHS = [640, 1080, 1600] as const;
export type VariantWidth = (typeof VARIANT_WIDTHS)[number];

// Qualité d'encodage canvas (0-1), équivalent du quality 78/100 de sharp.
export const ENCODE_QUALITY = 0.78;

// Garde-fou avant de décoder un fichier choisi par l'utilisateur.
export const MAX_INPUT_SIZE = 20 * 1024 * 1024; // 20 Mo

// Nouveau bucket dédié à ce pipeline : ne touche jamais aux buckets
// existants (logements, articles, profils, boutiques, attestations-proprietaires)
// ni aux fichiers qu'ils contiennent déjà.
export const IMAGES_BUCKET = "images";

export type StoredImageVariant = {
  width: number;
  // Chemin de l'objet dans IMAGES_BUCKET (pas l'URL complète), pour pouvoir
  // le supprimer plus tard sans recalcul.
  path: string;
};

export type StoredImage = {
  id: string;
  width: number;
  height: number;
  format: "webp" | "jpeg";
  // Triés par largeur croissante ; toujours VARIANT_WIDTHS.length entrées,
  // même pour une image source plus petite qu'une largeur cible (calée sur
  // la taille réelle, jamais agrandie).
  variants: StoredImageVariant[];
};

export function pickVariant(image: StoredImage, targetWidth: number): StoredImageVariant {
  return (
    image.variants.find((v) => v.width >= targetWidth) ?? image.variants[image.variants.length - 1]
  );
}

// Lecture défensive des colonnes jsonb `photos_v2` / `photo_url_v2` /
// `photo_commerce_v2` : absentes/nulles pour tout ce qui a été publié
// avant ce pipeline, donc jamais de simple cast ici.
function parseVariants(v: unknown): StoredImageVariant[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
    .filter((e) => typeof e.width === "number" && typeof e.path === "string")
    .map((e) => ({ width: e.width as number, path: e.path as string }));
}

export function parseStoredImage(v: unknown): StoredImage | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.width !== "number" || typeof o.height !== "number") {
    return null;
  }
  const variants = parseVariants(o.variants);
  if (variants.length === 0) return null;
  return {
    id: o.id,
    width: o.width,
    height: o.height,
    format: o.format === "jpeg" ? "jpeg" : "webp",
    variants,
  };
}

// `photos_v2` est aligné index par index sur `photos` (même ordre, même
// longueur) : `null` pour les photos publiées avant ce pipeline, un
// StoredImage pour celles qui sont passées par lui. Voir form-logement.tsx
// / form-article.tsx pour la construction de ce tableau à la publication.
export function parseStoredImageArr(v: unknown): (StoredImage | null)[] {
  return Array.isArray(v) ? v.map(parseStoredImage) : [];
}
