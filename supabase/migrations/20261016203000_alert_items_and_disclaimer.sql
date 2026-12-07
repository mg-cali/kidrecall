-- Item follows and the no-guarantee disclaimer.
-- Additive only. Existing rows stay valid: the new columns are nullable,
-- and the follow-kind check grows by one value. Row level security is
-- already on and forced. This file does not add a policy and does not
-- grant the public roles anything. The browser still never queries these
-- tables. The server uses the service role.

alter table public.alert_subscriptions
  add column item_brand text,
  add column item_product text,
  add column item_model text,
  add column disclaimer_accepted_at timestamptz,
  add column disclaimer_version text;

alter table public.alert_subscriptions
  drop constraint alert_subscriptions_kind_chk;

alter table public.alert_subscriptions
  add constraint alert_subscriptions_kind_chk
  check (follow_kind in ('category', 'brand', 'keyword', 'item'));

alter table public.alert_subscriptions
  add constraint alert_subscriptions_item_chk check (
    (
      follow_kind <> 'item'
      and item_brand is null
      and item_product is null
      and item_model is null
    )
    or (
      follow_kind = 'item'
      and item_brand is not null
      and char_length(item_brand) between 2 and 60
      and item_product is not null
      and char_length(item_product) between 2 and 80
      and (item_model is null or char_length(item_model) between 4 and 40)
    )
  );

alter table public.alert_subscriptions
  add constraint alert_subscriptions_disclaimer_chk check (
    (
      disclaimer_accepted_at is null
      and disclaimer_version is null
    )
    or (
      disclaimer_accepted_at is not null
      and disclaimer_version is not null
      and char_length(disclaimer_version) between 1 and 32
    )
  );

-- Stops a 21st follow for one email. A repeat of a follow the email
-- already has is left for the unique constraint. Runs as the caller.
-- Only the service role may execute it.
create or replace function public.alert_enforce_follow_cap()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  existing integer;
begin
  if exists (
    select 1
    from public.alert_subscriptions
    where email = new.email
      and follow_kind = new.follow_kind
      and follow_key = new.follow_key
  ) then
    return new;
  end if;

  select count(*) into existing
  from public.alert_subscriptions
  where email = new.email;

  if existing >= 20 then
    raise exception 'follow cap' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger alert_subscriptions_follow_cap
  before insert on public.alert_subscriptions
  for each row
  execute function public.alert_enforce_follow_cap();

revoke all on function public.alert_enforce_follow_cap() from public, anon, authenticated;
grant execute on function public.alert_enforce_follow_cap() to service_role;
