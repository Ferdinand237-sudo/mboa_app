// Upload direct navigateur -> Supabase Storage des images déjà optimisées
// par image-variants.ts. Aucun passage par une route Next.js : zéro coût
// serveur, zéro transformation Vercel. Voir SmartImage / UploadedImage pour
// l'affichage.
import { createClient } from "@/lib/supabase/client";
import { IMAGES_BUCKET, MAX_INPUT_SIZE, type StoredImage } from "@/lib/image-config";
import { processImage } from "@/lib/image-variants";

export async function uploadImage(file: File, folder: string, ownerId: string): Promise<StoredImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Le fichier sélectionné n'est pas une image.");
  }
  if (file.size > MAX_INPUT_SIZE) {
    throw new Error("Image trop volumineuse (maximum 20 Mo).");
  }

  const { width, height, format, variants } = await processImage(file);
  const supabase = createClient();
  const id = crypto.randomUUID();
  const ext = format === "webp" ? "webp" : "jpg";
  const contentType = format === "webp" ? "image/webp" : "image/jpeg";

  // image-variants.ts réutilise le même Blob pour les largeurs cibles qui
  // coïncident une fois bornées à la taille réelle (photo déjà petite) :
  // on détecte cette identité par référence pour n'uploader ce contenu
  // qu'une seule fois, plusieurs entrées `variants` pointant alors vers le
  // même chemin — en parallèle pour les contenus réellement distincts.
  const pathByBlob = new Map<Blob, Promise<string>>();
  const uploaded = await Promise.all(
    variants.map(async ({ width: variantWidth, blob }) => {
      let pathPromise = pathByBlob.get(blob);
      if (!pathPromise) {
        pathPromise = (async () => {
          const path = `${folder}/${ownerId}/${id}/${variantWidth}.${ext}`;
          const { error } = await supabase.storage.from(IMAGES_BUCKET).upload(path, blob, {
            contentType,
            upsert: false,
          });
          if (error) throw error;
          return path;
        })();
        pathByBlob.set(blob, pathPromise);
      }
      return { width: variantWidth, path: await pathPromise };
    }),
  );

  return { id, width, height, format, variants: uploaded };
}

export async function deleteImage(image: StoredImage): Promise<void> {
  const paths = image.variants.map((v) => v.path);
  if (paths.length === 0) return;
  const supabase = createClient();
  const { error } = await supabase.storage.from(IMAGES_BUCKET).remove(paths);
  if (error) throw error;
}

export function getPublicImageUrl(path: string): string {
  const supabase = createClient();
  return supabase.storage.from(IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
}
