-- UC04 Crop Stress dashboard — Supabase schema
-- Run once in the Supabase SQL editor.

create table if not exists public.uc04_kv (
  id    bigint primary key,
  key   text unique not null,
  value jsonb not null
);

create table if not exists public.uc04_review_queue (
  id                  bigint primary key,
  record_id           text not null,
  plot_id             text not null,
  farm_id             text,
  crop                text,
  date                date not null,
  queue_rank          int,
  risk                double precision,
  exp_yield_loss      double precision,
  yield_lo            double precision,
  yield_hi            double precision,
  decision_state      text,
  uncertainty_reasons text,
  group_name          text,
  soil_moisture_pct   double precision,
  air_temperature_c   double precision,
  rainfall_mm         double precision,
  canopy_index        double precision,
  growth_day          double precision,
  n_missing_core      int,
  patch_present       int,
  time_source         text,
  farm_source         text,
  note_cat            text,
  drivers             text
);
create index if not exists uc04_review_queue_date_idx on public.uc04_review_queue (date, queue_rank);
create index if not exists uc04_review_queue_plot_idx on public.uc04_review_queue (plot_id);

create table if not exists public.uc04_daily (
  id                  bigint primary key,
  date                date not null,
  eligible            int,
  selected            int,
  uncertain           int,
  mean_risk           double precision,
  mean_exp_yield_loss double precision
);

-- Read-only public access for the dashboard (anon key). Writes need the service key.
alter table public.uc04_kv           enable row level security;
alter table public.uc04_review_queue enable row level security;
alter table public.uc04_daily        enable row level security;
drop policy if exists "public read" on public.uc04_kv;
drop policy if exists "public read" on public.uc04_review_queue;
drop policy if exists "public read" on public.uc04_daily;
create policy "public read" on public.uc04_kv           for select using (true);
create policy "public read" on public.uc04_review_queue for select using (true);
create policy "public read" on public.uc04_daily        for select using (true);
