-- Le Swipe Ultime : tables ajoutées dans la base du CRM (projet jdznnevruflqchwoocck).
-- UNIQUEMENT DES AJOUTS : aucune table, colonne ou donnée existante n'est modifiée.
-- Seule la fonction serveur « swipe » (clé service, côté serveur) écrit dedans ; les admins du CRM peuvent les lire.

create table if not exists public.swipe_votes (
  id            bigint generated always as identity primary key,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  membre_email  text not null,
  verdict       text not null check (verdict in ('oui','non','bof')),
  type_oui      text check (type_oui in ('connais','tester')),
  motif_refus   text check (motif_refus in ('teste_pas_bon','autre')),
  commentaire   text check (char_length(commentaire) <= 500),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (restaurant_id, membre_email)
);
create index if not exists swipe_votes_restaurant_idx on public.swipe_votes (restaurant_id);
comment on table public.swipe_votes is 'Le Swipe Ultime : un vote par membre et par fiche (oui = je connais / je veux tester, non = refus avec motif, bof = pas d''avis). Écrit par la fonction serveur swipe.';

create table if not exists public.swipe_profils (
  email      text primary key,
  prenom     text,
  photo      text check (char_length(photo) <= 400000),   -- photo de profil (image JPEG 240 px en data URL)
  updated_at timestamptz not null default now()
);
comment on table public.swipe_profils is 'Le Swipe Ultime : prénom et photo de profil des membres (comptes LGU Drop).';

create table if not exists public.swipe_journal (
  id             bigint generated always as identity primary key,
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  ancien_statut  text,
  nouveau_statut text,
  par_email      text,
  created_at     timestamptz not null default now()
);
create index if not exists swipe_journal_restaurant_idx on public.swipe_journal (restaurant_id);
comment on table public.swipe_journal is 'Le Swipe Ultime : historique des changements de statut faits par l''appli (3 validations / 3 refus).';

alter table public.swipe_votes   enable row level security;
alter table public.swipe_profils enable row level security;
alter table public.swipe_journal enable row level security;

-- Lecture réservée aux admins du CRM (même règle que le reste du CRM). Aucune écriture depuis le navigateur.
create policy swipe_votes_admin_read   on public.swipe_votes   for select to authenticated using ((select public.is_admin((select auth.uid()))));
create policy swipe_profils_admin_read on public.swipe_profils for select to authenticated using ((select public.is_admin((select auth.uid()))));
create policy swipe_journal_admin_read on public.swipe_journal for select to authenticated using ((select public.is_admin((select auth.uid()))));
