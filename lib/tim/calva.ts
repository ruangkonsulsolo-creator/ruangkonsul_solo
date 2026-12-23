import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Data HR untuk Calva. Fee hanya diisi untuk owner. */

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export function tanggalWib(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
}

export function awalBulan(periode?: string | null): string {
  const p = periode && /^\d{4}-\d{2}$/.test(periode) ? periode : tanggalWib().slice(0, 7);
  return `${p}-01`;
}

export type Anggota = {
  id: string; profile_id: string | null; nama: string; peran: "admin" | "mentor" | "owner";
  wa: string | null; aktif: boolean; skema_fee: "persen" | "tetap"; nilai_fee: number; mulai_kerja: string | null; catatan: string | null;
};

export async function ambilCalva(opsi: { owner: boolean; periode?: string | null }) {
  const db = createAdminClient();
  const hariIni = tanggalWib();
  const periode = awalBulan(opsi.periode);
  const akhirPeriode = new Date(new Date(periode + "T00:00:00+07:00").getTime());
  akhirPeriode.setMonth(akhirPeriode.getMonth() + 1);
  const sepekan = tanggalWib(new Date(Date.now() + 7 * 86400_000));
  const sejak30 = new Date(Date.now() - 30 * 86400_000).toISOString();

  const [anggotaR, mentorR, ketersediaanR, bookingR, absensiR, kandidatR, pesanR] = await Promise.all([
    db.from("tim_anggota").select("*").order("peran").order("nama"),
    db.from("mentor_profiles").select("id, user_id, is_available, specializations, profil:profiles!mentor_profiles_user_id_fkey(full_name, is_active)"),
    db.from("mentor_availability").select("mentor_id, day_of_week, start_time, end_time, is_active").eq("is_active", true),
    db.from("bookings").select("id, booking_number, mentor_id, status, topic, slot:booking_slots(slot_date, slot_start, slot_end), pelanggan:profiles!bookings_customer_id_fkey(full_name)")
      .in("status", ["pending", "confirmed"]).limit(300),
    db.from("tim_absensi").select("*").gte("tanggal", periode).lt("tanggal", tanggalWib(akhirPeriode)),
    db.from("tim_kandidat").select("*").order("created_at", { ascending: false }).limit(200),
    db.from("wa_pesan").select("kontak_id, arah, via, dikirim_oleh, waktu").gte("waktu", sejak30).order("waktu").limit(20000),
  ]);

  const anggota = (anggotaR.data ?? []) as Anggota[];
  const mentor = (mentorR.data ?? []) as any[];
  const namaMentor = new Map(mentor.map((m) => [m.id, m.profil?.full_name ?? "Mentor"]));

  // Jadwal: pola mingguan + sesi 7 hari ke depan.
  const jadwal = mentor.filter((m) => m.profil?.is_active !== false).map((m) => ({
    mentor_id: m.id,
    nama: m.profil?.full_name ?? "Mentor",
    tersedia: m.is_available,
    bidang: m.specializations ?? [],
    pola: (ketersediaanR.data ?? []).filter((k: any) => k.mentor_id === m.id)
      .sort((a: any, b: any) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time))
      .map((k: any) => `${HARI[k.day_of_week]} ${k.start_time.slice(0, 5)}–${k.end_time.slice(0, 5)}`),
  }));
  const sesi = ((bookingR.data ?? []) as any[])
    .filter((b) => b.slot?.slot_date && b.slot.slot_date >= hariIni && b.slot.slot_date <= sepekan)
    .sort((a, b) => (a.slot.slot_date + a.slot.slot_start).localeCompare(b.slot.slot_date + b.slot.slot_start))
    .map((b) => ({
      id: b.id, nomor: b.booking_number, status: b.status, topik: b.topic,
      mentor: namaMentor.get(b.mentor_id) ?? "Mentor", klien: b.pelanggan?.full_name ?? "Klien",
      tanggal: b.slot.slot_date, jam: `${b.slot.slot_start.slice(0, 5)}–${b.slot.slot_end.slice(0, 5)}`,
    }));

  // Kinerja admin 30 hari: jumlah balasan dari web + rata-rata waktu respons.
  const perKontak = new Map<string, any[]>();
  for (const p of (pesanR.data ?? []) as any[]) {
    if (!perKontak.has(p.kontak_id)) perKontak.set(p.kontak_id, []);
    perKontak.get(p.kontak_id)!.push(p);
  }
  const respons = new Map<string, number[]>();
  let menungguDibalas = 0;
  for (const daftar of perKontak.values()) {
    let tunggu: string | null = null;
    for (const p of daftar) {
      if (p.arah === "masuk") { if (!tunggu) tunggu = p.waktu; continue; }
      if (tunggu) {
        const kunci = p.via === "api" && p.dikirim_oleh ? p.dikirim_oleh : "hp";
        const menit = (new Date(p.waktu).getTime() - new Date(tunggu).getTime()) / 60000;
        if (!respons.has(kunci)) respons.set(kunci, []);
        respons.get(kunci)!.push(menit);
        tunggu = null;
      }
    }
    if (tunggu) menungguDibalas++;
  }
  const kirimPer = new Map<string, number>();
  for (const p of (pesanR.data ?? []) as any[]) {
    if (p.arah === "keluar" && p.via === "api" && p.dikirim_oleh) kirimPer.set(p.dikirim_oleh, (kirimPer.get(p.dikirim_oleh) ?? 0) + 1);
  }
  const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)]); };
  const absensi = (absensiR.data ?? []) as any[];
  const kinerja = anggota.filter((x) => x.peran !== "mentor" && x.aktif).map((x) => {
    const milik = absensi.filter((r) => r.anggota_id === x.id);
    return {
      anggota_id: x.id, nama: x.nama, peran: x.peran,
      balasan_30h: x.profile_id ? kirimPer.get(x.profile_id) ?? 0 : 0,
      median_respons_menit: x.profile_id ? median(respons.get(x.profile_id) ?? []) : null,
      hadir: milik.filter((r) => r.status === "hadir").length,
      izin_sakit: milik.filter((r) => r.status === "izin" || r.status === "sakit").length,
      alpa: milik.filter((r) => r.status === "alpa").length,
      hari_ini: milik.find((r) => r.tanggal === hariIni) ?? null,
    };
  });

  // Fee bulan ini (owner saja).
  let fee: any[] | null = null;
  if (opsi.owner) {
    const { data: selesai } = await db.from("bookings").select("mentor_id, price_idr, completed_at")
      .eq("status", "completed").gte("completed_at", new Date(periode + "T00:00:00+07:00").toISOString()).lt("completed_at", akhirPeriode.toISOString());
    const { data: tersimpan } = await db.from("tim_fee").select("*").eq("periode", periode);
    const mentorDariProfil = new Map(mentor.map((m) => [m.user_id, m.id]));
    fee = anggota.filter((x) => x.aktif && x.peran !== "owner").map((x) => {
      const mid = x.profile_id ? mentorDariProfil.get(x.profile_id) : null;
      const sesiSelesai = (selesai ?? []).filter((b: any) => mid && b.mentor_id === mid);
      const dasar = sesiSelesai.reduce((s: number, b: any) => s + (b.price_idr ?? 0), 0);
      const hitung = x.skema_fee === "persen" ? Math.round((dasar * x.nilai_fee) / 100) : x.nilai_fee;
      const simpan = (tersimpan ?? []).find((t: any) => t.anggota_id === x.id);
      return {
        anggota_id: x.id, nama: x.nama, peran: x.peran, skema: x.skema_fee, nilai: x.nilai_fee,
        sesi: sesiSelesai.length, dasar, usulan: hitung,
        tersimpan: simpan ?? null,
      };
    });
  }

  return {
    hariIni, periode: periode.slice(0, 7), anggota, jadwal, sesi, kinerja,
    menungguDibalas, balasanDariHp: respons.get("hp")?.length ?? 0,
    kandidat: kandidatR.data ?? [], fee,
  };
}

export type DataCalva = Awaited<ReturnType<typeof ambilCalva>>;
