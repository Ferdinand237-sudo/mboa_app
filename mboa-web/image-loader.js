"use client";

// Loader next/image personnalisé : sert les variantes WebP pré-générées par
// scripts/optimize-images.mjs (voir ce fichier) au lieu de passer par
// /_next/image (optimisation à la volée de Vercel, dont le quota gratuit est
// limité). Ne s'applique qu'aux images statiques du site, sous /img/ —
// toute autre source (URLs Supabase Storage, http(s) externes, chemins
// inconnus) est renvoyée telle quelle pour ne jamais casser une image
// existante qui n'a pas de variantes précalculées.
const GENERATED_WIDTHS = [640, 1080, 1600];

export default function imageLoader({ src, width }) {
  if (!src.startsWith("/img/")) {
    return src;
  }

  const chosen =
    GENERATED_WIDTHS.find((w) => w >= width) ??
    GENERATED_WIDTHS[GENERATED_WIDTHS.length - 1];

  return `${src}-${chosen}.webp`;
}
