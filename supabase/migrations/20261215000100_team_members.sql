-- Licences Agence : un titulaire invite une personne par licence payée (le titulaire compte pour une licence).
-- Un membre lit et modifie les marques du titulaire tant que celui-ci a un abonnement Agence actif
-- et qu'une licence le couvre (les plus anciens membres d'abord). Il ne crée ni ne supprime de marque,
-- n'invite personne et ne voit ni les paiements ni l'abonnement du titulaire.
-- Script ré-exécutable. À appliquer dans Supabase AVANT de mettre en ligne le code qui l'utilise.

create table if not exists team_members (
  owner_id uuid not null references auth.users on delete cascade,
  member_id uuid not null unique references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, member_id),
  check (owner_id <> member_id)
);

create table if not exists team_invites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists team_invites_owner_idx on team_invites (owner_id);

alter table team_members enable row level security;
alter table team_invites enable row level security;
drop policy if exists team_members_read on team_members;
create policy team_members_read on team_members for select using (owner_id = auth.uid() or member_id = auth.uid());
drop policy if exists team_invites_read on team_invites;
create policy team_invites_read on team_invites for select using (owner_id = auth.uid());
-- Aucune écriture directe : uniquement par les fonctions ci-dessous.
grant select on team_members, team_invites to authenticated;
grant all on team_members, team_invites to service_role;

-- Titulaire dont la licence couvre cet utilisateur (null sinon).
create or replace function public.team_owner_of(uid uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select m.owner_id
  from team_members m
  left join subscriptions s on s.user_id = m.owner_id
  where m.member_id = uid
    and active_plan(m.owner_id) = 'agence'
    and (select count(*) from team_members m2
         where m2.owner_id = m.owner_id
           and (m2.created_at < m.created_at or (m2.created_at = m.created_at and m2.member_id <= m.member_id)))
        <= greatest(coalesce(s.seats, 1) - 1, 0);
$$;
revoke all on function public.team_owner_of(uuid) from public, anon, authenticated;
grant execute on function public.team_owner_of(uuid) to service_role;

create or replace function public.my_team_owner()
returns uuid
language sql
stable
security definer
set search_path = public
as $$ select team_owner_of(auth.uid()); $$;
revoke all on function public.my_team_owner() from public, anon;
grant execute on function public.my_team_owner() to authenticated;

-- Accès aux marques : le propriétaire ou un membre couvert.
create or replace function public.owns_brand(bp_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from brand_profiles
    where id = bp_id and (user_id = auth.uid() or user_id = team_owner_of(auth.uid()))
  );
$$;

create or replace function public.owns_editorial_line(el_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from editorial_lines el
    join brand_profiles bp on bp.id = el.brand_profile_id
    where el.id = el_id and (bp.user_id = auth.uid() or bp.user_id = team_owner_of(auth.uid()))
  );
$$;

create or replace function public.owns_live_guide(g_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from live_guides g
    join brand_profiles bp on bp.id = g.brand_profile_id
    where g.id = g_id and (bp.user_id = auth.uid() or bp.user_id = team_owner_of(auth.uid()))
  );
$$;

drop policy if exists brand_profiles_own on brand_profiles;
drop policy if exists brand_profiles_read on brand_profiles;
drop policy if exists brand_profiles_insert on brand_profiles;
drop policy if exists brand_profiles_update on brand_profiles;
drop policy if exists brand_profiles_delete on brand_profiles;
drop policy if exists brand_profiles_members_no_insert on brand_profiles;
create policy brand_profiles_read on brand_profiles for select
  using (user_id = auth.uid() or user_id = public.my_team_owner());
create policy brand_profiles_insert on brand_profiles for insert
  with check (user_id = auth.uid());
create policy brand_profiles_update on brand_profiles for update
  using (user_id = auth.uid() or user_id = public.my_team_owner())
  with check (user_id = auth.uid() or user_id = public.my_team_owner());
create policy brand_profiles_delete on brand_profiles for delete
  using (user_id = auth.uid());
create policy brand_profiles_members_no_insert on brand_profiles as restrictive for insert to authenticated
  with check (public.my_team_owner() is null);

-- Le propriétaire d'une marque ne change jamais depuis le site (un membre ne peut pas se l'attribuer).
create or replace function public.brand_owner_locked()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id and current_user in ('authenticated', 'anon') then
    raise exception 'PROPRIETAIRE_FIXE';
  end if;
  return new;
end;
$$;
drop trigger if exists brand_owner_locked on brand_profiles;
create trigger brand_owner_locked before update on brand_profiles
  for each row execute function public.brand_owner_locked();

-- Un membre couvert travaille avec le palier Agence du titulaire.
create or replace function public.my_plan()
returns text
language sql
stable
security definer
set search_path = public
as $$ select case when team_owner_of(auth.uid()) is not null then 'agence' else active_plan(auth.uid()) end; $$;

create or replace function public.my_subscription()
returns table (plan text, seats int, current_period_end date)
language sql
stable
security definer
set search_path = public
as $$
  select my_plan(), coalesce(s.seats, 1), s.current_period_end
  from subscriptions s where s.user_id = auth.uid();
$$;

-- Équipe vue par le membre : le titulaire qui le couvre.
create or replace function public.my_team()
returns table (owner_id uuid, owner_email text)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.email::text from auth.users u where u.id = team_owner_of(auth.uid());
$$;

-- Équipe vue par le titulaire.
create or replace function public.team_overview()
returns table (member_id uuid, email text, created_at timestamptz, covered boolean)
language sql
stable
security definer
set search_path = public
as $$
  select m.member_id, u.email::text, m.created_at, coalesce(team_owner_of(m.member_id) = m.owner_id, false)
  from team_members m join auth.users u on u.id = m.member_id
  where m.owner_id = auth.uid()
  order by m.created_at, m.member_id;
$$;

create or replace function public.create_team_invite(p_token_hash text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_seats int;
  n int;
  v_exp timestamptz := now() + interval '7 days';
begin
  if uid is null then raise exception 'CONNEXION_REQUISE'; end if;
  if exists (select 1 from team_members where member_id = uid) or active_plan(uid) <> 'agence' then
    raise exception 'AGENCE_REQUISE';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'INVITATION_INVALIDE'; end if;
  select coalesce(seats, 1) into v_seats from subscriptions where user_id = uid;
  select count(*) into n from team_members where owner_id = uid;
  if n >= greatest(coalesce(v_seats, 1) - 1, 0) then raise exception 'LICENCES_PLEINES'; end if;
  -- Un seul lien ouvert à la fois : le précédent est annulé.
  update team_invites set expires_at = now() where owner_id = uid and used_at is null and expires_at > now();
  insert into team_invites (owner_id, token_hash, expires_at) values (uid, p_token_hash, v_exp);
  return v_exp;
end;
$$;

create or replace function public.accept_team_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  inv team_invites%rowtype;
  v_seats int;
  n int;
begin
  if uid is null then raise exception 'CONNEXION_REQUISE'; end if;
  select * into inv from team_invites
    where token_hash = p_token_hash and used_at is null and expires_at > now()
    for update;
  if not found or inv.owner_id = uid or active_plan(inv.owner_id) <> 'agence' then
    raise exception 'INVITATION_INVALIDE';
  end if;
  if exists (select 1 from team_members where member_id = uid) then raise exception 'DEJA_MEMBRE'; end if;
  if exists (select 1 from team_members where owner_id = uid) then raise exception 'DEJA_TITULAIRE'; end if;
  perform pg_advisory_xact_lock(hashtext(inv.owner_id::text));
  select coalesce(seats, 1) into v_seats from subscriptions where user_id = inv.owner_id;
  select count(*) into n from team_members where owner_id = inv.owner_id;
  if n >= greatest(coalesce(v_seats, 1) - 1, 0) then raise exception 'LICENCES_PLEINES'; end if;
  insert into team_members (owner_id, member_id) values (inv.owner_id, uid);
  update team_invites set used_at = now(), used_by = uid where id = inv.id;
  return inv.owner_id;
end;
$$;

create or replace function public.remove_team_member(p_member uuid)
returns void
language sql
security definer
set search_path = public
as $$ delete from team_members where owner_id = auth.uid() and member_id = p_member; $$;

-- Le membre quitte l'équipe (il peut ensuite supprimer son propre compte).
create or replace function public.leave_team()
returns void
language sql
security definer
set search_path = public
as $$ delete from team_members where member_id = auth.uid(); $$;

revoke all on function public.my_team(), public.team_overview(), public.create_team_invite(text),
  public.accept_team_invite(text), public.remove_team_member(uuid), public.leave_team() from public, anon;
grant execute on function public.my_team(), public.team_overview(), public.create_team_invite(text),
  public.accept_team_invite(text), public.remove_team_member(uuid), public.leave_team() to authenticated;
