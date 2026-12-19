-- Correctifs d'audit de sécurité (voir rapport joint à la session) :
--
-- 1. proteger_colonnes_confiance_users() ne gelait pas est_admin,
--    est_ambassadeur, actif, credits_parrainage, code_parrainage sur une
--    mise à jour de son propre profil (RLS "Utilisateur modifie son propre
--    profil", with_check absent) : n'importe quel étudiant connecté pouvait
--    s'auto-promouvoir admin/ambassadeur, se réactiver après un bannissement,
--    ou se créditer des crédits de parrainage illimités via un simple
--    .update() côté client. Faille critique d'élévation de privilèges.
--
-- 2. valider_parrainage_filleul(uuid) est un RPC public (grants anon +
--    authenticated par défaut) sans aucune vérification d'autorisation :
--    il crédite le parrain d'un filleul dès qu'une ligne parrainages
--    'en_attente' existe, sans vérifier que l'appelant est bien ce filleul
--    ni qu'il a réellement rempli la condition d'activation (poster une
--    annonce ou envoyer un message, normalement imposée par les triggers
--    declencher_validation_parrainage_*). Un utilisateur pouvait appeler ce
--    RPC directement pour obtenir du crédit de parrainage sans jamais
--    activer le compte filleul. Correctif : retirer EXECUTE à anon/
--    authenticated, en ne laissant l'appel possible que depuis les triggers
--    SECURITY DEFINER existants (déclenchés par l'owner de la fonction).
--
-- 3. articles_proches/logements_proches : search_path mutable (lint
--    Supabase). Risque réel nul ici (tous les accès aux tables sont déjà
--    qualifiés public.*) mais corrigé par hygiène.
--
-- 4. moderate-annonce / send-notification / notifier-nouvelle-annonce sont
--    des Edge Functions déclenchées par ces triggers via net.http_post,
--    sans aucune authentification (verify_jwt=false, requis puisque
--    l'appelant est Postgres, pas un utilisateur) ET sans secret partagé :
--    n'importe qui pouvait POSTer directement sur l'URL publique de la
--    fonction avec un payload forgé. Pour moderate-annonce en particulier,
--    c'est exploitable concrètement : les ids d'annonces sont visibles dans
--    les URLs publiques (/logements/[id], /marketplace/[id]), donc
--    n'importe qui pouvait faire bloquer l'annonce d'un concurrent et
--    consommer le quota Gemini à volonté. Correctif : un secret partagé
--    (Supabase Vault, jamais commité) vérifié par chaque Edge Function via
--    l'en-tête x-webhook-secret.

-- 1. users : geler les colonnes de confiance restantes.
create or replace function public.proteger_colonnes_confiance_users()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if pg_trigger_depth() <= 1 and not (public.is_admin() or auth.role() = 'service_role') then
    new.role := old.role;
    new.verified := old.verified;
    new.boosted := old.boosted;
    new.note_globale := old.note_globale;
    new.nb_avis := old.nb_avis;
    new.compte_actif_publication := old.compte_actif_publication;
    new.est_admin := old.est_admin;
    new.est_ambassadeur := old.est_ambassadeur;
    new.actif := old.actif;
    new.credits_parrainage := old.credits_parrainage;
    new.code_parrainage := old.code_parrainage;
  end if;
  return new;
end;
$$;

-- 2. valider_parrainage_filleul : plus callable directement en RPC.
revoke execute on function public.valider_parrainage_filleul(uuid) from anon, authenticated;

-- 3. search_path des fonctions géo.
alter function public.articles_proches(double precision, double precision, double precision) set search_path to 'public';
alter function public.logements_proches(double precision, double precision, double precision) set search_path to 'public';

-- 4. Secret partagé pour authentifier les webhooks net.http_post vers les
-- edge functions (la valeur elle-même est enregistrée séparément dans
-- Supabase Vault, jamais dans une migration committée).
create or replace function public.notifier_nouveau_message_push()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'webhook_shared_secret';
  perform net.http_post(
    url := 'https://vodmsndqahmxdsqpayrd.supabase.co/functions/v1/send-notification',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', coalesce(v_secret, '')),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', to_jsonb(new))
  );
  return new;
end;
$$;

create or replace function public.notifier_admin_demande_compte_push()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'webhook_shared_secret';
  perform net.http_post(
    url := 'https://vodmsndqahmxdsqpayrd.supabase.co/functions/v1/send-notification',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', coalesce(v_secret, '')),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', to_jsonb(new))
  );
  return new;
end;
$$;

create or replace function public.notifier_admin_signalement_push()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'webhook_shared_secret';
  perform net.http_post(
    url := 'https://vodmsndqahmxdsqpayrd.supabase.co/functions/v1/send-notification',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', coalesce(v_secret, '')),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', to_jsonb(new))
  );
  return new;
end;
$$;

create or replace function public.moderer_nouvelle_annonce()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'webhook_shared_secret';
  perform net.http_post(
    url := 'https://vodmsndqahmxdsqpayrd.supabase.co/functions/v1/moderate-annonce',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', coalesce(v_secret, '')),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', to_jsonb(new))
  );
  return new;
end;
$$;

create or replace function public.notifier_nouvelle_annonce()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'webhook_shared_secret';
  perform net.http_post(
    url := 'https://vodmsndqahmxdsqpayrd.supabase.co/functions/v1/notifier-nouvelle-annonce',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', coalesce(v_secret, '')),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', to_jsonb(new))
  );
  return new;
end;
$$;
