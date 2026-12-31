"use client";

import { TombolUnduh } from "@/components/periksa/TombolUnduh";

import { JENIS_PARAFRASE, LABEL_JENIS_PARAFRASE, LABEL_PAKET_PARAFRASE, PAKET_PARAFRASE, hargaDenganTambahan, persenTambahanPenurunan, type JenisParafrase, type PaketParafrase } from "@/lib/periksa/manual";
import type { TarifManual } from "@/lib/periksa/tarif";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { TANPA_HABIS, type TabLayanan } from "@/lib/periksa/stok";
import Link from "next/link";
import {
  AlertTriangle, CheckCircle2,
  ArrowRight, Loader2, FileText, Upload, Copy, Check, X, FileDown,
  Clock, ShieldCheck,
  History,
} from "lucide-react";
import {
  hitungBiaya,
  hitungKata,
  maksKata,
  MIN_KATA,
  TARIF,
  type HasilPeriksa,
  type JenisPeriksa,
} from "@/lib/periksa/types";
import { penyediaAktif } from "@/lib/periksa/daftar-penyedia";
import {
  BerkasTidakDidukung,
  EKSTENSI_DIDUKUNG,
  ekstrakTeks,
} from "@/lib/periksa/ekstrak";
import { formatRupiah } from "@/lib/utils/format-currency";
import { labelAi, labelKemiripan } from "@/lib/periksa/persen-berubah";
import { BATAS_KATA_BESAR, FORMAT_LAPORAN } from "@/lib/periksa/manual";
import { RiwayatPeriksa } from "@/components/periksa/RiwayatPeriksa";
import { bersihkanKodeSitasi } from "@/lib/periksa/bersihkan";
import { StatusPesanan } from "@/components/periksa/StatusPesanan";
import { AjakSimpanWa } from "@/components/periksa/AjakSimpanWa";
import { FormRefund } from "@/components/periksa/FormRefund";
import { NAMA_GATEWAY } from "@/lib/payment/nama-gateway";
import { BRAND } from "@/lib/brand";

const rupiah = (n: number) => formatRupiah(n);
const angka = (n: number) => n.toLocaleString("id-ID");

export type Tab = "plagiasi" | "ai" | "drillbit" | "parafrase";

/** Berkas yang diterima pesanan laporan manual (sama dengan /api/periksa/manual). */
const EKSTENSI_MANUAL = [".pdf", ".doc", ".docx"];
const MIME_MANUAL: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const MAKS_UKURAN = 50 * 1024 * 1024;
/** Maksimal file per transaksi laporan manual. */
const MAKS_FILE = 5;

/** Satu file di antrean pesanan laporan manual. */
type ItemBerkas = {
  kunci: string;
  file: File;
  /** null = kata tak terhitung (PDF/DOC) — ukuran dipilih customer lewat `besar`. */
  kata: number | null;
  besar: boolean;
  membaca: boolean;
};

function ekstensi(nama: string) {
  const i = nama.lastIndexOf(".");
  return i < 0 ? "" : nama.slice(i).toLowerCase();
}

/**
 * Halaman layanan cek naskah dalam bentuk tab: Cek Plagiasi, Cek AI,
 * Cek DrillBit, Jasa Parafrase.
 *
 * Tiap tab memakai susunan yang sama supaya customer tidak perlu belajar
 * ulang: judul + ringkasan harga di atas, lalu dua kolom —
 * kiri unggah dokumen (dengan rumus harga yang jelas), kanan kontak dan
 * ringkasan pesanan dengan total bayar dan satu tombol bayar.
 *
 * Plagiasi & DrillBit = laporan dikerjakan tim (berkas asli diunggah).
 * AI & Parafrase = instan; dibayar dari saldo, kekurangannya lewat QRIS.
 */
export function KotakPeriksa({
  tarif = TARIF,
  aktif = { kemiripan: true, ai: true, parafrase: true },
  manual = { kecil: 15000, besar: 20000, lama: 8000, aktif: false, drillbit: 10000, drillbitAktif: false, parafrase: 5000, parafraseMin: 0, parafraseAktif: false,
    parafrasePaket: { nyantai: { harga: 5000, jam: 48, aktif: true }, express: { harga: 6500, jam: 24, aktif: true }, mepet: { harga: 8000, jam: 12, aktif: true } } },
  minimum = { kemiripan: 0, ai: 0, parafrase: 0 },
  awalRiwayat = false,
  parafraseSiap = true,
  habis = TANPA_HABIS,
  awalTab,
  tanpaJudul = false,
}: {
  /** Halaman landing yang sudah punya hero sendiri menyembunyikan judul layanan di form. */
  tanpaJudul?: boolean;
  /** Layanan yang ditutup admin karena stok habis: tab abu-abu "Habis", tidak bisa diklik. */
  habis?: Record<TabLayanan, boolean>;
  /** Tab yang langsung terbuka (halaman layanan /cek-ai, /parafrase, dst). */
  awalTab?: Tab;
  /** Kunci model bahasa parafrase sudah disetel di server? */
  parafraseSiap?: boolean;
  /** Buka sub tab Riwayat Pesanan lebih dulu (?tab=riwayat). */
  awalRiwayat?: boolean;
  /** Tarif per 1.000 kata dari Admin > Tarif Pemeriksaan. */
  tarif?: Record<JenisPeriksa, number>;
  aktif?: Record<JenisPeriksa, boolean>;
  /** Tarif per berkas cek plagiarisme manual (laporan diunggah tim). */
  manual?: TarifManual;
  /** Biaya minimum per pemeriksaan instan. */
  minimum?: Record<JenisPeriksa, number>;
} = {}) {
  // Nama penyedia hanya tampil kalau penyedianya benar-benar dikonfigurasi.
  const pAI = penyediaAktif("ai");

  const TABS = (
    [
      manual.aktif && { id: "plagiasi", label: "Cek Plagiasi" },
      aktif.ai && { id: "ai", label: "Cek AI" },
      manual.drillbitAktif && { id: "drillbit", label: "Cek DrillBit" },
      (manual.parafraseAktif || aktif.parafrase) && { id: "parafrase", label: "Jasa Parafrase" },
    ].filter(Boolean) as { id: Tab; label: string }[]
  );

  const tersedia = TABS.filter((t) => !habis[t.id]);
  const semuaHabis = TABS.length > 0 && tersedia.length === 0;
  const [tab, setTab] = useState<Tab>(
    (awalTab && tersedia.some((t) => t.id === awalTab) ? awalTab : tersedia[0]?.id ?? TABS[0]?.id) ?? "ai"
  );
  // Halaman layanan (/cek-ai dll.) yang layanannya sedang habis dialihkan ke tab lain.
  const [awalHabis, setAwalHabis] = useState(!!awalTab && !!habis[awalTab] && !semuaHabis);
  const tabHabis = !!habis[tab];
  const [riwayat, setRiwayat] = useState(awalRiwayat);
  const [teks, setTeks] = useState("");
  const [tempel, setTempel] = useState(false);
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  /** Pemeriksaan gagal yang biayanya bisa dicairkan ke rekening. */
  const [refund, setRefund] = useState<{ id: string; biaya: number } | null>(null);
  const [aksi, setAksi] = useState<string | null>(null);
  const [kurang, setKurang] = useState<number>(0);
  const [hasil, setHasil] = useState<HasilPeriksa | null>(null);
  const [berkas, setBerkas] = useState<File | null>(null);
  const [membaca, setMembaca] = useState(false);
  const [seret, setSeret] = useState(false);
  const [formatLaporan, setFormatLaporan] = useState<"baru" | "lama">("baru");
  // Jasa Parafrase: paket waktu (mempengaruhi tarif) + detail permintaan untuk tim.
  const [paketParafrase, setPaketParafrase] = useState<PaketParafrase>("nyantai");
  const [jenisParafrase, setJenisParafrase] = useState<JenisParafrase>("turnitin");
  const [skorAwal, setSkorAwal] = useState("");
  const [targetSkor, setTargetSkor] = useState("");
  const [catatanParafrase, setCatatanParafrase] = useState("");
  const [bidang, setBidang] = useState("");
  const [laporanAwal, setLaporanAwal] = useState<File | null>(null);
  const [galatLaporan, setGalatLaporan] = useState<string | null>(null);
  const [wa, setWa] = useState("");
  // Halaman bayar iPaymu yang belum terbuka (tab baru diblokir browser).
  const [urlBayar, setUrlBayar] = useState<string | null>(null);
  const [pesananManual, setPesananManual] = useState<{ id: string; nomor: string; lunas: boolean; waktu: string; jumlah: number; namaPertama: string; paymentId?: string } | null>(null);
  // Pembayaran QRIS yang sedang ditunggu (Cek AI / Parafrase). Disimpan juga di
  // localStorage supaya pindah tab / muat ulang halaman tidak menghilangkannya.
  const [tunggu, setTunggu] = useState<Tertunda | null>(null);
  const [pemicu, setPemicu] = useState(0);
  const [pesanProses, setPesanProses] = useState(PESAN_PERIKSA);
  const [daftar, setDaftar] = useState<ItemBerkas[]>([]);
  const inputBerkas = useRef<HTMLInputElement>(null);
  const panelHasil = useRef<HTMLDivElement>(null);
  const akar = useRef<HTMLDivElement>(null);
  const [namaHasil, setNamaHasil] = useState("Teks ditempel");

  // Parafrase dikerjakan manual oleh tim (1×24 jam), bukan instan lagi.
  const instan = tab === "ai";
  const jenis: JenisPeriksa = "ai";
  const jenisManual = tab === "drillbit" ? "drillbit" : tab === "parafrase" ? "parafrase" : "turnitin";
  const ekstensiManual = jenisManual === "parafrase" ? [".docx"] : EKSTENSI_MANUAL;
  const paketAktif = manual.parafrasePaket[paketParafrase];
  const tarifParafrase = { ...tarif, parafrase: paketAktif.harga };
  const estimasiJam = (jam: number) => (jam > 24 ? `Maks. ${Math.round(jam / 24)} hari` : jam === 24 ? "Maks. 1×24 jam" : `Maks. ${jam} jam`);
  const nSkorAwal = skorAwal.trim() === "" ? null : Number(skorAwal.replace(",", "."));
  const nTarget = targetSkor.trim() === "" ? null : Number(targetSkor.replace(",", "."));
  const pesanTarget =
    jenisManual !== "parafrase" || jenisParafrase === "umum"
      ? null
      : nSkorAwal == null || nTarget == null
        ? "Isi skor awal dan target penurunan."
        : Number.isNaN(nSkorAwal) || nSkorAwal < 0 || nSkorAwal > 100
          ? "Skor awal 0–100%."
          : Number.isNaN(nTarget) || nTarget < 5
            ? "Target minimal 5%."
            : nTarget >= nSkorAwal
              ? "Target harus lebih rendah dari skor awal."
              : null;
  // Biaya tambahan kedalaman penurunan (sama dengan server).
  const persenTambahan =
    jenisManual === "parafrase" && jenisParafrase !== "umum" && !pesanTarget ? persenTambahanPenurunan(nSkorAwal, nTarget) : 0;

  // Sama dengan server: kode sitasi Mendeley/Zotero tidak dihitung & tidak ditagih.
  const jumlahKata = useMemo(() => hitungKata(bersihkanKodeSitasi(teks)), [teks]);
  // Kata tidak bisa dihitung dari PDF/DOC lama; customer memilih sendiri ukurannya.
  const kataDiketahui = jumlahKata > 0;

  const biayaInstan = jumlahKata > 0 ? hitungBiaya(jumlahKata, jenis, tarif, minimum) : 0;
  const hargaItem = (it: ItemBerkas) =>
    jenisManual === "parafrase"
      ? it.kata ? hargaDenganTambahan(hitungBiaya(it.kata, "parafrase", tarifParafrase, { parafrase: manual.parafraseMin }), persenTambahan) : 0
      : jenisManual === "drillbit"
      ? manual.drillbit
      : formatLaporan === "lama" ? manual.lama : manual.kecil;
  const totalManual = daftar.reduce((s, it) => s + hargaItem(it), 0);
  const kataManual = daftar.reduce((s, it) => s + (it.kata ?? 0), 0);
  const adaMembaca = daftar.some((it) => it.membaca);
  const total = instan ? biayaInstan : totalManual;

  const terlaluPendek = jumlahKata > 0 && jumlahKata < MIN_KATA;
  const terlaluPanjang = instan && jumlahKata > maksKata(jenis);
  const waValid = wa.replace(/\D/g, "").length >= 9;
  const parafraseMati = tab === "parafrase" && !manual.parafraseAktif;
  // Parafrase: semua file harus terbaca & cukup panjang sebelum bisa dibayar.
  const parafraseKurang = jenisManual === "parafrase" && daftar.some((it) => !it.membaca && (it.kata ?? 0) < MIN_KATA);
  const siap = tabHabis
    ? false
    : instan
    ? !parafraseMati && jumlahKata >= MIN_KATA && !terlaluPanjang && !memproses && !membaca && !tunggu
    : daftar.length > 0 && waValid && !memproses && !adaMembaca && !parafraseMati && !parafraseKurang && !pesanTarget && paketAktif.aktif;

  const adaPanel = memproses || !!tunggu || !!galat || !!hasil || !!pesananManual;

  useEffect(() => {
    if (hasil || pesananManual || galat || tunggu) {
      panelHasil.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [hasil, pesananManual, galat, tunggu]);

  function gantiTab(t: Tab) {
    if (habis[t]) return;
    setAwalHabis(false);
    setRiwayat(false);
    setTab(t);
    setHasil(null);
    setGalat(null);
    setAksi(null);
    setPesananManual(null);
    // Parafrase hanya menerima .docx (kata dihitung untuk tagihan per 1.000 kata).
    if (t === "parafrase") setDaftar((d) => d.filter((x) => ekstensi(x.file.name) === ".docx"));
    // Berkas PDF/DOC tidak bisa dipakai di tab instan (teksnya tidak terbaca).
    if (t === "ai" && berkas && !EKSTENSI_DIDUKUNG.includes(ekstensi(berkas.name) as (typeof EKSTENSI_DIDUKUNG)[number])) {
      hapusBerkas();
    }
  }

  function orderBaru() {
    batalTunggu();
    setHasil(null);
    setGalat(null);
    setAksi(null);
    setPesananManual(null);
    setTempel(false);
    hapusBerkas();
    setDaftar([]);
    akar.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function hapusBerkas() {
    setBerkas(null);
    setTeks("");
  }

  async function pilihBerkas(f: File) {
    setGalat(null);
    setHasil(null);
    setPesananManual(null);
    const ext = ekstensi(f.name);
    const bisaDibaca = (EKSTENSI_DIDUKUNG as readonly string[]).includes(ext);

    if (!instan) {
      if (!EKSTENSI_MANUAL.includes(ext)) {
        setGalat(`Format berkas tidak didukung. Unggah ${EKSTENSI_MANUAL.join(", ").toUpperCase()}.`);
        return;
      }
      if (f.size > MAKS_UKURAN) {
        setGalat("Ukuran berkas maksimal 50 MB.");
        return;
      }
    } else if (!bisaDibaca) {
      setGalat(
        `Untuk ${tab === "ai" ? "Cek AI" : "parafrase"}, unggah ${EKSTENSI_DIDUKUNG.join(" / ").toUpperCase()} ` +
          `atau tempel teksnya langsung. PDF belum bisa dibaca otomatis.`
      );
      return;
    }

    setBerkas(f);
    setTeks("");
    if (!bisaDibaca) return; // PDF/DOC: cukup berkasnya, tanpa hitung kata.

    setMembaca(true);
    try {
      const isi = await ekstrakTeks(f.name, await f.arrayBuffer());
      if (!isi.trim()) {
        throw new BerkasTidakDidukung(
          "Berkasnya terbaca, tapi isinya kosong. Kalau naskahmu berupa hasil " +
            "pindaian, teksnya perlu diketik atau disalin dulu."
        );
      }
      setTeks(isi);
    } catch (e) {
      if (instan) setBerkas(null);
      setGalat(e instanceof Error ? e.message : "Berkas tidak bisa dibaca.");
    } finally {
      setMembaca(false);
    }
  }

  /** Tambah satu/lebih file ke antrean laporan manual (maks MAKS_FILE). */
  function tambahBerkasManual(files: File[]) {
    setGalat(null);
    setPesananManual(null);
    const sisa = MAKS_FILE - daftar.length;
    if (sisa <= 0) {
      setGalat(`Maksimal ${MAKS_FILE} file per pesanan.`);
      return;
    }
    const diterima: ItemBerkas[] = [];
    const ditolak: string[] = [];
    for (const f of files) {
      const ext = ekstensi(f.name);
      if (!ekstensiManual.includes(ext)) { ditolak.push(`${f.name} (format)`); continue; }
      if (f.size > MAKS_UKURAN) { ditolak.push(`${f.name} (>50 MB)`); continue; }
      if (daftar.some((d) => d.file.name === f.name && d.file.size === f.size)) continue;
      if (diterima.length >= sisa) { ditolak.push(`${f.name} (lebih dari ${MAKS_FILE} file)`); continue; }
      const bisaDibaca = (EKSTENSI_DIDUKUNG as readonly string[]).includes(ext);
      diterima.push({ kunci: `${Date.now()}-${Math.random()}`, file: f, kata: null, besar: false, membaca: bisaDibaca });
    }
    if (ditolak.length) setGalat(`Tidak ditambahkan: ${ditolak.join(", ")}. Format yang diterima ${jenisManual === "parafrase" ? "DOCX (Word)" : "PDF, DOCX, DOC"}, maks 50 MB per file.`);
    if (!diterima.length) return;
    setDaftar((d) => [...d, ...diterima]);
    // Hitung kata untuk DOCX/TXT di latar; PDF/DOC memakai pilihan ukuran.
    for (const it of diterima.filter((x) => x.membaca)) {
      void (async () => {
        let kata: number | null = null;
        try {
          kata = hitungKata(await ekstrakTeks(it.file.name, await it.file.arrayBuffer())) || null;
        } catch {
          kata = null;
        }
        setDaftar((d) => d.map((x) => (x.kunci === it.kunci ? { ...x, kata, membaca: false } : x)));
      })();
    }
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setSeret(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (!files.length) return;
    if (instan) void pilihBerkas(files[0]);
    else tambahBerkasManual(files);
  }

  /** Laporan manual: unggah semua berkas ke penyimpanan privat, buat pesanan, satu QRIS. */
  async function kirimManual() {
    if (!daftar.length) return;
    setMemproses(true);
    setPesanProses("Mengunggah berkas & membuat pesanan…");
    setGalat(null);
    setAksi(null);
    setHasil(null);
    setPesananManual(null);
    try {
      const { supabase, user } = await pastikanSesi();
      const unggahan = [];
      for (const [i, it] of daftar.entries()) {
        const ext = ekstensi(it.file.name);
        const mime = MIME_MANUAL[ext] ?? it.file.type;
        const aman = it.file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
        const path = `${user.id}/${Date.now()}_${i}_${aman}`;
        const { error: eUp } = await supabase.storage
          .from("documents")
          .upload(path, it.file, { contentType: mime, upsert: false });
        if (eUp) throw new Error(`Gagal mengunggah ${it.file.name}: ${eUp.message}`);
        unggahan.push({
          storage_path: path,
          nama_berkas: it.file.name,
          ukuran: it.file.size,
          mime,
          // PDF/DOC: kata tak terhitung — pakai pilihan ukuran dari customer.
          jumlah_kata: it.kata ?? (it.besar ? BATAS_KATA_BESAR + 1 : 0),
        });
      }

      let laporan_awal: { storage_path: string; nama_berkas: string } | undefined;
      if (jenisManual === "parafrase" && jenisParafrase !== "umum" && laporanAwal) {
        const path = `${user.id}/${Date.now()}_laporan-awal.pdf`;
        const { error: eLap } = await supabase.storage
          .from("documents")
          .upload(path, laporanAwal, { contentType: "application/pdf", upsert: false });
        if (eLap) throw new Error(`Gagal mengunggah laporan awal: ${eLap.message}`);
        laporan_awal = { storage_path: path, nama_berkas: laporanAwal.name };
      }

      const res = await fetch("/api/periksa/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          berkas: unggahan,
          jenis_manual: jenisManual,
          format_laporan: jenisManual === "turnitin" ? formatLaporan : undefined,
          whatsapp: wa,
          ...(jenisManual === "parafrase"
            ? {
                paket_parafrase: paketParafrase,
                jenis_parafrase: jenisParafrase,
                skor_awal: jenisParafrase === "umum" ? null : nSkorAwal,
                target_skor: jenisParafrase === "umum" ? null : nTarget,
                catatan: catatanParafrase.trim() || undefined,
                bidang: bidang.trim() || undefined,
                laporan_awal,
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal membuat pesanan.");
      // Pesanan sudah tersimpan (muncul di Riwayat). Tampilkan statusnya dulu,
      // lalu buka QR; status dipantau otomatis sampai lunas.
      setPesananManual({
        id: json.data.orderId,
        nomor: json.data.orderNumber,
        lunas: false,
        waktu: new Date().toISOString(),
        jumlah: daftar.length,
        namaPertama: daftar[0].file.name,
        paymentId: json.data.paymentId,
      });
      setMemproses(false);
      void bukaQr(json.data.snapToken);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal membuat pesanan.");
    } finally {
      setMemproses(false);
    }
  }

  /**
   * Layanan pemeriksa tidak wajib login: tanpa sesi, dibuat sesi tamu
   * (Supabase anonymous sign-in) yang tersimpan di browser ini. Riwayatnya
   * tampil di tab Riwayat Pesanan.
   */
  async function pastikanSesi() {
    const { createClient } = await import("@/lib/supabase/client");
    const { getUserTermasukTamu } = await import("@/lib/supabase/tamu");
    const supabase = createClient();
    const ada = await getUserTermasukTamu(supabase);
    if (ada) return { supabase, user: ada };
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user) {
      setAksi("login");
      throw new Error("Tidak bisa memulai sesi tamu. Silakan masuk atau daftar untuk melanjutkan.");
    }
    return { supabase, user: data.user };
  }

  /**
   * Pemeriksaan instan. Saldo dipakai lebih dulu; kalau kurang, QRIS untuk
   * kekurangannya langsung dibuka (satu klik), lalu pemeriksaan diulang.
   */
  async function kirim(bolehBayar = true, teksPakai = teks, jenisPakai: JenisPeriksa = jenis, namaPakai?: string) {
    setMemproses(true);
    setPesanProses(PESAN_PERIKSA);
    setGalat(null);
    setAksi(null);
    setHasil(null);
    let butuhBayar = 0;
    try {
      await pastikanSesi();
      const res = await fetch("/api/periksa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teks: teksPakai, jenis: jenisPakai }),
      });
      const json = await res.json();
      if (!res.ok) {
        const kr = Number(json.kurang ?? 0);
        if (json.action === "isi_saldo" && kr > 0 && bolehBayar) {
          butuhBayar = kr;
        } else {
          setAksi(json.action ?? null);
          setKurang(kr);
          setRefund(json.action === "refund" && json.pemeriksaan_id ? { id: json.pemeriksaan_id, biaya: Number(json.biaya ?? 0) } : null);
          throw new Error(json.error ?? "Pemeriksaan gagal.");
        }
      } else {
        hapusTertunda();
        setNamaHasil(namaPakai ?? berkas?.name ?? "Teks ditempel");
        setHasil(json.data);
      }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Pemeriksaan gagal.");
    } finally {
      setMemproses(false);
    }
    if (butuhBayar > 0) await bayarLaluPeriksa(butuhBayar);
  }

  /**
   * Bayar kekurangan saldo via QRIS. Popup Midtrans dibuka, lalu halaman
   * menunggu (panel "Menunggu pembayaran") dan mengecek status berulang —
   * juga saat pengguna kembali dari tab lain. Begitu lunas, pemeriksaan
   * berjalan otomatis dengan naskah yang sama.
   */
  async function bayarLaluPeriksa(nominal = kurang) {
    setMemproses(true);
    setPesanProses("Membuka pembayaran QRIS…");
    setGalat(null);
    setAksi(null);
    try {
      await pastikanSesi();
      const res = await fetch("/api/payment/saldo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nominal: Math.max(1000, nominal) }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAksi(json.action ?? null);
        throw new Error(json.error ?? "Gagal membuka pembayaran.");
      }
      if (json.data?.sudah_lunas) {
        // Pembayaran sebelumnya ternyata sudah lunas → saldo sudah ditambahkan.
        setMemproses(false);
        await kirim(false);
        return;
      }
      const job: Tertunda = {
        paymentId: json.data.payment_id,
        snapToken: json.data.snap_token,
        nominal: json.data.nominal ?? nominal,
        jenis,
        teks,
        nama: berkas?.name ?? "Teks ditempel",
        waktu: Date.now(),
      };
      simpanTertunda(job);
      setMemproses(false);
      setTunggu(job);
      void bukaQr(job.snapToken);
    } catch (e) {
      setKurang(nominal);
      setGalat(e instanceof Error ? e.message : "Gagal membuka pembayaran.");
      setMemproses(false);
    }
  }

  async function bukaQr(token: string) {
    // iPaymu: halaman bayar dibuka di TAB BARU supaya tab ini tetap memantau
    // status & melanjutkan otomatis (halaman sukses iPaymu tidak kembali sendiri).
    // Harus dipanggil sinkron agar tidak diblokir; bila diblokir, tampilkan tombol.
    if (/^https:\/\/([a-z0-9-]+\.)*ipaymu\.com\//.test(token)) {
      const w = window.open(token, "_blank");
      setUrlBayar(w ? null : token);
      setPemicu((n) => n + 1);
      return;
    }
    try {
      const { openSnap } = await import("@/lib/payment/use-snap");
      await openSnap(token);
    } catch {
      /* popup gagal dimuat: panel tunggu tetap menyediakan tombol buka lagi */
    }
    // Apa pun hasil popup (sukses, ditutup, pending), cek status sekarang.
    setPemicu((n) => n + 1);
  }

  function batalTunggu() {
    hapusTertunda();
    setTunggu(null);
    setUrlBayar(null);
    try { window.snap?.hide(); } catch { /* popup sudah tertutup */ }
  }

  // Lanjutkan pembayaran yang tertunda setelah pindah tab / muat ulang halaman.
  useEffect(() => {
    const job = bacaTertunda();
    if (!job) return;
    setTab(job.jenis === "parafrase" ? "parafrase" : "ai");
    setRiwayat(false);
    setBerkas(null);
    setTeks(job.teks);
    setTempel(true);
    setNamaHasil(job.nama);
    setTunggu(job);
  }, []);

  // Cek status pembayaran yang ditunggu: tiap 3 detik selama tab aktif,
  // langsung saat tab kembali aktif, dan saat popup Midtrans selesai.
  useEffect(() => {
    if (!tunggu) return;
    let selesai = false;
    let jalan = false;
    const job = tunggu;
    const cek = async () => {
      if (selesai || jalan) return;
      jalan = true;
      const { syncPaymentStatus } = await import("@/lib/payment/use-snap");
      const st = await syncPaymentStatus({ paymentId: job.paymentId });
      jalan = false;
      if (selesai) return;
      if (st === "paid") {
        selesai = true;
        hapusTertunda();
        setTunggu(null);
        setUrlBayar(null);
        try { window.snap?.hide(); } catch { /* sudah tertutup */ }
        await kirim(false, job.teks, job.jenis, job.nama);
      } else if (st && st !== "pending") {
        selesai = true;
        hapusTertunda();
        setTunggu(null);
        setKurang(job.nominal);
        setAksi("isi_saldo");
        setGalat("Pembayaran kedaluwarsa atau dibatalkan. Naskahmu belum diperiksa — klik bayar untuk mencoba lagi.");
      }
    };
    void cek();
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void cek(); }, 3000);
    const saatKembali = () => { if (document.visibilityState === "visible") void cek(); };
    document.addEventListener("visibilitychange", saatKembali);
    window.addEventListener("focus", saatKembali);
    return () => {
      selesai = true;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", saatKembali);
      window.removeEventListener("focus", saatKembali);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tunggu, pemicu]);

  // Laporan manual yang belum lunas: pantau sampai pembayaran terkonfirmasi.
  useEffect(() => {
    const p = pesananManual;
    if (!p || p.lunas || !p.paymentId) return;
    let selesai = false;
    const cek = async () => {
      if (selesai) return;
      const { syncPaymentStatus } = await import("@/lib/payment/use-snap");
      const st = await syncPaymentStatus({ paymentId: p.paymentId! });
      if (selesai) return;
      if (st === "paid") {
        selesai = true;
        setPesananManual((x) => (x && x.id === p.id ? { ...x, lunas: true } : x));
        setUrlBayar(null);
      } else if (st && st !== "pending") {
        selesai = true;
      }
    };
    void cek();
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void cek(); }, 4000);
    const saatKembali = () => { if (document.visibilityState === "visible") void cek(); };
    document.addEventListener("visibilitychange", saatKembali);
    window.addEventListener("focus", saatKembali);
    const henti = window.setTimeout(() => { selesai = true; }, 35 * 60 * 1000);
    return () => {
      selesai = true;
      window.clearInterval(t);
      window.clearTimeout(henti);
      document.removeEventListener("visibilitychange", saatKembali);
      window.removeEventListener("focus", saatKembali);
    };
  }, [pesananManual, pemicu]);

  // ── Isi tiap tab ──────────────────────────────────────────────────────────
  function rumusInstan(j: JenisPeriksa): string[] {
    const t = tarif[j];
    const m = minimum[j];
    const baris: string[] = [];
    if (m > t) {
      const batas = Math.floor(m / t) * 1000;
      baris.push(`Sampai ${angka(batas)} kata = ${rupiah(m)}.`);
      baris.push(`Di atas ${angka(batas)} kata, tiap 1.000 kata ${rupiah(t)}.`);
    } else {
      baris.push(`Tiap 1.000 kata ${rupiah(t)} (dibulatkan ke atas).`);
    }
    baris.push(`Minimal ${angka(MIN_KATA)} kata, maksimal ${angka(maksKata(j))} kata sekali cek.`);
    return baris;
  }

  const INFO: Record<Tab, {
    judul: [string, string, string];
    deskripsi: string;
    chips: string[];
    rumus: string[];
    badge: string;
    tombol: string;
    format: string;
  }> = {
    plagiasi: {
      judul: ["Cek ", "Plagiasi", " Turnitin"],
      deskripsi:
        "Unggah naskahmu, tim kami memeriksanya dan mengirim laporan similarity dalam bentuk PDF asli " +
        "beserta persentasenya. Bisa pilih laporan tampilan baru atau lama.",
      chips: [`Mulai ${rupiah(Math.min(manual.lama, manual.kecil))} / file`, "No Repository", "Laporan PDF asli", "Maks. 1×24 jam"],
      rumus: [
        `Tampilan Lama = ${rupiah(manual.lama)} / file.`,
        `Tampilan Baru = ${rupiah(manual.kecil)} / file.`,
        "Laporan dikirim ke Riwayat Pesanan dan dikabari lewat WhatsApp.",
      ],
      badge: "Maks. 1×24 jam",
      tombol: "Bayar Cek Plagiasi (QRIS)",
      format: "PDF, DOCX, DOC · Maks 50 MB",
    },
    ai: {
      judul: ["Cek ", "AI", pAI ? ` ${pAI.nama}` : ""],
      deskripsi:
        `Deteksi indikasi tulisan buatan AI pada skripsi, tugas, atau artikel${pAI ? ` memakai ${pAI.nama}` : ""}. ` +
        "Hasilnya berupa persentase, kalimat yang ditandai, dan laporan PDF yang bisa diunduh.",
      chips: [`${rupiah(tarif.ai)} / 1.000 kata`, `Maks. ${angka(maksKata("ai"))} kata`, "Hasil instan", "Laporan PDF"],
      rumus: rumusInstan("ai"),
      badge: "Hasil instan",
      tombol: "Bayar Cek AI (QRIS)",
      format: `${EKSTENSI_DIDUKUNG.join(", ").toUpperCase().replace(/\./g, "")} atau tempel teks`,
    },
    drillbit: {
      judul: ["Cek ", "DrillBit", ""],
      deskripsi:
        "Laporan DrillBit untuk cek plagiasi sekaligus indikasi AI. Diperiksa tim kami dan dikirim " +
        "sebagai PDF asli beserta persentasenya.",
      chips: [`${rupiah(manual.drillbit)} / file`, "Plagiasi + AI", "Maks. 1×24 jam"],
      rumus: [
        `${rupiah(manual.drillbit)} per file, berapa pun jumlah katanya.`,
        "Laporan dikirim ke Riwayat Pesanan dan dikabari lewat WhatsApp.",
      ],
      badge: "Maks. 1×24 jam",
      tombol: "Bayar Cek DrillBit (QRIS)",
      format: "PDF, DOCX, DOC · Maks 50 MB",
    },
    parafrase: {
      judul: ["Jasa ", "Parafrase", " File Proposal 100% Garansi Manual, Akurat & No AI"],
      deskripsi:
        "Naskahmu diparafrase manual oleh tim kami, bukan mesin otomatis: kalimat disusun ulang tanpa mengubah makna " +
        "dan tanpa menghapus sitasi. Pilih paket waktu sesuai deadline-mu; hasil berupa file Word dikirim lewat WhatsApp.",
      chips: [`Mulai ${rupiah(manual.parafrasePaket.nyantai.harga)} / 1.000 kata`, "Dikerjakan manual", `Paket kilat ${estimasiJam(manual.parafrasePaket.mepet.jam).toLowerCase()}`, "Hasil via WhatsApp"],
      rumus: [
        ...(manual.parafraseMin > manual.parafrase
          ? [`Sampai ${angka(Math.floor(manual.parafraseMin / manual.parafrase) * 1000)} kata = ${rupiah(manual.parafraseMin)} / file.`]
          : []),
        `Tiap 1.000 kata ${rupiah(paketAktif.harga)} untuk paket ${LABEL_PAKET_PARAFRASE[paketParafrase]} (dibulatkan ke atas), dihitung per file.`,
        `Hingga ${MAKS_FILE} file sekaligus, tanpa batas jumlah kata.`,
        "Hasil (Word) dikirim ke WhatsApp-mu & tersimpan di Riwayat Pesanan.",
      ],
      badge: estimasiJam(paketAktif.jam),
      tombol: "Bayar Parafrase (QRIS)",
      format: `DOCX (Word) · Maks 50 MB per file · hingga ${MAKS_FILE} file`,
    },
  };

  if (TABS.length === 0) {
    return (
      <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm font-medium text-slate-600">
        Layanan cek naskah sedang tidak tersedia. Hubungi admin lewat WhatsApp.
      </p>
    );
  }

  const info = INFO[tab];
  const nomorKontak = !instan && (tab === "plagiasi" || tab === "parafrase") ? 3 : 2;

  return (
    <div ref={akar} className="scroll-mt-24">
      {/* ── Tab layanan ── */}
      <div className="pb-1">
        <div role="tablist" aria-label="Layanan cek naskah" className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:inline-flex">
          {TABS.map((t) =>
            habis[t.id] ? (
              <button
                key={t.id}
                type="button"
                role="tab"
                disabled
                aria-disabled="true"
                aria-selected={false}
                title={`${t.label} sedang habis`}
                className="inline-flex cursor-not-allowed items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-100 px-3 py-2.5 text-sm font-bold text-slate-400 sm:px-5"
              >
                <span className="line-through decoration-slate-300">{t.label}</span>
                <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-red-600 no-underline">
                  Habis
                </span>
              </button>
            ) : (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={!riwayat && tab === t.id}
                onClick={() => gantiTab(t.id)}
                className={`whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold transition-colors sm:px-5 ${
                  !riwayat && tab === t.id ? "bg-brand text-white shadow-brand-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            )
          )}
          <button
            type="button"
            role="tab"
            aria-selected={riwayat}
            onClick={() => setRiwayat(true)}
            className={`col-span-2 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold transition-colors sm:col-span-1 sm:ml-1 sm:border-l sm:border-slate-200 sm:px-5 ${
              riwayat ? "bg-brand text-white shadow-brand-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <History className="h-4 w-4" aria-hidden="true" /> Riwayat Pesanan
          </button>
        </div>
      </div>

      {riwayat ? (
        <RiwayatPeriksa
          tertunda={tunggu ? { layanan: tunggu.jenis === "parafrase" ? "Jasa Parafrase" : "Cek AI", nominal: tunggu.nominal, nama: tunggu.nama, waktu: tunggu.waktu } : null}
          onLanjut={() => setRiwayat(false)}
        />
      ) : (
      <>

      {/* ── Judul layanan ── */}
      <div className="mt-6">
        {!tanpaJudul && (
          <>
            <h3 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {info.judul[0]}
              <span className="text-brand">{info.judul[1]}</span>
              {info.judul[2]}
            </h3>
            <p className="mt-3 max-w-3xl font-medium leading-relaxed text-slate-600">{info.deskripsi}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {info.chips.map((c) => (
                <span key={c} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
                  {c}
                </span>
              ))}
            </div>
          </>
        )}
        {(tabHabis || awalHabis) && (
          <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {semuaHabis
              ? "Semua layanan cek naskah sedang habis/ditutup sementara. Silakan cek lagi nanti atau hubungi admin lewat WhatsApp."
              : `${TABS.find((t) => t.id === awalTab)?.label ?? "Layanan tersebut"} sedang habis/ditutup sementara. Kamu tetap bisa memakai layanan lain di bawah ini.`}
          </p>
        )}
        {parafraseMati && (
          <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            Jasa Parafrase sedang ditutup sementara dan belum bisa dipesan. Coba lagi nanti atau hubungi admin lewat WhatsApp.
          </p>
        )}
      </div>

      {/* ── Dua kolom ── */}
      <div className="mt-8 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Kiri */}
        <div className="space-y-5">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
            <h4 className="text-lg font-extrabold text-slate-900">
              <span className="text-brand">1.</span> Upload Dokumen
            </h4>
            <p className="mt-1 text-sm text-slate-500">{info.format}</p>

            <div className="mt-4 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3.5">
              <p className="text-sm font-bold text-slate-900">Rumus harga / file:</p>
              <ul className="mt-1 space-y-0.5 text-sm text-brand-dark">
                {info.rumus.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>

            <input
              ref={inputBerkas}
              id="berkas-periksa"
              type="file"
              multiple={!instan}
              accept={(instan ? [...EKSTENSI_DIDUKUNG] : ekstensiManual).join(",")}
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length) {
                  if (instan) void pilihBerkas(files[0]);
                  else tambahBerkasManual(files);
                }
                e.target.value = "";
              }}
            />

            {!instan && daftar.length > 0 && (
              <ul className="mt-4 space-y-2" aria-label="File yang akan diperiksa">
                {daftar.map((it) => (
                  <li key={it.kunci} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-brand">
                        {it.membaca ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <FileText className="h-5 w-5" aria-hidden="true" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-900">{it.file.name}</span>
                        <span className="block text-xs text-slate-500">
                          {(it.file.size / 1024 / 1024).toFixed(2)} MB
                          {it.membaca ? " · menghitung kata…" : it.kata != null ? ` · ${angka(it.kata)} kata` : ""}
                          {jenisManual === "parafrase" && !it.membaca && (it.kata ?? 0) < MIN_KATA && (
                            <span className="font-semibold text-amber-700"> · {it.kata == null ? "isi file tidak terbaca, simpan ulang dari Word" : `terlalu pendek (min. ${angka(MIN_KATA)} kata)`}</span>
                          )}
                        </span>
                      </span>
                      <span className="text-sm font-bold text-slate-900">{rupiah(hargaItem(it))}</span>
                      <button type="button" onClick={() => setDaftar((d) => d.filter((x) => x.kunci !== it.kunci))} aria-label={`Hapus ${it.file.name}`}
                        className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-brand">
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {!instan && daftar.length > 0 && daftar.length < MAKS_FILE ? (
              <label htmlFor="berkas-periksa"
                onDragOver={(e) => { e.preventDefault(); setSeret(true); }}
                onDragLeave={() => setSeret(false)}
                onDrop={onDrop}
                className={`mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-3 text-sm font-bold text-brand transition-colors ${
                  seret ? "border-brand bg-brand-50" : "border-brand-200 hover:border-brand hover:bg-brand-50/40"
                }`}>
                <Upload className="h-4 w-4" aria-hidden="true" /> Tambah file ({daftar.length}/{MAKS_FILE})
              </label>
            ) : !instan && daftar.length >= MAKS_FILE ? (
              <p className="mt-3 text-center text-xs font-semibold text-slate-500">Maksimal {MAKS_FILE} file per pesanan.</p>
            ) : instan && berkas ? (
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-brand">
                  {membaca ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <FileText className="h-5 w-5" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">{berkas.name}</span>
                  <span className="block text-xs text-slate-500">
                    {(berkas.size / 1024 / 1024).toFixed(2)} MB
                    {membaca ? " · menghitung kata…" : kataDiketahui ? ` · ${angka(jumlahKata)} kata` : ""}
                  </span>
                </span>
                <button type="button" onClick={hapusBerkas} aria-label="Hapus berkas"
                  className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-brand">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : !(instan && tempel) && !(!instan && daftar.length > 0) ? (
              <label
                htmlFor="berkas-periksa"
                onDragOver={(e) => { e.preventDefault(); setSeret(true); }}
                onDragLeave={() => setSeret(false)}
                onDrop={onDrop}
                className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors ${
                  seret ? "border-brand bg-brand-50" : "border-brand-200 hover:border-brand hover:bg-brand-50/40"
                }`}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-white text-brand shadow-sm">
                  <Upload className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="mt-4 font-bold text-slate-900">Pilih atau seret file ke sini</span>
                <span className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {(instan ? [...EKSTENSI_DIDUKUNG] : ekstensiManual).map((x) => (
                    <span key={x} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-600">
                      {x.slice(1).toUpperCase()}
                    </span>
                  ))}
                </span>
                <span className="mt-3 text-xs text-slate-500">{instan ? "Satu file per pemeriksaan" : `Maksimal 50 MB per file · hingga ${MAKS_FILE} file sekaligus`}</span>
              </label>
            ) : null}

            {instan && !berkas && (
              <div className="mt-3">
                <button type="button" onClick={() => setTempel((v) => !v)} className="text-sm font-bold text-brand hover:underline">
                  {tempel ? "← Unggah file saja" : "+ Atau tempel teks langsung"}
                </button>
                {tempel && (
                  <>
                    <label htmlFor="naskah" className="sr-only">Tempel naskahmu</label>
                    <textarea
                      id="naskah"
                      value={teks}
                      onChange={(e) => { setTeks(e.target.value); setHasil(null); }}
                      placeholder="Tempel naskahmu di sini. Satu bab sekaligus lebih mudah ditindaklanjuti daripada seluruh skripsi."
                      className="mt-2 min-h-[220px] w-full resize-y rounded-2xl border border-slate-200 px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none"
                    />
                  </>
                )}
              </div>
            )}

            {(terlaluPendek || terlaluPanjang) && (
              <p className="mt-3 text-sm font-semibold text-amber-700">
                {terlaluPendek
                  ? `Naskah terlalu pendek: minimal ${angka(MIN_KATA)} kata (sekarang ${angka(jumlahKata)}).`
                  : `Naskah terlalu panjang: maksimal ${angka(maksKata(jenis))} kata sekali cek (sekarang ${angka(jumlahKata)}). Pecah per bab.`}
              </p>
            )}

          </section>

          {tab === "plagiasi" && (
            <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
              <h4 className="text-lg font-extrabold text-slate-900">
                <span className="text-brand">2.</span> Tampilan Laporan
              </h4>
              <div role="radiogroup" aria-label="Tampilan laporan" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(["baru", "lama"] as const).map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={formatLaporan === f} onClick={() => setFormatLaporan(f)}
                    className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition-colors ${
                      formatLaporan === f ? "border-brand bg-brand-50" : "border-slate-200 hover:border-slate-300"
                    }`}>
                    <span className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 ${formatLaporan === f ? "border-brand" : "border-slate-300"}`}>
                      {formatLaporan === f && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-slate-900">
                        {FORMAT_LAPORAN[f]} · <span className="text-brand">{rupiah(f === "lama" ? manual.lama : manual.kecil)}</span>
                      </span>
                      <span className="block text-xs text-slate-500">
                        {f === "baru" ? "Sesuai tampilan laporan terkini" : "Untuk kampus yang masih memakai format lama"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {tab === "parafrase" && (
            <section className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
              <div>
                <h4 className="text-lg font-extrabold text-slate-900">
                  <span className="text-brand">2.</span> Detail permintaan
                </h4>
                <p className="mt-1 text-sm text-slate-500">Pilih tujuan parafrase dan paket waktunya. Paket menentukan tarif.</p>
              </div>

              <div>
                <p className="text-sm font-bold text-slate-800">Tujuan parafrase</p>
                <div role="radiogroup" aria-label="Tujuan parafrase" className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {JENIS_PARAFRASE.map((j) => (
                    <button key={j} type="button" role="radio" aria-checked={jenisParafrase === j} onClick={() => setJenisParafrase(j)}
                      className={`rounded-2xl border-2 px-4 py-3 text-left transition-colors ${jenisParafrase === j ? "border-brand bg-brand-50" : "border-slate-200 hover:border-slate-300"}`}>
                      <span className="block text-sm font-bold text-slate-900">{LABEL_JENIS_PARAFRASE[j]}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {j === "umum" ? "Tanpa target skor, cukup kalimat baru" : "Isi skor awal & target dari laporanmu"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {jenisParafrase !== "umum" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-sm font-bold text-slate-800">Skor similarity awal (%)<span className="text-red-600">*</span></span>
                    <input type="number" inputMode="decimal" min={0} max={100} step="0.1" value={skorAwal} onChange={(e) => setSkorAwal(e.target.value)}
                      placeholder="contoh: 45" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base focus:border-brand focus:outline-none" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-bold text-slate-800">Target turun ke (%)<span className="text-red-600">*</span></span>
                    <input type="number" inputMode="decimal" min={5} max={100} step="0.1" value={targetSkor} onChange={(e) => setTargetSkor(e.target.value)}
                      placeholder="min. 5 (contoh: 15)" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base focus:border-brand focus:outline-none" />
                  </label>
                  <p className={`text-sm sm:col-span-2 ${pesanTarget ? "font-semibold text-red-600" : "text-slate-500"}`}>
                    {pesanTarget ??
                      `Turun ${angka((nSkorAwal ?? 0) - (nTarget ?? 0))} poin (${angka(nSkorAwal ?? 0)}% → ${angka(nTarget ?? 0)}%) · biaya tambahan +${persenTambahan}%.`}
                  </p>
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:col-span-2">
                    Biaya tambahan sesuai kedalaman penurunan: turun s.d. 20 poin <b>+15%</b> · 21–50 poin <b>+25%</b> · di atas 50 poin <b>+30%</b>. Target minimal 5%.
                  </p>
                  <div className="sm:col-span-2">
                    <span className="text-sm font-bold text-slate-800">Laporan similarity awal (PDF) <span className="font-normal text-slate-500">· opsional, sangat disarankan</span></span>
                    <p className="text-xs text-slate-500">Supaya tim tahu persis bagian mana yang terdeteksi mirip.</p>
                    <label className="mt-1.5 flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-dashed border-slate-200 px-3 py-2.5 text-sm hover:border-brand">
                      <span className={`min-w-0 truncate ${laporanAwal ? "font-semibold text-slate-900" : "text-slate-500"}`}>
                        {laporanAwal ? laporanAwal.name : "Pilih file PDF laporan Turnitin/DrillBit (maks. 20 MB)"}
                      </span>
                      <span className="shrink-0 font-bold text-brand">{laporanAwal ? "Ganti" : "Unggah"}</span>
                      <input type="file" accept=".pdf,application/pdf" className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = "";
                          if (!f) return;
                          if (!f.name.toLowerCase().endsWith(".pdf")) { setGalatLaporan("Laporan harus file PDF."); return; }
                          if (f.size > 20 * 1024 * 1024) { setGalatLaporan("Ukuran laporan maksimal 20 MB."); return; }
                          setGalatLaporan(null);
                          setLaporanAwal(f);
                        }} />
                    </label>
                    {laporanAwal && (
                      <button type="button" onClick={() => setLaporanAwal(null)} className="mt-1 text-xs font-semibold text-slate-500 underline">Hapus laporan</button>
                    )}
                    {galatLaporan && <p className="mt-1 text-xs font-semibold text-red-600">{galatLaporan}</p>}
                  </div>
                </div>
              )}

              <div>
                <p className="text-sm font-bold text-slate-800">Paket waktu</p>
                <div role="radiogroup" aria-label="Paket waktu" className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {PAKET_PARAFRASE.map((pk) => {
                    const info = manual.parafrasePaket[pk];
                    return (
                      <button key={pk} type="button" role="radio" aria-checked={paketParafrase === pk} disabled={!info.aktif}
                        onClick={() => setPaketParafrase(pk)}
                        className={`rounded-2xl border-2 px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${paketParafrase === pk ? "border-brand bg-brand-50" : "border-slate-200 hover:border-slate-300"}`}>
                        <span className="block text-sm font-bold text-slate-900">{LABEL_PAKET_PARAFRASE[pk]}</span>
                        <span className="block text-lg font-extrabold text-brand">{rupiah(info.harga)}</span>
                        <span className="block text-xs text-slate-500">per 1.000 kata · {info.aktif ? estimasiJam(info.jam) : "sedang ditutup"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <label className="block">
                  <span className="text-sm font-bold text-slate-800">Catatan untuk tim <span className="font-medium text-slate-500">(opsional)</span></span>
                  <textarea value={catatanParafrase} onChange={(e) => setCatatanParafrase(e.target.value.slice(0, 500))} rows={3}
                    placeholder="Misalnya: fokus BAB 2, jangan ubah judul subbab"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base focus:border-brand focus:outline-none" />
                </label>
                <label className="block">
                  <span className="text-sm font-bold text-slate-800">Bidang <span className="font-medium text-slate-500">(opsional)</span></span>
                  <input value={bidang} onChange={(e) => setBidang(e.target.value.slice(0, 100))} placeholder="Contoh: Kedokteran, Manajemen, Hukum"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base focus:border-brand focus:outline-none" />
                </label>
              </div>
            </section>
          )}
        </div>

        {/* Kanan */}
        <div className="space-y-5 lg:sticky lg:top-24">
          {!instan && (
            <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
              <h4 className="text-lg font-extrabold text-slate-900">
                <span className="text-brand">{nomorKontak}.</span> Kontak
              </h4>
              <label htmlFor="wa-periksa" className="mt-4 block text-sm font-bold text-slate-800">
                Nomor WhatsApp{!waValid && <span className="ml-0.5 text-base font-extrabold text-red-600" aria-hidden="true">*</span>}{" "}
                <span className="font-medium text-slate-500">({jenisManual === "parafrase" ? "wajib, hasil dikirim ke sini" : "untuk kabar laporan"})</span>
              </label>
              <div className={`mt-2 flex overflow-hidden rounded-xl border focus-within:border-brand ${!waValid && daftar.length > 0 ? "border-red-400 ring-2 ring-red-100" : "border-slate-200"}`}>
                <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-bold text-green-600">WA</span>
                <input id="wa-periksa" type="tel" inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)}
                  aria-required="true" aria-invalid={!waValid && daftar.length > 0}
                  placeholder="0812xxxxxxxx" className="min-w-0 flex-1 px-3 py-2.5 text-base focus:outline-none" />
              </div>
              {wa && !waValid && <p className="mt-1.5 text-sm font-bold text-red-600">* Nomor WhatsApp belum lengkap.</p>}
              <AjakSimpanWa className="mt-4" />
            </section>
          )}

          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-lg font-extrabold text-slate-900">Ringkasan pesanan</h4>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand">
                <Clock className="h-3 w-3" aria-hidden="true" /> {info.badge}
              </span>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Tarif</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {instan
                    ? `${rupiah(tarif[jenis])} / 1.000 kata`
                    : jenisManual === "parafrase"
                      ? `${rupiah(paketAktif.harga)} / 1.000 kata (${LABEL_PAKET_PARAFRASE[paketParafrase]})`
                      : `${rupiah(jenisManual === "drillbit" ? manual.drillbit : formatLaporan === "lama" ? manual.lama : manual.kecil)} / file`}
                </dd>
              </div>
              {persenTambahan > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Tambahan penurunan</dt>
                  <dd className="font-semibold text-slate-900">+{persenTambahan}%</dd>
                </div>
              )}
              {instan && minimum[jenis] > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Biaya minimum</dt>
                  <dd className="font-semibold text-slate-900">{rupiah(minimum[jenis])}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Jumlah kata</dt>
                <dd className="font-semibold text-slate-900">{instan ? (kataDiketahui ? angka(jumlahKata) : "—") : kataManual > 0 ? angka(kataManual) : "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">File</dt>
                <dd className="min-w-0 truncate font-semibold text-slate-900">
                  {instan
                    ? berkas ? berkas.name : tempel && teks ? "Teks ditempel" : "Belum ada file"
                    : daftar.length === 0 ? "Belum ada file" : daftar.length === 1 ? daftar[0].file.name : `${daftar.length} file`}
                </dd>
              </div>
              {tab === "plagiasi" && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Tampilan</dt>
                  <dd className="font-semibold text-slate-900">{FORMAT_LAPORAN[formatLaporan]}</dd>
                </div>
              )}
            </dl>

            <div className="mt-4 flex items-end justify-between gap-3 border-t border-dashed border-slate-200 pt-4">
              <span className="font-bold text-slate-900">Total Bayar</span>
              <span className="text-3xl font-extrabold text-slate-900">{rupiah(total)}</span>
            </div>

            <button
              type="button"
              onClick={instan ? () => void kirim() : kirimManual}
              disabled={!siap}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3.5 text-base font-bold text-white transition-colors hover:bg-brand-light disabled:cursor-not-allowed disabled:opacity-40"
            >
              {memproses ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {instan ? "Memproses…" : "Membuat pesanan…"}
                </>
              ) : (
                info.tombol
              )}
            </button>
            <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
              {instan
                ? "Pembayaran QRIS dikonfirmasi otomatis. Kalau saldomu cukup, dipotong dari saldo tanpa QRIS."
                : "Pembayaran QRIS dikonfirmasi otomatis, lalu pesanan langsung masuk antrean tim."}
            </p>
            {!instan && !waValid && daftar.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("wa-periksa");
                  el?.scrollIntoView({ behavior: "smooth", block: "center" });
                  el?.focus({ preventScroll: true });
                }}
                className="mt-3 w-full rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-center text-sm font-bold text-red-700 transition-colors hover:bg-red-100"
              >
                <span className="text-base text-red-600">*</span> Isi nomor WhatsApp dulu agar bisa bayar <span className="underline">(klik di sini)</span>
              </button>
            )}
          </section>

          <p className="flex items-start gap-1.5 px-1 text-xs font-medium leading-relaxed text-slate-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
            {instan
              ? "Naskah aslimu tidak disimpan utuh — yang tersimpan hanya jumlah kata, 200 karakter pertama, dan hasil pemeriksaan."
              : "Berkasmu disimpan privat dan hanya bisa dibuka olehmu dan tim pemeriksa."}
          </p>
        </div>
      </div>

      {/* ── Hasil / status pesanan ── */}
      {adaPanel && (
        <div ref={panelHasil} className="mt-8 scroll-mt-24" aria-live="polite">
          {urlBayar && !memproses && (
            <div className="mb-4 rounded-3xl border-2 border-brand bg-brand-50 p-5 text-center">
              <p className="font-bold text-slate-900">Satu langkah lagi: buka halaman pembayaran</p>
              <p className="mt-1 text-sm text-slate-600">Browser menahan tab baru. Klik tombol ini, bayar di tab tersebut, lalu kembali ke sini.</p>
              <button type="button"
                onClick={() => { const w = window.open(urlBayar, "_blank"); if (w) setUrlBayar(null); else window.location.assign(urlBayar); }}
                className="mt-3 rounded-xl bg-brand px-5 py-3 text-sm font-extrabold text-white hover:bg-brand-light">
                Buka halaman pembayaran {NAMA_GATEWAY}
              </button>
            </div>
          )}
          {memproses ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6"><PanelMemproses pesan={pesanProses} /></div>
          ) : tunggu ? (
            <PanelTunggu
              nominal={tunggu.nominal}
              layanan={tunggu.jenis === "parafrase" ? "Jasa Parafrase" : "Cek AI"}
              onBukaQr={() => void bukaQr(tunggu.snapToken)}
              ipaymu={/^https:\/\/([a-z0-9-]+\.)*ipaymu\.com\//.test(tunggu.snapToken)}
              onCek={() => setPemicu((n) => n + 1)}
              onBatal={batalTunggu}
            />
          ) : galat ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6">
              <PanelGalat pesan={galat} aksi={aksi} kurang={kurang} onBayar={() => void kirim(true)} refund={refund} wa={wa} />
            </div>
          ) : pesananManual ? (
            <StatusPesanan
              layanan={tab === "drillbit" ? "Cek DrillBit" : "Cek Plagiasi"}
              waktu={pesananManual.waktu}
              tahap={pesananManual.lunas ? "dibayar" : "menunggu"}
              judul={pesananManual.lunas ? "Sedang diperiksa tim" : "Menunggu pembayaran"}
              namaBerkas={pesananManual.jumlah > 1 ? `${pesananManual.jumlah} file` : pesananManual.namaPertama}
              keterangan={
                pesananManual.jumlah > 1
                  ? "Tiap file diperiksa terpisah; laporan dikirim maks. 1×24 jam setelah dibayar."
                  : "Laporan dikirim maks. 1×24 jam setelah dibayar."
              }
              kode={pesananManual.nomor}
              skor={{ label: "Similarity Score", persen: null, vonis: "Skor muncul setelah laporan selesai", jenis: "kemiripan" }}
              info={
                pesananManual.lunas
                  ? { judul: "Pembayaran diterima", teks: "Naskahmu masuk antrean tim. Kami kabari lewat notifikasi & WhatsApp begitu laporan siap." }
                  : { judul: "Belum dibayar", teks: "Pesanan tersimpan. Selesaikan pembayaran QRIS agar naskahmu diproses." }
              }
              ajakSimpanWa
              lanjut={{
                href: pesananManual.jumlah > 1 ? "/cek-plagiarisme?tab=riwayat" : `/cek-plagiarisme/pesanan/${pesananManual.id}`,
                label: pesananManual.lunas ? "Pantau Status Pesanan" : "Bayar Sekarang",
              }}
              onOrderBaru={orderBaru}
            />
          ) : hasil ? (
            <HasilInstan hasil={hasil} nama={namaHasil} onOrderBaru={orderBaru} />
          ) : null}
        </div>
      )}
      </>
      )}
    </div>
  );
}

/**
 * Tampilan hasil Cek AI / Parafrase: kartu status (skor + unduh laporan asli
 * penyedia) dan detail. Dipakai langsung setelah bayar dan di halaman
 * /cek-plagiarisme/hasil/[id] (dari Riwayat Pesanan).
 */
export function HasilInstan({
  hasil, nama, onOrderBaru, orderBaru, kembali,
}: {
  hasil: HasilPeriksa;
  nama: string;
  onOrderBaru?: () => void;
  orderBaru?: string;
  kembali?: { href: string; label: string };
}) {
  const pAI = penyediaAktif("ai");
  return (
    <>
      <StatusPesanan
        layanan={hasil.jenis === "parafrase" ? "Jasa Parafrase" : "Cek AI"}
        waktu={hasil.diperiksaPada}
        tahap="selesai"
        judul={hasil.jenis === "parafrase" ? "Parafrase selesai" : "Hasil Cek AI siap"}
        namaBerkas={nama}
        keterangan={`${angka(hasil.jumlahKata)} kata diperiksa${hasil.jenis === "ai" && pAI ? ` · ${pAI.nama}` : ""}`}
        kode={`RK-${hasil.id.replace(/-/g, "").slice(0, 10).toUpperCase()}`}
        skor={
          hasil.jenis === "parafrase"
            ? { label: "Kalimat Berubah", persen: hasil.parafrase?.persenBerubah ?? null, vonis: "Makna & sitasi dipertahankan — baca ulang sebelum dipakai", jenis: "parafrase" }
            : { label: "AI Score", persen: hasil.ai?.skor ?? null, vonis: hasil.ai ? labelAi(hasil.ai.skor) : "", jenis: "ai" }
        }
        unduh={{ href: `/api/periksa/${hasil.id}/unduh`, label: labelUnduh(hasil) }}
        info={{ judul: "Tersimpan di Riwayat Pesanan", teks: "Hasil & laporan ini bisa dibuka dan diunduh lagi kapan saja dari tab Riwayat Pesanan." }}
        onOrderBaru={onOrderBaru}
        orderBaru={orderBaru}
        kembali={kembali}
      />
      <section className="mx-auto mt-6 max-w-3xl rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="mb-4 text-lg font-extrabold text-slate-900">Detail hasil</h3>
        <IsiHasil h={hasil} />
      </section>
    </>
  );
}

function labelUnduh(h: HasilPeriksa): string {
  if (h.jenis === "parafrase") return "Unduh Hasil Parafrase (Word)";
  return h.ai?.rujukan?.penyedia === "zerogpt" ? "Unduh Laporan ZeroGPT (PDF)" : "Unduh AI Report (PDF)";
}

function PanelMemproses({ pesan = PESAN_PERIKSA }: { pesan?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-brand" aria-hidden="true" />
      <p className="text-sm font-medium text-slate-600">{pesan}</p>
    </div>
  );
}

/** Menunggu pembayaran QRIS: status dicek otomatis; bisa buka QR lagi atau batal. */
function PanelTunggu({
  nominal, layanan, onBukaQr, onCek, onBatal, ipaymu = false,
}: { nominal: number; layanan: string; onBukaQr: () => void; onCek: () => void; onBatal: () => void; ipaymu?: boolean }) {
  return (
    <div className="rounded-3xl border border-amber-200 bg-white p-6 text-center sm:p-8">
      <Clock className="mx-auto h-10 w-10 text-amber-500" aria-hidden="true" />
      <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{layanan}</p>
      <h3 className="mt-1 text-2xl font-extrabold text-slate-900">Menunggu pembayaran {rupiah(nominal)}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
        {ipaymu
          ? <>Halaman pembayaran {NAMA_GATEWAY} terbuka di <b>tab baru</b>. Setelah bayar, tutup tab itu dan kembali ke sini — pemeriksaan berjalan otomatis.</>
          : <>Scan QR di jendela {NAMA_GATEWAY}. Setelah dibayar, pemeriksaan berjalan otomatis. Kamu boleh pindah tab; status dicek lagi begitu kamu kembali.</>}
      </p>
      <p className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Mengecek status pembayaran…
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onBukaQr}
          className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-light">
          {ipaymu ? "Buka halaman pembayaran" : "Buka QR lagi"}
        </button>
        <button type="button" onClick={onCek}
          className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">
          Sudah bayar? Cek sekarang
        </button>
        <button type="button" onClick={onBatal}
          className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:text-red-600">
          Batalkan
        </button>
      </div>
      <p className="mx-auto mt-4 max-w-md text-[11px] leading-relaxed text-slate-400">
        Kalau dibatalkan padahal sudah terlanjur membayar, saldonya tetap tersimpan dan otomatis dipakai saat kamu klik bayar lagi.
      </p>
    </div>
  );
}

const PESAN_PERIKSA = "Sedang diperiksa. Naskah panjang bisa sampai satu menit.";

/** Pembayaran Cek AI/Parafrase yang sedang ditunggu (disimpan di browser ini saja). */
type Tertunda = {
  paymentId: string;
  snapToken: string;
  nominal: number;
  jenis: JenisPeriksa;
  teks: string;
  nama: string;
  waktu: number;
};
const KUNCI_TERTUNDA = "rk_periksa_tertunda";
const UMUR_TERTUNDA = 60 * 60 * 1000;

function simpanTertunda(job: Tertunda) {
  try { localStorage.setItem(KUNCI_TERTUNDA, JSON.stringify(job)); } catch { /* storage diblokir */ }
}
function hapusTertunda() {
  try { localStorage.removeItem(KUNCI_TERTUNDA); } catch { /* storage diblokir */ }
}
function bacaTertunda(): Tertunda | null {
  try {
    const raw = localStorage.getItem(KUNCI_TERTUNDA);
    if (!raw) return null;
    const j = JSON.parse(raw) as Tertunda;
    if (!j.paymentId || !j.snapToken || !j.teks || Date.now() - j.waktu > UMUR_TERTUNDA) {
      localStorage.removeItem(KUNCI_TERTUNDA);
      return null;
    }
    return j;
  } catch {
    return null;
  }
}

function PanelGalat({
  pesan, aksi, kurang = 0, onBayar, refund = null, wa = "",
}: {
  pesan: string; aksi: string | null; kurang?: number; onBayar?: () => void;
  refund?: { id: string; biaya: number } | null; wa?: string;
}) {
  const [bukaRefund, setBukaRefund] = useState(false);
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
      <p className="text-sm font-medium text-red-800">{pesan}</p>
      {aksi === "refund" && refund && refund.biaya > 0 && (
        bukaRefund ? (
          <div className="mt-3">
            <FormRefund pemeriksaanId={refund.id} jumlah={refund.biaya} waAwal={wa} onTutup={() => setBukaRefund(false)} />
          </div>
        ) : (
          <button type="button" onClick={() => setBukaRefund(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-800 hover:bg-red-100">
            Refund {formatRupiah(refund.biaya)} ke rekening / e-wallet
          </button>
        )
      )}
      {aksi === "login" && (
        <Link href="/login" className="mt-1 inline-block text-sm font-bold text-red-900 underline">
          Masuk dulu
        </Link>
      )}
      {aksi === "isi_saldo" && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {onBayar && kurang > 0 && (
            <button type="button" onClick={onBayar}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-light">
              Bayar {formatRupiah(Math.max(1000, Math.ceil(kurang / 500) * 500))} via QRIS & periksa
            </button>
          )}
          <Link href="/isi-saldo" className="text-sm font-bold text-red-900 underline">
            atau isi saldo paket (ada bonus)
          </Link>
        </div>
      )}
      {aksi === "belum_aktif" && (
        <a
          href={`https://wa.me/${BRAND.whatsapp}`}
          className="mt-1 inline-block text-sm font-bold text-red-900 underline"
        >
          Hubungi admin
        </a>
      )}
    </div>
  );
}

function IsiHasil({ h }: { h: HasilPeriksa }) {
  return (
    <div className="space-y-5">
      {h.kemiripan && (
        <section>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-extrabold text-slate-900">Plagiarisme</h3>
            <span className="text-2xl font-extrabold text-brand">
              {h.kemiripan.persen}%
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-brand"
              style={{ width: `${Math.min(100, h.kemiripan.persen)}%` }}
            />
          </div>
          {h.kemiripan.persenBersitasi > 0 && (
            <p className="mt-2 text-xs font-medium text-slate-600">
              {h.kemiripan.persenBersitasi}% berasal dari kutipan bersitasi —
              itu wajar.
            </p>
          )}

          {h.kemiripan.sumber.length > 0 && (
            <ul className="mt-4 space-y-3">
              {h.kemiripan.sumber.slice(0, 5).map((s, i) => (
                <li key={i} className="text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate font-semibold text-slate-900">
                      {s.url ? (
                        <a
                          href={s.url}
                          className="hover:text-brand hover:underline"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {s.judul}
                        </a>
                      ) : (
                        s.judul
                      )}
                    </span>
                    <span className="flex-shrink-0 font-bold text-brand">
                      {s.persen}%
                    </span>
                  </div>
                  <p className="mt-1 border-l-2 border-slate-200 pl-3 text-xs text-slate-600">
                    {s.cuplikan}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {h.ai && (
        <section className={h.kemiripan ? "border-t border-slate-100 pt-5" : ""}>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-extrabold text-slate-900">Indikasi AI</h3>
            <span className="text-2xl font-extrabold text-slate-700">
              {h.ai.skor}%
            </span>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
            <AlertTriangle
              className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <p className="text-xs leading-relaxed text-amber-900">
              {h.ai.peringatan}
            </p>
          </div>

          {h.ai.bagianDitandai.length > 0 && (
            <ul className="mt-4 space-y-2">
              {h.ai.bagianDitandai.slice(0, 5).map((b, i) => (
                <li
                  key={i}
                  className="border-l-2 border-amber-300 pl-3 text-xs text-slate-600"
                >
                  {b.teks}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {h.parafrase && <PanelParafrase teks={h.parafrase.teks} />}

      <section className="rounded-xl border-2 border-brand-200 bg-brand-50 p-4">
        <h3 className="mb-3 font-extrabold text-slate-900">
          Yang bisa kamu kerjakan
        </h3>
        <ul className="space-y-2.5">
          {h.saran.map((s, i) => (
            <li
              key={i}
              className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
            >
              <CheckCircle2
                className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-brand"
                aria-hidden="true"
              />
              <span>{s}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/booking"
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-brand-light"
          >
            Bedah bersama mentor <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <div className="inline-block">
            <TombolUnduh
              href={`/api/periksa/${h.id}/unduh`}
              label={labelUnduh(h)}
              ikonKecil
              className="inline-flex items-center gap-2 rounded-xl border-2 border-brand px-4 py-2 text-xs font-bold text-brand transition-colors hover:bg-brand-50"
            />
          </div>
        </div>
      </section>
    </div>
  );
}

/**
 * Hasil parafrase.
 *
 * Teksnya ditaruh di kotak yang bisa digulir dan disalin, bukan langsung
 * menimpa naskah di kolom kiri: penulisnya perlu membandingkan dulu versi
 * lama dan baru sebelum memutuskan mana yang dipakai.
 */
function PanelParafrase({ teks }: { teks: string }) {
  const [tersalin, setTersalin] = useState(false);

  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      setTersalin(true);
      setTimeout(() => setTersalin(false), 2000);
    } catch {
      // Beberapa peramban menolak akses papan klip tanpa izin; biarkan
      // pengguna menyalin sendiri dari kotak di bawah.
    }
  }

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-extrabold text-slate-900">Hasil parafrase</h3>
        <button
          type="button"
          onClick={salin}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:border-brand hover:text-brand"
        >
          {tersalin ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Tersalin
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Salin
            </>
          )}
        </button>
      </div>

      <div className="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-800">
        {teks}
      </div>
    </section>
  );
}
