-- Lhian's advent calendar 2026: database schema.
-- Run once in the Supabase SQL editor. Safe to run again: everything is create-or-replace.
--
-- Design:
--   * Tables live in the `private` schema, which the API does not expose.
--   * The app talks only to the functions in `public` below (security definer).
--   * Every visitor signs in anonymously; an invite code turns that anonymous
--     user into the player (Lhian) or the admin (Luca). Nobody else can read anything.
--   * A page's content and answers are only ever sent once its date has arrived
--     in Sydney (admins can see everything, for previews).
--   * Answers never leave the database: the app sends a guess and gets back
--     right/wrong (plus distance, for GPS check-ins).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------- tables

create table if not exists private.members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null check (role in ('player', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists private.invites (
  code_hash text primary key,          -- sha256 hex of the normalised code
  role      text not null check (role in ('player', 'admin')),
  note      text
);

create table if not exists private.days (
  n        int primary key check (n between 1 and 25),
  opens_on date not null,
  title    text not null default '',
  -- What the page shows: { stamp, note, photos:[{path,caption,rotate}], stages:[{kind, prompt, image, options, hint, place}] }
  page     jsonb not null default '{}'::jsonb,
  -- How each stage is checked, by index: [{kind:'text', accept:[...]}, {kind:'choice', answer:1},
  --   {kind:'gps', lat, lng, radius}, {kind:'photo'}, {kind:'tap', accept:[...]}, {kind:'open'}]
  checks   jsonb not null default '[]'::jsonb,
  -- Revealed once every stage is solved: { gift, note, files:[{label,path}] }
  reward   jsonb not null default '{}'::jsonb
);

create table if not exists private.progress (
  day     int not null references private.days (n) on delete cascade,
  stage   int not null,
  done_at timestamptz not null default now(),
  data    jsonb not null default '{}'::jsonb,
  primary key (day, stage)
);

-- What she adds to a page herself: a caption, stickers, her uploaded photo.
create table if not exists private.notes (
  day        int primary key references private.days (n) on delete cascade,
  caption    text,
  stickers   jsonb not null default '[]'::jsonb,
  photo_path text,
  updated_at timestamptz not null default now()
);

create table if not exists private.attempts (
  id      bigint generated always as identity primary key,
  day     int not null,
  stage   int not null,
  guess   text,
  ok      boolean not null,
  at      timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers

create or replace function private.norm(s text) returns text
language sql immutable as $$
  select regexp_replace(replace(lower(coalesce(s, '')), '&', 'and'), '[^a-z0-9./]', '', 'g')
$$;

create or replace function private.sha(s text) returns text
language sql immutable as $$
  select encode(sha256(convert_to(s, 'UTF8')), 'hex')
$$;

create or replace function private.today_sydney() returns date
language sql stable as $$
  select (now() at time zone 'Australia/Sydney')::date
$$;

create or replace function private.role() returns text
language sql stable security definer set search_path = '' as $$
  select m.role from private.members m where m.user_id = auth.uid()
$$;

create or replace function private.require_member() returns text
language plpgsql stable security definer set search_path = '' as $$
declare r text := private.role();
begin
  if r is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  return r;
end $$;

create or replace function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'admins_only' using errcode = '42501'; end if;
end $$;

create or replace function private.is_open(d private.days) returns boolean
language sql stable as $$
  select d.opens_on <= private.today_sydney()
$$;

-- Great-circle distance in metres.
create or replace function private.metres(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

create or replace function private.stages_done(p_day int) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from private.progress where day = p_day
$$;

-- ---------------------------------------------------------------- API: joining

-- Turns the signed-in (anonymous) user into the player or the admin.
create or replace function public.join_book(code text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv private.invites;
begin
  if auth.uid() is null then raise exception 'sign_in_first' using errcode = '42501'; end if;
  select * into inv from private.invites where code_hash = private.sha(private.norm(code));
  if not found then raise exception 'bad_code' using errcode = '22023'; end if;
  insert into private.members (user_id, role) values (auth.uid(), inv.role)
    on conflict (user_id) do update set role = excluded.role;
  return inv.role;
end $$;

create or replace function public.whoami() returns text
language sql stable security definer set search_path = '' as $$
  select private.role()
$$;

-- ---------------------------------------------------------------- API: reading

-- The contents page: one entry per day. Titles and cover photos only for open days.
create or replace function public.book() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r text := private.require_member();
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'n', d.n,
      'opens_on', d.opens_on,
      'open', private.is_open(d),
      'title', case when private.is_open(d) or r = 'admin' then d.title end,
      'cover', case when private.is_open(d) or r = 'admin' then coalesce(nt.photo_path, d.page #>> '{photos,0,path}') end,
      'stages', jsonb_array_length(d.checks),
      'done', private.stages_done(d.n)
    ) order by d.n), '[]'::jsonb)
    from private.days d
    left join private.notes nt on nt.day = d.n
  );
end $$;

create or replace function public.get_page(p_day int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r text := private.require_member();
  d private.days;
  done int;
  total int;
begin
  select * into d from private.days where n = p_day;
  if not found then raise exception 'no_such_page' using errcode = '22023'; end if;
  if not private.is_open(d) and r <> 'admin' then
    raise exception 'not_open_yet' using errcode = '42501';
  end if;
  done := private.stages_done(d.n);
  total := jsonb_array_length(d.checks);
  return jsonb_build_object(
    'n', d.n,
    'opens_on', d.opens_on,
    'title', d.title,
    'page', d.page,
    'stages', total,
    'done', done,
    'reward', case when done >= total then d.reward end,
    'notes', (select to_jsonb(nt) - 'day' from private.notes nt where nt.day = d.n)
  );
end $$;

-- ---------------------------------------------------------------- API: playing

-- Checks the next unsolved stage of a page.
--   text / tap: payload {answer}      choice: payload {answer: index}
--   gps: payload {lat, lng, accuracy} photo: payload {path}      open: payload {}
-- Returns {ok, done, stages, reward?, metres?}.
create or replace function public.submit(p_day int, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r text := private.require_member();
  d private.days;
  stage int;
  total int;
  chk jsonb;
  ok boolean := false;
  dist float8;
  guess text;
begin
  select * into d from private.days where n = p_day;
  if not found then raise exception 'no_such_page' using errcode = '22023'; end if;
  if not private.is_open(d) and r <> 'admin' then raise exception 'not_open_yet' using errcode = '42501'; end if;

  stage := private.stages_done(d.n);
  total := jsonb_array_length(d.checks);
  if stage >= total then
    return jsonb_build_object('ok', true, 'done', stage, 'stages', total, 'reward', d.reward);
  end if;

  chk := d.checks -> stage;
  guess := p_payload ->> 'answer';

  case chk ->> 'kind'
    when 'text', 'tap' then
      ok := exists (select 1 from jsonb_array_elements_text(chk -> 'accept') as a(v)
                    where private.norm(a.v) = private.norm(guess) and private.norm(guess) <> '');
    when 'choice' then
      ok := guess = (chk ->> 'answer');
    when 'gps' then
      dist := private.metres((p_payload ->> 'lat')::float8, (p_payload ->> 'lng')::float8,
                             (chk ->> 'lat')::float8, (chk ->> 'lng')::float8);
      -- Allow for a poor GPS fix, but never more than 60 m of slack.
      ok := dist <= coalesce((chk ->> 'radius')::float8, 75)
                    + least(coalesce((p_payload ->> 'accuracy')::float8, 0), 60);
      guess := round(dist)::text || ' m';
    when 'photo' then
      ok := coalesce(p_payload ->> 'path', '') like ('her/' || d.n::text || '/%');
      guess := p_payload ->> 'path';
    when 'open' then
      ok := true;
    else
      raise exception 'unknown_check' using errcode = '22023';
  end case;

  insert into private.attempts (day, stage, guess, ok) values (d.n, stage, left(guess, 200), ok);

  if ok then
    insert into private.progress (day, stage, data) values (d.n, stage, p_payload)
      on conflict do nothing;
    if (chk ->> 'kind') = 'photo' then
      insert into private.notes (day, photo_path) values (d.n, p_payload ->> 'path')
        on conflict (day) do update set photo_path = excluded.photo_path, updated_at = now();
    end if;
    stage := stage + 1;
  end if;

  return jsonb_build_object(
    'ok', ok,
    'done', stage,
    'stages', total,
    'metres', case when dist is not null then round(dist) end,
    'reward', case when stage >= total then d.reward end
  );
end $$;

-- Her caption and stickers on a page she has opened.
create or replace function public.save_note(p_day int, p_caption text, p_stickers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r text := private.require_member(); d private.days;
begin
  select * into d from private.days where n = p_day;
  if not found or (not private.is_open(d) and r <> 'admin') then raise exception 'not_open_yet' using errcode = '42501'; end if;
  insert into private.notes (day, caption, stickers) values (p_day, left(p_caption, 280), coalesce(p_stickers, '[]'::jsonb))
    on conflict (day) do update set caption = excluded.caption, stickers = excluded.stickers, updated_at = now();
end $$;

-- ---------------------------------------------------------------- API: admin (Luca)

create or replace function public.admin_put_day(p_n int, p_opens_on date, p_title text, p_page jsonb, p_checks jsonb, p_reward jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  insert into private.days (n, opens_on, title, page, checks, reward)
    values (p_n, p_opens_on, p_title, p_page, p_checks, p_reward)
  on conflict (n) do update set opens_on = excluded.opens_on, title = excluded.title,
    page = excluded.page, checks = excluded.checks, reward = excluded.reward;
end $$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'days', (select jsonb_agg(to_jsonb(d) order by d.n) from private.days d),
    'progress', (select coalesce(jsonb_agg(to_jsonb(p) order by p.day, p.stage), '[]') from private.progress p),
    'attempts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.at desc), '[]')
                 from (select * from private.attempts order by at desc limit 100) a),
    'notes', (select coalesce(jsonb_agg(to_jsonb(nt)), '[]') from private.notes nt)
  );
end $$;

create or replace function public.admin_reset_day(p_n int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from private.progress where day = p_n;
  delete from private.notes where day = p_n;
end $$;

-- Only signed-in users may call the API; the functions check membership themselves.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.join_book(text), public.whoami(), public.book(), public.get_page(int),
  public.submit(int, jsonb), public.save_note(int, text, jsonb),
  public.admin_put_day(int, date, text, jsonb, jsonb, jsonb), public.admin_overview(), public.admin_reset_day(int)
  to authenticated;

-- ---------------------------------------------------------------- storage

-- `book`: Luca's photos for each page. `her`: photos she uploads. Both private.
insert into storage.buckets (id, name, public) values ('book', 'book', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('her', 'her', false) on conflict (id) do nothing;

drop policy if exists "members read book" on storage.objects;
create policy "members read book" on storage.objects for select to authenticated
  using (bucket_id in ('book', 'her') and private.role() is not null);

drop policy if exists "admin writes book" on storage.objects;
create policy "admin writes book" on storage.objects for insert to authenticated
  with check (bucket_id = 'book' and private.role() = 'admin');

drop policy if exists "members upload theirs" on storage.objects;
create policy "members upload theirs" on storage.objects for insert to authenticated
  with check (bucket_id = 'her' and private.role() is not null);

revoke all on all tables in schema private from anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.role() to authenticated;
