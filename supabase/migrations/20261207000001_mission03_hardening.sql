-- Mission 03 hardening. Additive: no table is dropped, no row is changed or deleted.
--   1. One server clock (_clock) for every time rule, so tests can move time in an isolated database.
--   2. Presentation-date enforcement: a session can only be open, paused or scheduled on ITS OWN date
--      (America/New_York). Left open by mistake, a Tuesday session reads as closed on Wednesday and stays closed on
--      Friday. Ordinary controls cannot open a session on another date; an exceptional override needs an explicit
--      flag plus a written reason, applies to that one calendar day only, and is audited.
--   3. The per-student write limit now also covers ranking ballots.
-- Function signature change: instr_set_session_status gains p_override and p_reason (old 4-argument form removed so
-- PostgREST calls stay unambiguous).

-- ======================================================================= clock
create or replace function _clock() returns timestamptz
language sql stable set search_path = public as $$ select now() $$;

create or replace function _today_et() returns date
language sql stable set search_path = public as $$ select (_clock() at time zone 'America/New_York')::date $$;

-- ======================================================================= override columns
alter table sessions add column if not exists override_date   date;
alter table sessions add column if not exists override_reason text;
alter table sessions add column if not exists override_by     uuid;

-- ======================================================================= effective status
-- open/paused/scheduled count only on the session's own ET date (or the single overridden date). Otherwise the session
-- is 'upcoming' before its date and 'closed' after it, whatever was left in the status column.
create or replace function _session_status(s sessions) returns text
language sql stable set search_path = public as $$
  select case
    when s.status = 'closed' then case when _today_et() < s.day then 'upcoming' else 'closed' end
    when _today_et() <> s.day and _today_et() is distinct from s.override_date
      then case when _today_et() < s.day then 'upcoming' else 'closed' end
    when s.status = 'open'   then 'open'
    when s.status = 'paused' then 'paused'
    when s.status = 'scheduled' then case when _clock() < s.opens_at then 'upcoming' when _clock() < s.closes_at then 'open' else 'closed' end
    else 'closed' end
$$;

create or replace function _awards_released() returns boolean
language sql stable set search_path = public as $$
  select _clock() >= (select reveal_at from settings where id = 1)
     and exists (select 1 from award_snapshots where revoked_at is null)
$$;

create or replace function get_award_reveal() returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when _clock() < st.reveal_at then jsonb_build_object('state', 'countdown', 'reveal_at', st.reveal_at, 'server_now', _clock())
    when snap.id is null then jsonb_build_object('state', 'preparing', 'reveal_at', st.reveal_at, 'server_now', _clock())
    else jsonb_build_object('state', 'released', 'reveal_at', st.reveal_at, 'server_now', _clock(), 'awards', snap.public_payload) end
  from settings st
  left join lateral (select id, public_payload from award_snapshots where revoked_at is null order by approved_at desc limit 1) snap on true
  where st.id = 1
$$;

create or replace function get_public_sessions()
returns table (id text, course_code text, day date, label text, status text, group_count int, opens_at timestamptz,
               closes_at timestamptz, blocked boolean, results_available boolean, server_now timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.course_code, s.day, s.label, _session_status(s),
         (select count(*)::int from session_groups sg where sg.session_id = s.id), s.opens_at, s.closes_at,
         s.blocked_reason is not null, _awards_released(), _clock()
  from sessions s order by s.day, s.id
$$;

create or replace function instr_whoami() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('instructor', is_instructor(), 'server_now', _clock())
$$;

-- ======================================================================= session controls
drop function if exists instr_set_session_status(text, text, timestamptz, timestamptz);

create or replace function instr_set_session_status(p_session text, p_status text, p_opens timestamptz default null,
  p_closes timestamptz default null, p_override boolean default false, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sessions; v_today date := _today_et(); v_date date; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_override date;
begin
  perform _require_instructor();
  if p_status not in ('closed', 'open', 'paused', 'scheduled') then raise exception 'bad_status'; end if;
  select * into s from sessions where id = p_session for update;
  if not found then raise exception 'unknown_session'; end if;

  if p_status = 'closed' then
    update sessions set status = 'closed', override_date = null, override_reason = null, override_by = null, updated_at = _clock()
      where id = p_session;
    perform _audit('session_status', p_session, null, null, jsonb_build_object('from', s.status, 'to', 'closed', 'by', auth.uid()));
    return jsonb_build_object('ok', true);
  end if;

  if p_status = 'scheduled' then
    if p_opens is null or p_closes is null or p_closes <= p_opens then raise exception 'bad_schedule'; end if;
    if p_closes <= _clock() then raise exception 'schedule_in_past'; end if;
    v_date := (p_opens at time zone 'America/New_York')::date;
    if ((p_closes - interval '1 microsecond') at time zone 'America/New_York')::date <> v_date then raise exception 'schedule_spans_dates'; end if;
  else
    v_date := v_today;
  end if;

  if v_date <> s.day then
    if not coalesce(p_override, false) then
      raise exception 'wrong_presentation_date' using detail = format('%s is scheduled for %s; today (ET) is %s', s.label, s.day, v_today);
    end if;
    if v_reason is null or length(v_reason) < 5 then raise exception 'override_reason_required'; end if;
    v_override := v_date;
  end if;

  update sessions set status = p_status,
    opens_at  = case when p_status = 'scheduled' then p_opens  else opens_at  end,
    closes_at = case when p_status = 'scheduled' then p_closes else closes_at end,
    override_date = v_override, override_reason = case when v_override is null then null else v_reason end,
    override_by = case when v_override is null then null else auth.uid() end,
    updated_at = _clock()
  where id = p_session;
  perform _audit(case when v_override is null then 'session_status' else 'session_override' end, p_session, null, null,
    jsonb_build_object('from', s.status, 'to', p_status, 'opens_at', p_opens, 'closes_at', p_closes, 'by', auth.uid(),
      'override_date', v_override, 'reason', case when v_override is null then null else v_reason end));
  return jsonb_build_object('ok', true, 'override_date', v_override);
end $$;

-- ======================================================================= ranking: same write limit as evaluations
create or replace function submit_ranking(p_session text, p_student uuid, p_order text[], p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sessions; v_status text; v_err text; v_elig text[]; v_hash text; v_ballot ranking_ballots; v_exc boolean; v_missing int; i int;
  v_writes int; v_max int;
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
    select max_writes_per_hour into v_max from settings where id = 1;
    select count(*) into v_writes from audit_events
      where student_id = p_student and kind in ('evaluation_created', 'evaluation_updated', 'ballot_created', 'ballot_updated') and at > now() - interval '1 hour';
    if v_writes >= v_max then v_err := 'rate_limited'; end if;
  end if;
  if v_err is null then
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

-- ======================================================================= grants (re-stated; helpers stay private)
revoke all on table sessions from anon, authenticated;
grant select on sessions to authenticated;            -- still filtered by the instructor_read RLS policy
revoke all on function _clock(), _today_et(), _session_status(sessions), _awards_released() from public, anon, authenticated;
revoke all on function instr_set_session_status(text, text, timestamptz, timestamptz, boolean, text) from public, anon;
grant execute on function instr_set_session_status(text, text, timestamptz, timestamptz, boolean, text) to authenticated;
revoke all on function get_award_reveal(), get_public_sessions(), instr_whoami(), submit_ranking(text, uuid, text[], text) from public;
grant execute on function get_award_reveal(), get_public_sessions(), instr_whoami(), submit_ranking(text, uuid, text[], text) to anon, authenticated;
