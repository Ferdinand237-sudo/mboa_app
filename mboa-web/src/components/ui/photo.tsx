"use client";

import Image from "next/image";
import { useState } from "react";
import { UploadedImage } from "@/components/ui/uploaded-image";
import type { StoredImage } from "@/lib/image-config";

// Équivalent web de MboaCachedImage : gère l'absence de photo et les
// erreurs de chargement avec un placeholder cohérent avec le thème.
//
// `optimized`, quand fourni, prend le pas sur `src` : affiche les
// variantes WebP pré-calculées par le nouveau pipeline d'upload (voir
// upload-image.ts) au lieu de l'URL brute. Absent (toutes les photos
// publiées avant ce pipeline), le comportement est inchangé — repli sur
// `src` via next/image, déjà protégé des transformations Vercel par le
// loader personnalisé (voir image-loader.js).
export function Photo({
  src,
  alt,
  className,
  optimized,
}: {
  src: string | undefined | null;
  alt: string;
  className?: string;
  optimized?: StoredImage | null;
}) {
  const [errored, setErrored] = useState(false);

  if (optimized) {
    return <UploadedImage image={optimized} alt={alt} fill className={`absolute inset-0 h-full w-full object-cover ${className ?? ""}`} />;
  }

  if (!src || errored) {
    return (
      <div
        className={`flex items-center justify-center bg-mboa-background text-mboa-text-muted ${className ?? ""}`}
      >
        <span className="text-3xl" aria-hidden>
          🏠
        </span>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
      className={`object-cover ${className ?? ""}`}
      onError={() => setErrored(true)}
    />
  );
}
