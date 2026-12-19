-- Mission "ne plus dépendre de l'optimisation d'images de Vercel" :
-- nouveau bucket Storage pour les photos uploadées via le pipeline
-- navigateur optimisé (voir mboa-web/src/lib/upload-image.ts), qui
-- génère plusieurs variantes WebP (640/1080/1600px) côté client avant
-- l'envoi — zéro optimisation à la volée côté serveur.
--
-- N'affecte AUCUN bucket existant (logements, articles, profils,
-- boutiques, attestations-proprietaires) ni les fichiers qu'ils
-- contiennent déjà : nouveau bucket séparé, même pattern que
-- "hebergements" (20260805000000_hebergements.sql).
--
-- Chemin des objets : <folder>/<user_id>/<uuid>/<largeur>.<ext>
-- (ex. logements/3f2b.../9c1d.../640.webp) — d'où (storage.foldername(name))[2]
-- pour l'owner, et non [1] comme sur les buckets sans ce préfixe de dossier.
insert into storage.buckets (id, name, public)
values ('images', 'images', true)
on conflict (id) do nothing;

create policy "Photos images publiques" on storage.objects
  for select using (bucket_id = 'images');

create policy "User upload ses photos images" on storage.objects
  for insert with check (
    bucket_id = 'images'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

create policy "User supprime ses propres fichiers images" on storage.objects
  for delete using (
    bucket_id = 'images'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- Colonnes additives uniquement : les colonnes existantes (photos,
-- photo_url, photo_commerce) restent la source de vérité pour
-- l'application mobile Flutter et servent de repli à l'affichage web tant
-- qu'une annonce/un profil n'a pas été re-publié avec ce nouveau
-- pipeline. Aucune colonne existante n'est modifiée ni supprimée.
--
-- Tableau (plusieurs photos par annonce) pour logements/articles ;
-- objet unique pour les deux photos de profil (photo de profil, photo de
-- boutique/commerce). Structure : voir StoredImage dans
-- mboa-web/src/lib/image-config.ts.
alter table public.logements add column if not exists photos_v2 jsonb;
alter table public.articles add column if not exists photos_v2 jsonb;
alter table public.users add column if not exists photo_url_v2 jsonb;
alter table public.users add column if not exists photo_commerce_v2 jsonb;
