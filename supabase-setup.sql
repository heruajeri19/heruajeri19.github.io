-- Jalankan SQL ini sekali di Supabase SQL Editor untuk mengaktifkan penyimpanan /admin publik.
create table if not exists public.portfolio_store (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

alter table public.portfolio_store enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.portfolio_store to anon;
grant select, insert, update on public.portfolio_store to authenticated;

-- Semua pengunjung publik boleh membaca konten portofolio
create policy "Public read portfolio"
  on public.portfolio_store for select
  using (true);

-- Hanya admin yang sudah login (Supabase Auth) yang boleh mengubah konten
create policy "Authenticated admin write portfolio"
  on public.portfolio_store for insert
  to authenticated
  with check (true);

create policy "Authenticated admin update portfolio"
  on public.portfolio_store for update
  to authenticated
  using (true)
  with check (true);
