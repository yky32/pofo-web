-- Stripe customer + subscription IDs on profiles (idempotent)

alter table public.profiles
  add column if not exists stripe_customer_id text;

alter table public.profiles
  add column if not exists stripe_subscription_id text;

alter table public.profiles
  add column if not exists stripe_price_id text;

create unique index if not exists profiles_stripe_customer_id_uidx
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

comment on column public.profiles.stripe_customer_id is
  'Stripe Customer id (cus_…). Source of truth for portal + invoices.';
comment on column public.profiles.stripe_subscription_id is
  'Active Stripe Subscription id (sub_…) when on Solo/Pro.';
comment on column public.profiles.stripe_price_id is
  'Current Stripe Price id for the subscription.';
