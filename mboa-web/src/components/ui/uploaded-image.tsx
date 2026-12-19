import { pickVariant, type StoredImage } from "@/lib/image-config";
import { getPublicImageUrl } from "@/lib/upload-image";

// Affiche une StoredImage (voir image-config.ts) : les variantes WebP ont
// déjà été générées et uploadées par upload-image.ts, donc un <img> natif
// avec srcSet suffit — pas besoin de next/image ni de son loader ici,
// puisque les tailles sont déjà connues à l'avance (zéro appel à
// /_next/image, donc zéro transformation Vercel).
export function UploadedImage({
  image,
  alt,
  sizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw",
  className,
  priority,
  fill,
}: {
  image: StoredImage;
  alt: string;
  sizes?: string;
  className?: string;
  priority?: boolean;
  // Même convention que next/image : étire l'image en position absolute
  // dans un parent position:relative, au lieu de ses dimensions propres.
  fill?: boolean;
}) {
  const srcSet = image.variants.map((v) => `${getPublicImageUrl(v.path)} ${v.width}w`).join(", ");
  const fallback = getPublicImageUrl(pickVariant(image, 1080).path);

  return (
    // Variantes déjà calculées (voir upload-image.ts) : passer par next/image
    // consommerait une transformation Vercel pour rien.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fallback}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={
        className ?? (fill ? "absolute inset-0 h-full w-full object-cover" : "h-full w-full object-cover")
      }
    />
  );
}
