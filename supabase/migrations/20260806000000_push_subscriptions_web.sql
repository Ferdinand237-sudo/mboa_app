-- Abonnements Web Push (navigateur) : complète le push FCM mobile déjà en
-- place (users.fcm_token, edge function send-notification) pour que la
-- version web puisse elle aussi notifier un vendeur/admin app fermée ou
-- onglet non actif. Une ligne par endpoint de navigateur (un même user peut
-- avoir plusieurs navigateurs/appareils abonnés), contrairement à
-- users.fcm_token qui ne garde qu'un seul jeton mobile.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "User gère ses abonnements push"
  on public.push_subscriptions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
