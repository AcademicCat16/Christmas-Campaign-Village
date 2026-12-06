-- Christmas Campaign Village — schema, row-level security and narrowly scoped RPCs.
-- Students never read tables directly: every student action is a SECURITY DEFINER function that validates the
-- session, identity, eligibility and ratings in one transaction. Raw evaluations, ballots and attendance are readable
-- only by authenticated instructors (RLS). Award winners are returned to the public only after BOTH an approved
-- snapshot exists AND the server clock has reached settings.reveal_at.
-- All timestamps are timestamptz (UTC). Displayed in America/New_York by the app.

create extension if not exists pgcrypto with schema extensions;

-- ======================================================================= tables
create table if not exists courses (
  code  text primary key check (code in ('MKTG 1101', 'MKTG 2241-01', 'MKTG 2241-02')),
  title text not null
);

create table if not exists students (
  id          uuid primary key default gen_random_uuid(),
  course_code text not null references courses(code),
  first_name  text not null check (length(first_name) between 1 and 80),
  last_name   text not null check (length(last_name) between 1 and 80),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (id, course_code)
);
create index if not exists students_course_idx on students(course_code) where active;

create table if not exists groups (
  id           text primary key check (id ~ '^2241-0[12]-g[0-9]{1,2}$'),
  course_code  text not null references courses(code) check (course_code like 'MKTG 2241-%'),
  group_number int  not null check (group_number between 1 and 30),
  unique (course_code, group_number),
  unique (id, course_code)
);

-- One group per student, and only a group of the student's OWN section (composite foreign keys).
create table if not exists group_members (
  student_id  uuid primary key,
  course_code text not null,
  group_id    text not null,
  foreign key (student_id, course_code) references students(id, course_code) on update cascade on delete cascade,
  foreign key (group_id, course_code)   references groups(id, course_code)   on delete cascade
);
create index if not exists group_members_group_idx on group_members(group_id);

create table if not exists clients (
  group_id       text primary key references groups(id) on delete cascade,
  name           text not null check (length(name) between 1 and 120),
  category       text,
  description    text,
  building_style text not null default 'cafe',
  logo_path      text
);

create table if not exists sessions (
  id             text primary key check (id ~ '^(tue|fri)-0[12]$'),
  course_code    text not null references courses(code),
  day            date not null,
  label          text not null,
  status         text not null default 'closed' check (status in ('closed', 'open', 'paused', 'scheduled')),
  opens_at       timestamptz,
  closes_at      timestamptz,
  blocked_reason text,
  updated_at     timestamptz not null default now(),
  unique (id, course_code),
  check (status <> 'scheduled' or (opens_at is not null and closes_at is not null and closes_at > opens_at))
);

create table if not exists session_groups (
  session_id         text not null,
  group_id           text not null,
  course_code        text not null,
  presentation_order int  not null check (presentation_order between 1 and 20),
  primary key (session_id, group_id),
  unique (group_id),                         -- a group presents in exactly one session
  foreign key (session_id, course_code) references sessions(id, course_code) on delete cascade,
  foreign key (group_id, course_code)   references groups(id, course_code)   on delete cascade
);

create table if not exists settings (
  id                     int primary key default 1 check (id = 1),
  reveal_at              timestamptz not null default '2026-12-11T23:00:00Z',  -- Fri Dec 11 2026, 6:00 PM ET
  max_writes_per_hour    int not null default 120 check (max_writes_per_hour between 1 and 100000),
  rapid_seconds          int not null default 25,
  updated_at             timestamptz not null default now()
);
insert into settings (id) values (1) on conflict (id) do nothing;

create table if not exists attendance (
  session_id       text not null references sessions(id) on delete cascade,
  student_id       uuid not null references students(id) on delete cascade,
  first_entry_at   timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  visit_count      int not null default 1,
  primary key (session_id, student_id)
);

create table if not exists evaluations (
  id           uuid primary key default gen_random_uuid(),
  session_id   text not null,
  group_id     text not null,
  student_id   uuid not null references students(id) on delete cascade,
  q1 smallint not null check (q1 between 1 and 100),  q2 smallint not null check (q2 between 1 and 100),
  q3 smallint not null check (q3 between 1 and 100),  q4 smallint not null check (q4 between 1 and 100),
  q5 smallint not null check (q5 between 1 and 100),  q6 smallint not null check (q6 between 1 and 100),
  q7 smallint not null check (q7 between 1 and 100),  q8 smallint not null check (q8 between 1 and 100),
  q9 smallint not null check (q9 between 1 and 100),  q10 smallint not null check (q10 between 1 and 100),
  token_hash   text not null,
  seconds_spent int,
  submitted_at timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  edit_count   int not null default 0,
  unique (session_id, student_id, group_id),
  foreign key (session_id, group_id) references session_groups(session_id, group_id) on delete cascade,
  foreign key (session_id, student_id) references attendance(session_id, student_id) on delete cascade
);
create index if not exists evaluations_group_idx on evaluations(session_id, group_id);

create table if not exists ranking_ballots (
  id             uuid primary key default gen_random_uuid(),
  session_id     text not null,
  student_id     uuid not null,
  token_hash     text not null,
  eligible_count int not null check (eligible_count >= 1),
  used_exception boolean not null default false,
  submitted_at   timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  edit_count     int not null default 0,
  unique (session_id, student_id),
  foreign key (session_id, student_id) references attendance(session_id, student_id) on delete cascade
);

create table if not exists ranking_entries (
  ballot_id  uuid not null references ranking_ballots(id) on delete cascade,
  session_id text not null,
  group_id   text not null,
  rank       int  not null check (rank >= 1),
  primary key (ballot_id, group_id),
  unique (ballot_id, rank),
  foreign key (session_id, group_id) references session_groups(session_id, group_id) on delete cascade
);

create table if not exists ranking_exceptions (
  session_id text not null references sessions(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  reason     text not null default '',
  granted_at timestamptz not null default now(),
  primary key (session_id, student_id)
);

create table if not exists instructors (
  email   text primary key check (email = lower(email)),
  user_id uuid unique
);

create table if not exists award_snapshots (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  approved_at    timestamptz not null default now(),
  approved_by    uuid,
  revoked_at     timestamptz,
  public_payload jsonb not null check (jsonb_typeof(public_payload) = 'object'),
  details        jsonb not null default '{}'::jsonb,
  notes          text not null default ''
);

create table if not exists audit_events (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  kind       text not null,
  session_id text,
  student_id uuid,
  group_id   text,
  detail     jsonb not null default '{}'::jsonb
);
create index if not exists audit_student_idx on audit_events(student_id, at);
create index if not exists audit_kind_idx on audit_events(kind, at);

-- ======================================================================= row-level security
alter table courses            enable row level security;
alter table students           enable row level security;
alter table groups             enable row level security;
alter table group_members      enable row level security;
alter table clients            enable row level security;
alter table sessions           enable row level security;
alter table session_groups     enable row level security;
alter table settings           enable row level security;
alter table attendance         enable row level security;
alter table evaluations        enable row level security;
alter table ranking_ballots    enable row level security;
alter table ranking_entries    enable row level security;
alter table ranking_exceptions enable row level security;
alter table instructors        enable row level security;
alter table award_snapshots    enable row level security;
alter table audit_events       enable row level security;

-- Nothing is reachable by the API roles except what is granted below.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

create or replace function is_instructor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and auth.uid() is not null
     and exists (select 1 from instructors i where i.user_id = auth.uid())
$$;

do $$
declare t text;
begin
  foreach t in array array['courses','students','groups','group_members','clients','sessions','session_groups','settings',
    'attendance','evaluations','ranking_ballots','ranking_entries','ranking_exceptions','instructors','award_snapshots','audit_events']
  loop
    execute format('drop policy if exists instructor_read on %I', t);
    execute format('create policy instructor_read on %I for select to authenticated using (is_instructor())', t);
    execute format('grant select on %I to authenticated', t);
  end loop;
end $$;

-- ======================================================================= helpers (not callable by API roles)
create or replace function _session_status(s sessions) returns text
language sql stable set search_path = public as $$
  select case
    when s.status = 'open'   then 'open'
    when s.status = 'paused' then 'paused'
    when s.status = 'scheduled' then case when now() < s.opens_at then 'upcoming' when now() < s.closes_at then 'open' else 'closed' end
    when (now() at time zone 'America/New_York')::date < s.day then 'upcoming'
    else 'closed' end
$$;

create or replace function _awards_released() returns boolean
language sql stable set search_path = public as $$
  select now() >= (select reveal_at from settings where id = 1)
     and exists (select 1 from award_snapshots where revoked_at is null)
$$;

create or replace function _audit(p_kind text, p_session text, p_student uuid, p_group text, p_detail jsonb)
returns void language sql set search_path = public as $$
  insert into audit_events (kind, session_id, student_id, group_id, detail) values (p_kind, p_session, p_student, p_group, coalesce(p_detail, '{}'::jsonb))
$$;

create or replace function _token_hash(p_token text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
$$;

-- Eligible groups for a student in a session: all session groups except the student's own (section-qualified ids).
create or replace function _eligible_groups(p_session text, p_student uuid) returns text[]
language sql stable set search_path = public as $$
  select coalesce(array_agg(sg.group_id order by sg.presentation_order), '{}')
  from session_groups sg
  where sg.session_id = p_session
    and sg.group_id is distinct from (select gm.group_id from group_members gm where gm.student_id = p_student)
$$;

revoke all on function _session_status(sessions), _awards_released(), _audit(text, text, uuid, text, jsonb),
  _token_hash(text), _eligible_groups(text, uuid) from public, anon, authenticated;

-- ======================================================================= public (student) RPCs
-- Sessions for the four festival entrances (no student data).
create or replace function get_public_sessions()
returns table (id text, course_code text, day date, label text, status text, group_count int, opens_at timestamptz,
               closes_at timestamptz, blocked boolean, results_available boolean, server_now timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.course_code, s.day, s.label, _session_status(s),
         (select count(*)::int from session_groups sg where sg.session_id = s.id), s.opens_at, s.closes_at,
         s.blocked_reason is not null, _awards_released(), now()
  from sessions s order by s.day, s.id
$$;

-- Village contents: presenting groups and public client information only (no members).
create or replace function get_session_village(p_session text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'session', (select jsonb_build_object('id', s.id, 'course_code', s.course_code, 'day', s.day, 'label', s.label,
                  'status', _session_status(s), 'blocked', s.blocked_reason is not null) from sessions s where s.id = p_session),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'course_code', g.course_code, 'number', g.group_number,
                  'order', sg.presentation_order, 'client', c.name, 'category', c.category, 'description', c.description,
                  'style', c.building_style, 'logo', c.logo_path) order by sg.presentation_order)
               from session_groups sg join groups g on g.id = sg.group_id left join clients c on c.group_id = g.id
               where sg.session_id = p_session), '[]'::jsonb))
$$;

-- Name dropdown for ONE class: generated id + first/last name only, and only while some session is enterable.
create or replace function list_course_students(p_course text)
returns table (id uuid, first_name text, last_name text)
language sql stable security definer set search_path = public as $$
  select st.id, st.first_name, st.last_name from students st
  where st.course_code = p_course and st.active
    and exists (select 1 from sessions s where _session_status(s) in ('open', 'paused'))
  order by st.last_name, st.first_name
$$;

-- Enter a session as the selected student (honor system). Records attendance and returns eligibility + progress.
create or replace function enter_session(p_session text, p_student uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sessions; st students; v_own text; v_status text; v_elig text[];
begin
  select * into s from sessions where id = p_session;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_session'); end if;
  v_status := _session_status(s);
  if v_status not in ('open', 'paused') then return jsonb_build_object('ok', false, 'error', 'session_' || v_status); end if;
  if s.blocked_reason is not null then return jsonb_build_object('ok', false, 'error', 'session_blocked'); end if;
  select * into st from students where id = p_student and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_student'); end if;
  select group_id into v_own from group_members where student_id = p_student;
  insert into attendance (session_id, student_id) values (p_session, p_student)
    on conflict (session_id, student_id) do update set last_activity_at = now(), visit_count = attendance.visit_count + 1;
  v_elig := _eligible_groups(p_session, p_student);
  return jsonb_build_object('ok', true, 'status', v_status,
    'is_guest', st.course_code <> s.course_code,
    'own_group_id', case when exists (select 1 from session_groups where session_id = p_session and group_id = v_own) then v_own end,
    'eligible', to_jsonb(v_elig),
    'completed', coalesce((select jsonb_agg(group_id) from evaluations where session_id = p_session and student_id = p_student), '[]'::jsonb),
    'ranking_done', exists (select 1 from ranking_ballots where session_id = p_session and student_id = p_student),
    'ranking_exception', exists (select 1 from ranking_exceptions where session_id = p_session and student_id = p_student));
end $$;

-- Submit (or, from the original browser, revise) one evaluation. Business errors are returned, not raised, so the
-- attempt itself can be audited (self-evaluation attempts, duplicates, closed sessions…).
create or replace function submit_evaluation(p_session text, p_student uuid, p_group text, p_ratings int[], p_token text,
  p_seconds int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sessions; v_status text; v_err text; v_hash text; v_row evaluations; v_writes int; v_max int; i int;
begin
  if p_token is null or length(p_token) < 16 or length(p_token) > 200 then v_err := 'bad_token'; end if;
  select * into s from sessions where id = p_session;
  if v_err is null and not found then v_err := 'unknown_session'; end if;
  if v_err is null then
    v_status := _session_status(s);
    if v_status <> 'open' then v_err := 'session_' || v_status;
    elsif s.blocked_reason is not null then v_err := 'session_blocked'; end if;
  end if;
  if v_err is null and not exists (select 1 from students where id = p_student and active) then v_err := 'unknown_student'; end if;
  if v_err is null and not exists (select 1 from session_groups where session_id = p_session and group_id = p_group) then v_err := 'group_not_in_session'; end if;
  if v_err is null and exists (select 1 from group_members where student_id = p_student and group_id = p_group) then v_err := 'self_evaluation'; end if;
  if v_err is null and (p_ratings is null or array_length(p_ratings, 1) is distinct from 10 or array_ndims(p_ratings) <> 1) then v_err := 'need_ten_ratings'; end if;
  if v_err is null then
    for i in 1..10 loop
      if p_ratings[i] is null or p_ratings[i] < 1 or p_ratings[i] > 100 then v_err := 'rating_out_of_range'; exit; end if;
    end loop;
  end if;
  if v_err is null then
    -- Serialize this student's writes (double clicks, several tabs, retries).
    perform pg_advisory_xact_lock(hashtextextended('ccv:' || p_session || ':' || p_student::text, 0));
    select max_writes_per_hour into v_max from settings where id = 1;
    select count(*) into v_writes from audit_events
      where student_id = p_student and kind in ('evaluation_created', 'evaluation_updated', 'ballot_created', 'ballot_updated') and at > now() - interval '1 hour';
    if v_writes >= v_max then v_err := 'rate_limited'; end if;
  end if;
  if v_err is not null then
    if v_err not in ('bad_token', 'unknown_session', 'unknown_student') then
      perform _audit('evaluation_rejected', case when v_err = 'unknown_session' then null else p_session end, p_student,
        case when v_err = 'group_not_in_session' then null else p_group end, jsonb_build_object('error', v_err));
    end if;
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;

  insert into attendance (session_id, student_id) values (p_session, p_student)
    on conflict (session_id, student_id) do update set last_activity_at = now();
  v_hash := _token_hash(p_token);
  insert into evaluations (session_id, group_id, student_id, q1, q2, q3, q4, q5, q6, q7, q8, q9, q10, token_hash, seconds_spent)
  values (p_session, p_group, p_student, p_ratings[1], p_ratings[2], p_ratings[3], p_ratings[4], p_ratings[5], p_ratings[6],
          p_ratings[7], p_ratings[8], p_ratings[9], p_ratings[10], v_hash, greatest(0, least(p_seconds, 86400)))
  on conflict (session_id, student_id, group_id) do nothing
  returning * into v_row;
  if v_row.id is not null then
    perform _audit('evaluation_created', p_session, p_student, p_group, jsonb_build_object('seconds', p_seconds));
    return jsonb_build_object('ok', true, 'result', 'created', 'submitted_at', v_row.submitted_at, 'updated_at', v_row.updated_at);
  end if;
  select * into v_row from evaluations where session_id = p_session and student_id = p_student and group_id = p_group for update;
  if v_row.token_hash <> v_hash then
    perform _audit('evaluation_duplicate', p_session, p_student, p_group, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'already_submitted');
  end if;
  update evaluations set q1 = p_ratings[1], q2 = p_ratings[2], q3 = p_ratings[3], q4 = p_ratings[4], q5 = p_ratings[5],
    q6 = p_ratings[6], q7 = p_ratings[7], q8 = p_ratings[8], q9 = p_ratings[9], q10 = p_ratings[10],
    updated_at = now(), edit_count = edit_count + 1
  where id = v_row.id returning * into v_row;
  perform _audit('evaluation_updated', p_session, p_student, p_group, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'result', 'updated', 'submitted_at', v_row.submitted_at, 'updated_at', v_row.updated_at);
end $$;

-- Submit (or revise from the original browser) a ranking ballot: p_order lists the eligible group ids, best first.
create or replace function submit_ranking(p_session text, p_student uuid, p_order text[], p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sessions; v_status text; v_err text; v_elig text[]; v_hash text; v_ballot ranking_ballots; v_exc boolean; v_missing int; i int;
begin
  if p_token is null or length(p_token) < 16 or length(p_token) > 200 then return jsonb_build_object('ok', false, 'error', 'bad_token'); end if;
  select * into s from sessions where id = p_session;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_session'); end if;
  if not exists (select 1 from students where id = p_student and active) then return jsonb_build_object('ok', false, 'error', 'unknown_student'); end if;
  v_status := _session_status(s);
  if v_status <> 'open' then v_err := 'session_' || v_status;
  elsif s.blocked_reason is not null then v_err := 'session_blocked'; end if;
  if v_err is null then
    perform pg_advisory_xact_lock(hashtextextended('ccv:' || p_session || ':' || p_student::text, 0));
    v_elig := _eligible_groups(p_session, p_student);
    if p_order is null or array_ndims(p_order) <> 1 then v_err := 'invalid_ballot';
    elsif exists (select 1 from group_members where student_id = p_student and group_id = any(p_order)) then v_err := 'self_ranking';
    elsif cardinality(p_order) <> cardinality(v_elig)
       or (select count(distinct x) from unnest(p_order) x) <> cardinality(v_elig)
       or not (p_order <@ v_elig and v_elig <@ p_order) then v_err := 'invalid_ballot';
    elsif cardinality(v_elig) = 0 then v_err := 'no_eligible_groups';
    end if;
  end if;
  if v_err is null then
    select count(*) into v_missing from unnest(v_elig) g
      where not exists (select 1 from evaluations e where e.session_id = p_session and e.student_id = p_student and e.group_id = g);
    v_exc := exists (select 1 from ranking_exceptions where session_id = p_session and student_id = p_student);
    if v_missing > 0 and not v_exc then v_err := 'evaluations_incomplete'; end if;
  end if;
  if v_err is not null then
    perform _audit('ballot_rejected', p_session, p_student, null, jsonb_build_object('error', v_err));
    return jsonb_build_object('ok', false, 'error', v_err);
  end if;

  insert into attendance (session_id, student_id) values (p_session, p_student)
    on conflict (session_id, student_id) do update set last_activity_at = now();
  v_hash := _token_hash(p_token);
  insert into ranking_ballots (session_id, student_id, token_hash, eligible_count, used_exception)
  values (p_session, p_student, v_hash, cardinality(v_elig), v_missing > 0)
  on conflict (session_id, student_id) do nothing returning * into v_ballot;
  if v_ballot.id is null then
    select * into v_ballot from ranking_ballots where session_id = p_session and student_id = p_student for update;
    if v_ballot.token_hash <> v_hash then
      perform _audit('ballot_duplicate', p_session, p_student, null, '{}'::jsonb);
      return jsonb_build_object('ok', false, 'error', 'already_submitted');
    end if;
    delete from ranking_entries where ballot_id = v_ballot.id;
    update ranking_ballots set updated_at = now(), edit_count = edit_count + 1, eligible_count = cardinality(v_elig),
      used_exception = v_missing > 0 where id = v_ballot.id returning * into v_ballot;
    perform _audit('ballot_updated', p_session, p_student, null, '{}'::jsonb);
  else
    perform _audit('ballot_created', p_session, p_student, null, '{}'::jsonb);
  end if;
  for i in 1..cardinality(p_order) loop
    insert into ranking_entries (ballot_id, session_id, group_id, rank) values (v_ballot.id, p_session, p_order[i], i);
  end loop;
  return jsonb_build_object('ok', true, 'result', case when v_ballot.edit_count > 0 then 'updated' else 'created' end,
    'submitted_at', v_ballot.submitted_at, 'updated_at', v_ballot.updated_at);
end $$;

-- The Christmas Gift Reveal. Winners leave the database only when an approved snapshot exists AND reveal time passed.
create or replace function get_award_reveal() returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when now() < st.reveal_at then jsonb_build_object('state', 'countdown', 'reveal_at', st.reveal_at, 'server_now', now())
    when snap.id is null then jsonb_build_object('state', 'preparing', 'reveal_at', st.reveal_at, 'server_now', now())
    else jsonb_build_object('state', 'released', 'reveal_at', st.reveal_at, 'server_now', now(), 'awards', snap.public_payload) end
  from settings st
  left join lateral (select id, public_payload from award_snapshots where revoked_at is null order by approved_at desc limit 1) snap on true
  where st.id = 1
$$;

-- ======================================================================= instructor RPCs
create or replace function _require_instructor() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_instructor() then raise exception 'not_instructor' using errcode = '42501'; end if;
end $$;
revoke all on function _require_instructor() from public, anon, authenticated;

create or replace function instr_whoami() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('instructor', is_instructor(), 'server_now', now())
$$;

create or replace function instr_set_session_status(p_session text, p_status text, p_opens timestamptz default null,
  p_closes timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform _require_instructor();
  if p_status not in ('closed', 'open', 'paused', 'scheduled') then raise exception 'bad_status'; end if;
  select status into v_old from sessions where id = p_session for update;
  if not found then raise exception 'unknown_session'; end if;
  update sessions set status = p_status, opens_at = case when p_status = 'scheduled' then p_opens else opens_at end,
    closes_at = case when p_status = 'scheduled' then p_closes else closes_at end, updated_at = now() where id = p_session;
  perform _audit('session_status', p_session, null, null, jsonb_build_object('from', v_old, 'to', p_status, 'opens_at', p_opens, 'closes_at', p_closes, 'by', auth.uid()));
  return jsonb_build_object('ok', true);
end $$;

create or replace function instr_set_session_block(p_session text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _require_instructor();
  update sessions set blocked_reason = nullif(trim(p_reason), ''), updated_at = now() where id = p_session;
  perform _audit('session_block', p_session, null, null, jsonb_build_object('reason', p_reason, 'by', auth.uid()));
  return jsonb_build_object('ok', true);
end $$;

create or replace function instr_grant_ranking_exception(p_session text, p_student uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _require_instructor();
  insert into ranking_exceptions (session_id, student_id, reason) values (p_session, p_student, coalesce(p_reason, ''))
    on conflict (session_id, student_id) do update set reason = excluded.reason, granted_at = now();
  perform _audit('ranking_exception', p_session, p_student, null, jsonb_build_object('reason', p_reason, 'by', auth.uid()));
  return jsonb_build_object('ok', true);
end $$;

create or replace function instr_set_reveal_at(p_reveal_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _require_instructor();
  if _awards_released() then raise exception 'already_released'; end if;
  update settings set reveal_at = p_reveal_at, updated_at = now() where id = 1;
  perform _audit('reveal_at', null, null, null, jsonb_build_object('reveal_at', p_reveal_at, 'by', auth.uid()));
  return jsonb_build_object('ok', true);
end $$;

-- Approve an award snapshot. The public payload must contain only winners (session, award, group, client, style).
create or replace function instr_approve_awards(p_public jsonb, p_details jsonb, p_notes text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform _require_instructor();
  if jsonb_typeof(p_public) <> 'object' or jsonb_typeof(p_public -> 'sessions') <> 'array' then raise exception 'bad_payload'; end if;
  if _awards_released() then raise exception 'already_released'; end if;
  update award_snapshots set revoked_at = now() where revoked_at is null;
  insert into award_snapshots (public_payload, details, notes, approved_by) values (p_public, coalesce(p_details, '{}'), coalesce(p_notes, ''), auth.uid())
    returning id into v_id;
  perform _audit('awards_approved', null, null, null, jsonb_build_object('snapshot', v_id, 'by', auth.uid(), 'notes', p_notes));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function instr_revoke_awards() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _require_instructor();
  if _awards_released() then raise exception 'already_released'; end if;
  update award_snapshots set revoked_at = now() where revoked_at is null;
  perform _audit('awards_revoked', null, null, null, jsonb_build_object('by', auth.uid()));
  return jsonb_build_object('ok', true);
end $$;

-- ======================================================================= grants
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function get_public_sessions(), get_session_village(text), list_course_students(text),
  enter_session(text, uuid), submit_evaluation(text, uuid, text, int[], text, int), submit_ranking(text, uuid, text[], text),
  get_award_reveal(), instr_whoami(), is_instructor() to anon, authenticated;
grant execute on function instr_set_session_status(text, text, timestamptz, timestamptz), instr_set_session_block(text, text),
  instr_grant_ranking_exception(text, uuid, text), instr_set_reveal_at(timestamptz),
  instr_approve_awards(jsonb, jsonb, text), instr_revoke_awards() to authenticated;
