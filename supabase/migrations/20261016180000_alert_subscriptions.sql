-- Email alerts. The browser never queries these tables.
-- Row level security is on, and there are no policies, so the public
-- roles cannot read or write rows. The server uses the service role,
-- which bypasses row level security. Do not add a policy for anon or
-- authenticated.

create table public.alert_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  follow_kind text not null,
  follow_value text not null,
  follow_key text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  constraint alert_subscriptions_email_chk check (
    char_length(email) between 3 and 254
    and email = lower(email)
    and position('@' in email) > 1
  ),
  constraint alert_subscriptions_kind_chk check (follow_kind in ('category', 'brand', 'keyword')),
  constraint alert_subscriptions_value_chk check (char_length(follow_value) between 1 and 80),
  constraint alert_subscriptions_key_chk check (char_length(follow_key) between 1 and 80),
  constraint alert_subscriptions_status_chk check (status in ('pending', 'active')),
  constraint alert_subscriptions_target_unique unique (email, follow_kind, follow_key)
);

create index alert_subscriptions_active_idx
  on public.alert_subscriptions (email)
  where status = 'active';

-- One row per subscription and recall, so a digest cannot be queued twice.
create table public.alert_deliveries (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.alert_subscriptions (id) on delete cascade,
  recall_id text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint alert_deliveries_recall_chk check (char_length(recall_id) between 1 and 120),
  constraint alert_deliveries_once unique (subscription_id, recall_id)
);

create index alert_deliveries_unsent_idx
  on public.alert_deliveries (subscription_id)
  where sent_at is null;

-- Recalls already considered by the daily job. The first run fills this
-- and sends nothing, so the historical import is not emailed.
create table public.alert_seen_recalls (
  recall_id text primary key,
  seen_at timestamptz not null default now(),
  constraint alert_seen_recalls_id_chk check (char_length(recall_id) between 1 and 120)
);

create table public.alert_job_state (
  id smallint primary key,
  baselined_at timestamptz,
  last_run_at timestamptz,
  constraint alert_job_state_singleton_chk check (id = 1)
);

insert into public.alert_job_state (id, baselined_at, last_run_at)
values (1, null, null);

-- Buckets are hashes. The table does not store an email address or a network address.
create table public.alert_rate_limits (
  bucket text primary key,
  window_start timestamptz not null,
  hits integer not null,
  constraint alert_rate_limits_bucket_chk check (char_length(bucket) between 8 and 128),
  constraint alert_rate_limits_hits_chk check (hits >= 0)
);

-- Runs as the caller. Only the service role may execute it.
create or replace function public.alert_bump_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_hits integer;
begin
  if p_bucket is null or char_length(p_bucket) < 8 or char_length(p_bucket) > 128
     or p_limit is null or p_limit < 1 or p_limit > 1000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    return false;
  end if;

  insert into public.alert_rate_limits as rl (bucket, window_start, hits)
  values (p_bucket, now(), 1)
  on conflict (bucket) do update
    set
      hits = case
        when rl.window_start <= now() - make_interval(secs => p_window_seconds) then 1
        else rl.hits + 1
      end,
      window_start = case
        when rl.window_start <= now() - make_interval(secs => p_window_seconds) then now()
        else rl.window_start
      end
  returning hits into new_hits;

  return new_hits <= p_limit;
end;
$$;

alter table public.alert_subscriptions enable row level security;
alter table public.alert_deliveries enable row level security;
alter table public.alert_seen_recalls enable row level security;
alter table public.alert_job_state enable row level security;
alter table public.alert_rate_limits enable row level security;

alter table public.alert_subscriptions force row level security;
alter table public.alert_deliveries force row level security;
alter table public.alert_seen_recalls force row level security;
alter table public.alert_job_state force row level security;
alter table public.alert_rate_limits force row level security;

revoke all on table public.alert_subscriptions from public, anon, authenticated;
revoke all on table public.alert_deliveries from public, anon, authenticated;
revoke all on table public.alert_seen_recalls from public, anon, authenticated;
revoke all on table public.alert_job_state from public, anon, authenticated;
revoke all on table public.alert_rate_limits from public, anon, authenticated;

grant select, insert, update, delete on table public.alert_subscriptions to service_role;
grant select, insert, update, delete on table public.alert_deliveries to service_role;
grant select, insert, update, delete on table public.alert_seen_recalls to service_role;
grant select, insert, update, delete on table public.alert_job_state to service_role;
grant select, insert, update, delete on table public.alert_rate_limits to service_role;

revoke all on function public.alert_bump_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.alert_bump_rate_limit(text, integer, integer) to service_role;
