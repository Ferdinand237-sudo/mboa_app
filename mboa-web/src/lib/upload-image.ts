// Upload direct navigateur -> Supabase Storage des images déjà optimisées
// par image-variants.ts. Aucun passage par une route Next.js : zéro coût
// serveur, zéro transformation Vercel. Voir SmartImage / UploadedImage pour
// l'affichage.
import { createClient } from "@/lib/supabase/client";
import { IMAGES_BUCKET, MAX_INPUT_SIZE, type StoredImage, type StoredImageVariant } from "@/lib/image-config";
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

  const uploaded: StoredImageVariant[] = [];
  for (const { width: variantWidth, blob } of variants) {
    const path = `${folder}/${ownerId}/${id}/${variantWidth}.${ext}`;
    const { error } = await supabase.storage.from(IMAGES_BUCKET).upload(path, blob, {
      contentType,
      upsert: false,
    });
    if (error) throw error;
    uploaded.push({ width: variantWidth, path });
  }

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
