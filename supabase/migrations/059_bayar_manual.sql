-- Mode Bayar Manual (QRIS statis) — PAYMENT_PROVIDER=manual
alter table public.payments
  add column if not exists kode_unik smallint,
  add column if not exists klaim_bayar_at timestamptz;

create index if not exists payments_manual_pending_idx
  on public.payments (status, klaim_bayar_at) where kode_unik is not null;

create table if not exists public.pengaturan_bayar (
  id smallint primary key default 1 check (id = 1),
  qris_url text,
  nama_penerima text,
  jam_konfirmasi text default '08.00–22.00 WIB',
  updated_at timestamptz not null default now()
);
insert into public.pengaturan_bayar (id) values (1) on conflict (id) do nothing;

alter table public.pengaturan_bayar enable row level security;
drop policy if exists pengaturan_bayar_baca on public.pengaturan_bayar;
create policy pengaturan_bayar_baca on public.pengaturan_bayar for select using (true);
drop policy if exists pengaturan_bayar_staf on public.pengaturan_bayar;
create policy pengaturan_bayar_staf on public.pengaturan_bayar for all
  using (public.is_staff()) with check (public.is_staff());
grant select on public.pengaturan_bayar to anon, authenticated;
grant insert, update on public.pengaturan_bayar to authenticated;
