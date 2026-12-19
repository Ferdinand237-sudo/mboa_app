"use client";

import { useRef, useState } from "react";
import { UploadedImage } from "@/components/ui/uploaded-image";
import { uploadImage, deleteImage } from "@/lib/upload-image";
import type { StoredImage } from "@/lib/image-config";

const VARIANTS = {
  primary: {
    border: "border-mboa-primary/30",
    bg: "bg-mboa-primary/6",
    text: "text-mboa-primary",
  },
  secondary: {
    border: "border-mboa-secondary/30",
    bg: "bg-mboa-secondary/6",
    text: "text-mboa-secondary",
  },
};

// Équivalent de PhotoPicker (voir vendeur/photo-picker.tsx) mais pour le
// nouveau pipeline optimisé : chaque photo est redimensionnée en WebP et
// uploadée immédiatement au choix du fichier (pas besoin que le formulaire
// parent gère l'upload à la soumission).
export function ImageUploader({
  images,
  max,
  variant,
  folder,
  ownerId,
  onChange,
}: {
  images: StoredImage[];
  max: number;
  variant: "primary" | "secondary";
  folder: string;
  ownerId: string;
  onChange: (images: StoredImage[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = VARIANTS[variant];

  async function handleRemove(index: number) {
    const image = images[index];
    onChange(images.filter((_, i) => i !== index));
    try {
      await deleteImage(image);
    } catch {
      // Le fichier peut rester orphelin dans Storage si la suppression
      // échoue ; sans conséquence pour l'utilisateur, déjà retiré de la
      // liste affichée.
    }
  }

  async function handleAdd(file: File) {
    setError(null);
    setUploading(true);
    try {
      const image = await uploadImage(file, folder, ownerId);
      onChange([...images, image]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Échec de l'envoi de la photo.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {images.map((image, i) => (
          <div
            key={image.id}
            className="relative h-[100px] w-[100px] shrink-0 overflow-hidden rounded-xl bg-mboa-background"
          >
            <UploadedImage image={image} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => handleRemove(i)}
              aria-label="Supprimer la photo"
              className="absolute right-1 top-1 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-mboa-danger text-white"
            >
              ✕
            </button>
          </div>
        ))}
        {images.length < max && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className={`flex h-[100px] w-[100px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] disabled:opacity-60 ${c.border} ${c.bg} ${c.text}`}
          >
            {uploading ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <span className="text-2xl" aria-hidden>
                📷
              </span>
            )}
            <span className="text-[11px] font-semibold">
              {uploading ? "Envoi..." : images.length === 0 ? "Ajouter" : "+ Photo"}
            </span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            await handleAdd(file);
          }}
        />
      </div>
      {error && <p className="text-xs font-medium text-mboa-danger">{error}</p>}
    </div>
  );
}
