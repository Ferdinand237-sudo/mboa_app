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
