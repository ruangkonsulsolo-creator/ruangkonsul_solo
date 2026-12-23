-- 060 — Web Tim AI (tim.ruangkonsul.id): Arel (WhatsApp), Callista, Calva (HR)
-- Semua tabel ber-RLS. Server memakai service role setelah cek peran,
-- RLS di bawah adalah lapis kedua: staf (admin/superadmin) untuk operasional,
-- superadmin (owner) untuk fee & percakapan Callista.

-- ───────────── Arel: WhatsApp ─────────────
create table if not exists public.wa_kontak (
  id               uuid primary key default gen_random_uuid(),
  wa_id            text not null unique,            -- 628xxxxxxxxxx
  nama             text,
  label            text[] not null default '{}',    -- hot, warm, cold, klien, alumni, ...
  opt_in_promo     boolean not null default false,  -- syarat Meta untuk pesan marketing
  opt_in_at        timestamptz,
  sumber           text not null default 'whatsapp', -- whatsapp | impor | lead | manual
  catatan          text,
  profile_id       uuid references public.profiles(id) on delete set null,
  last_inbound_at  timestamptz,                     -- untuk jendela layanan 24 jam
  last_message_at  timestamptz,
  last_preview     text,
  unread           integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists wa_kontak_terakhir_idx on public.wa_kontak (last_message_at desc nulls last);
create index if not exists wa_kontak_label_idx on public.wa_kontak using gin (label);

create table if not exists public.wa_pesan (
  id           uuid primary key default gen_random_uuid(),
  kontak_id    uuid not null references public.wa_kontak(id) on delete cascade,
  wamid        text unique,
  arah         text not null check (arah in ('masuk','keluar')),
  via          text not null default 'api' check (via in ('api','app','riwayat')),
  jenis        text not null default 'text',
  isi          text,
  media        jsonb,
  status       text,                                 -- sent | delivered | read | failed
  error        text,
  dikirim_oleh uuid references public.profiles(id) on delete set null,
  waktu        timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create index if not exists wa_pesan_kontak_idx on public.wa_pesan (kontak_id, waktu desc);
create index if not exists wa_pesan_pengirim_idx on public.wa_pesan (dikirim_oleh, waktu desc) where arah = 'keluar';

create table if not exists public.wa_template (
  nama       text not null,
  bahasa     text not null,
  kategori   text,
  status     text,
  isi        text,
  komponen   jsonb,
  synced_at  timestamptz not null default now(),
  primary key (nama, bahasa)
);

create table if not exists public.wa_broadcast (
  id              uuid primary key default gen_random_uuid(),
  judul           text not null,
  template_nama   text not null,
  template_bahasa text not null default 'id',
  variabel        jsonb not null default '[]',      -- isi {{1}}, {{2}}, ... ; "{nama}" = nama kontak
  segmen          jsonb not null default '{}',      -- {label:[], aktif_hari:n}
  status          text not null default 'menunggu_owner'
                  check (status in ('menunggu_owner','disetujui','berjalan','selesai','ditolak','batal')),
  total           integer not null default 0,
  terkirim        integer not null default 0,
  gagal           integer not null default 0,
  dibuat_oleh     uuid references public.profiles(id) on delete set null,
  disetujui_oleh  uuid references public.profiles(id) on delete set null,
  disetujui_at    timestamptz,
  created_at      timestamptz not null default now()
);

create table if not exists public.wa_broadcast_penerima (
  broadcast_id uuid not null references public.wa_broadcast(id) on delete cascade,
  kontak_id    uuid not null references public.wa_kontak(id) on delete cascade,
  status       text not null default 'antri' check (status in ('antri','proses','terkirim','gagal')),
  wamid        text,
  error        text,
  primary key (broadcast_id, kontak_id)
);
create index if not exists wa_bc_penerima_antri_idx on public.wa_broadcast_penerima (broadcast_id) where status = 'antri';

create or replace function public.tambah_unread_wa(p_kontak uuid, p_n integer)
returns void language sql security definer set search_path = '' as $$
  update public.wa_kontak set unread = unread + greatest(p_n, 0) where id = p_kontak;
$$;
revoke execute on function public.tambah_unread_wa(uuid, integer) from public, anon, authenticated;
grant execute on function public.tambah_unread_wa(uuid, integer) to service_role;

-- Ambil n penerima broadcast secara atomik (dua tab tidak mengirim dua kali).
create or replace function public.klaim_penerima_broadcast(p_broadcast uuid, p_n integer)
returns setof uuid language sql security definer set search_path = '' as $$
  update public.wa_broadcast_penerima r set status = 'proses'
  where r.broadcast_id = p_broadcast and r.kontak_id in (
    select kontak_id from public.wa_broadcast_penerima
    where broadcast_id = p_broadcast and status = 'antri'
    limit greatest(p_n, 0) for update skip locked)
  returning r.kontak_id;
$$;
revoke execute on function public.klaim_penerima_broadcast(uuid, integer) from public, anon, authenticated;
grant execute on function public.klaim_penerima_broadcast(uuid, integer) to service_role;

-- ───────────── Callista: orkestrator ─────────────
create table if not exists public.callista_pesan (
  id          uuid primary key default gen_random_uuid(),
  peran       text not null check (peran in ('owner','callista')),
  isi         text not null,
  status      text not null default 'selesai' check (status in ('antri','diproses','selesai','gagal')),
  pengirim    uuid references public.profiles(id) on delete set null,
  tugas_id    uuid,
  diambil_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists callista_pesan_antri_idx on public.callista_pesan (created_at) where status in ('antri','diproses');

create table if not exists public.callista_tugas (
  id            uuid primary key default gen_random_uuid(),
  judul         text not null,
  rincian       text,
  diminta_oleh  uuid references public.profiles(id) on delete set null,
  status        text not null default 'menunggu_owner'
                check (status in ('menunggu_owner','dikirim','ditolak','selesai')),
  catatan_owner text,
  diputus_at    timestamptz,
  created_at    timestamptz not null default now()
);

create table if not exists public.callista_status (
  id          smallint primary key default 1 check (id = 1),
  terakhir_at timestamptz
);
insert into public.callista_status (id) values (1) on conflict (id) do nothing;

-- Klaim pesan antrian berikutnya untuk jembatan VPS (atomik; pesan macet >15 menit diambil ulang).
create or replace function public.klaim_pesan_callista()
returns setof public.callista_pesan language sql security definer set search_path = '' as $$
  update public.callista_pesan p set status = 'diproses', diambil_at = now()
  where p.id = (
    select id from public.callista_pesan
    where peran = 'owner' and (status = 'antri' or (status = 'diproses' and diambil_at < now() - interval '15 minutes'))
    order by created_at limit 1 for update skip locked)
  returning p.*;
$$;
revoke execute on function public.klaim_pesan_callista() from public, anon, authenticated;
grant execute on function public.klaim_pesan_callista() to service_role;

-- ───────────── Calva: HR ─────────────
create table if not exists public.tim_anggota (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid unique references public.profiles(id) on delete set null,
  nama         text not null,
  peran        text not null check (peran in ('admin','mentor','owner')),
  wa           text,
  aktif        boolean not null default true,
  skema_fee    text not null default 'persen' check (skema_fee in ('persen','tetap')),
  nilai_fee    integer not null default 0,           -- persen (0-100) atau rupiah per bulan
  mulai_kerja  date,
  catatan      text,
  created_at   timestamptz not null default now()
);

create table if not exists public.tim_absensi (
  id          uuid primary key default gen_random_uuid(),
  anggota_id  uuid not null references public.tim_anggota(id) on delete cascade,
  tanggal     date not null default (now() at time zone 'Asia/Jakarta')::date,
  masuk_at    timestamptz,
  pulang_at   timestamptz,
  status      text not null default 'hadir' check (status in ('hadir','izin','sakit','alpa','libur')),
  catatan     text,
  unique (anggota_id, tanggal)
);

create table if not exists public.tim_fee (
  id          uuid primary key default gen_random_uuid(),
  anggota_id  uuid not null references public.tim_anggota(id) on delete cascade,
  periode     date not null,                          -- tanggal 1 bulan tsb
  dasar       integer not null default 0,             -- omzet sesi selesai (mentor)
  jumlah      integer not null default 0,
  bonus       integer not null default 0,
  potongan    integer not null default 0,
  rincian     jsonb not null default '{}',
  status      text not null default 'draf' check (status in ('draf','disetujui','dibayar')),
  dibayar_at  timestamptz,
  catatan     text,
  updated_at  timestamptz not null default now(),
  unique (anggota_id, periode)
);

create table if not exists public.tim_kandidat (
  id                 uuid primary key default gen_random_uuid(),
  nama               text not null,
  wa                 text,
  email              text,
  posisi             text not null default 'mentor',
  bidang             text,
  tautan_cv          text,
  tahap              text not null default 'baru'
                     check (tahap in ('baru','seleksi','wawancara','uji_coba','diterima','ditolak')),
  jadwal_wawancara   timestamptz,
  nilai              smallint check (nilai between 1 and 5),
  catatan            text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ───────────── RLS ─────────────
do $$
declare t text;
begin
  foreach t in array array['wa_kontak','wa_pesan','wa_template','wa_broadcast','wa_broadcast_penerima',
                           'callista_tugas','tim_anggota','tim_absensi','tim_kandidat']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_staf', t);
    execute format('create policy %I on public.%I for all using (public.is_staff()) with check (public.is_staff())', t || '_staf', t);
  end loop;
  foreach t in array array['callista_pesan','callista_status','tim_fee']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('create policy %I on public.%I for all using (public.is_superadmin()) with check (public.is_superadmin())', t || '_owner', t);
  end loop;
end $$;

-- Tidak ada grant ke anon: semua akses lewat server (service role) atau staf login.
revoke all on public.wa_kontak, public.wa_pesan, public.wa_template, public.wa_broadcast,
  public.wa_broadcast_penerima, public.callista_pesan, public.callista_status, public.callista_tugas,
  public.tim_anggota, public.tim_absensi, public.tim_fee, public.tim_kandidat from anon;

-- Isi awal anggota tim dari akun admin & mentor yang sudah ada.
insert into public.tim_anggota (profile_id, nama, peran, wa)
select p.id, coalesce(nullif(p.full_name, ''), 'Tanpa nama'),
       case p.role when 'superadmin' then 'owner' when 'admin' then 'admin' else 'mentor' end,
       p.whatsapp
from public.profiles p
where p.role in ('admin','superadmin','mentor')
on conflict (profile_id) do nothing;
