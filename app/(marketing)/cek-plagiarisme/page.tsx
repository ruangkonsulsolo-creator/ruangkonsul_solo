import type { Metadata } from "next";
import {
  ArrowDown, ArrowRight, BadgeCheck, Bot, CheckCircle2, Clock, Download, FileSearch, FileText, History, Lock,
  MessageCircle, PenLine, QrCode, ScanSearch, ShieldCheck, Sparkles, Upload, UserCheck,
} from "lucide-react";
import Link from "next/link";
import { HeroBackground } from "@/components/landing/HeroBackground";
import { NavbarUtama } from "@/components/ui/NavbarUtama";
import { KotakPeriksa, type Tab } from "@/components/periksa/KotakPeriksa";
import { TestimoniWhatsApp } from "@/components/landing/TestimoniWhatsApp";
import { KotakTestimoni } from "@/components/landing/KotakTestimoni";
import { TESTIMONI_TEKS } from "@/lib/landing/testimoni-teks";
import { ambilTarifPeriksa } from "@/lib/periksa/tarif";
import { formatRupiah } from "@/lib/utils/format-currency";
import { waLink } from "@/lib/brand";

const JUDUL = "Cek Plagiarisme, AI & DrillBit 24 Jam No Repository";
const DESKRIPSI =
  "Cek plagiasi Turnitin & DrillBit dan deteksi AI ZeroGPT untuk skripsi, tesis, dan jurnal mulai Rp5.000, No Repository (naskah tidak disimpan di database Turnitin). Bayar QRIS tanpa daftar akun, laporan PDF bisa diunduh lagi kapan saja.";

export const metadata: Metadata = {
  title: { absolute: JUDUL },
  description: DESKRIPSI,
  alternates: { canonical: "/cek-plagiarisme" },
  openGraph: { title: JUDUL, description: DESKRIPSI, url: "/cek-plagiarisme" },
};

// Dinamis: ?tab=riwayat membuka sub tab Riwayat Pesanan; ?tab=ai dst membuka tab layanan.
export const dynamic = "force-dynamic";

const TAB_SAH: Tab[] = ["plagiasi", "ai", "drillbit", "parafrase"];

const KEUNTUNGAN = [
  { Ikon: Lock, judul: "No Repository", teks: "Naskahmu tidak disimpan ke database Turnitin, jadi aman dicek berkali-kali sebelum submit resmi." },
  { Ikon: UserCheck, judul: "Tanpa daftar akun", teks: "Cukup upload, isi WhatsApp, lalu bayar. Tidak perlu bikin akun atau ingat password." },
  { Ikon: QrCode, judul: "Bayar QRIS", teks: "Pakai e-wallet atau m-banking apa pun. Pembayaran terkonfirmasi otomatis." },
  { Ikon: History, judul: "Laporan tersimpan", teks: "PDF laporan bisa diunduh ulang kapan saja dari Riwayat Pesanan di perangkatmu." },
];

const DAPAT = [
  { Ikon: FileSearch, judul: "Laporan PDF lengkap", teks: "Persentase similarity, daftar sumber yang terdeteksi, dan bagian teks yang ditandai." },
  { Ikon: ScanSearch, judul: "Tahu bagian yang harus diperbaiki", teks: "Kamu bisa langsung melihat kalimat mana yang perlu disitasi atau ditulis ulang." },
  { Ikon: MessageCircle, judul: "Notifikasi via WhatsApp", teks: "Begitu laporan siap, link unduhnya dikirim ke nomor WhatsApp-mu." },
];

const LANGKAH = [
  { Ikon: Upload, judul: "Pilih layanan & upload", teks: "Turnitin, DrillBit, atau Cek AI. Bisa sampai 5 file sekaligus." },
  { Ikon: QrCode, judul: "Bayar QRIS", teks: "Total langsung terlihat sebelum bayar, tanpa biaya tersembunyi." },
  { Ikon: Clock, judul: "Diproses tim", teks: "Cek AI keluar instan; Turnitin & DrillBit maks. 1×24 jam." },
  { Ikon: Download, judul: "Unduh laporan", teks: "Link dikirim via WhatsApp & tersimpan di Riwayat Pesanan." },
];

const FAQ = [
  { t: "Apa maksud No Repository?", j: "Naskahmu dicek tanpa disimpan ke database (repository) Turnitin. Jadi saat nanti kamu submit lewat akun kampus, naskahmu tidak terdeteksi mirip dengan dirinya sendiri." },
  { t: "Berapa lama laporannya keluar?", j: "Cek AI keluar instan setelah pembayaran. Cek Turnitin dan DrillBit dikerjakan tim, maksimal 1×24 jam, dan biasanya lebih cepat." },
  { t: "File apa saja yang bisa dicek?", j: "Turnitin dan DrillBit menerima PDF, DOC, dan DOCX. Cek AI bisa dari file atau teks yang ditempel langsung." },
  { t: "Perlu daftar akun?", j: "Tidak. Kamu cukup mengisi nomor WhatsApp untuk menerima notifikasi. Riwayat pesanan tersimpan otomatis di perangkat yang kamu pakai." },
  { t: "Bedanya Turnitin dan DrillBit apa?", j: "Keduanya pemeriksa similarity. Banyak kampus memakai Turnitin, sementara sebagian kampus lain memakai DrillBit. Pilih sesuai yang dipakai kampusmu." },
  { t: "Kalau skor similarity-ku tinggi?", j: "Perbaiki bagian yang ditandai dengan menambah sitasi atau menulis ulang dengan kalimatmu sendiri. Kalau butuh bantuan, ada Jasa Parafrase manual dan bimbingan dengan mentor." },
];

export default async function CekPlagiarismePage(props: { searchParams: Promise<{ tab?: string }> }) {
  const searchParams = await props.searchParams;
  const t = searchParams.tab as Tab | undefined;
  const awalTab = t && TAB_SAH.includes(t) ? t : undefined;
  const tarif = await ambilTarifPeriksa();
  const { manual, habis } = tarif;
  const wa = waLink("Halo Min! Saya mau tanya soal cek plagiarisme Turnitin/DrillBit.");

  const LAYANAN = [
    manual.aktif && {
      tab: "plagiasi" as Tab, Ikon: FileSearch, nama: "Cek Turnitin", harga: formatRupiah(Math.min(manual.kecil, manual.lama)), satuan: "/ file",
      info: "Laporan PDF · maks. 1×24 jam", sorot: true,
    },
    manual.drillbitAktif && {
      tab: "drillbit" as Tab, Ikon: ScanSearch, nama: "Cek DrillBit", harga: formatRupiah(manual.drillbit), satuan: "/ file",
      info: "Laporan PDF · maks. 1×24 jam", sorot: false,
    },
    tarif.aktif.ai && {
      tab: "ai" as Tab, Ikon: Bot, nama: "Cek AI", harga: formatRupiah(tarif.tarif.ai), satuan: "/ 1.000 kata",
      info: tarif.minimum.ai > 0 ? `Hasil instan · min. ${formatRupiah(tarif.minimum.ai)}` : "Hasil instan", sorot: false,
    },
    manual.parafraseAktif && {
      tab: "parafrase" as Tab, Ikon: PenLine, nama: "Jasa Parafrase", harga: formatRupiah(manual.parafrasePaket.nyantai.harga), satuan: "/ 1.000 kata",
      info: "Manual oleh tim · hasil Word", sorot: false, href: "/parafrase",
    },
  ].filter(Boolean) as { tab: Tab; Ikon: typeof FileSearch; nama: string; harga: string; satuan: string; info: string; sorot: boolean; href?: string }[];

  const kandidat = [
    manual.aktif ? Math.min(manual.kecil, manual.lama) : Infinity,
    manual.drillbitAktif ? manual.drillbit : Infinity,
    tarif.aktif.ai ? Math.max(tarif.tarif.ai, tarif.minimum.ai) : Infinity,
  ].filter(Number.isFinite);
  const hargaTermurah = formatRupiah(kandidat.length ? Math.min(...kandidat) : 5000);

  return (
    <div className="min-h-screen bg-white">
      <NavbarUtama />

      {/* ── Hero ── */}
      <section className="hero-gradient relative overflow-hidden px-4 pb-20 pt-12 lg:pb-28 lg:pt-20">
        <HeroBackground />
        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> 100% Original
            </span>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem]">
              Cek Turnitin, DrillBit, AI ZeroGPT &amp; Parafrase File Proposal{" "}
              <span className="text-brand">100% Original dan Berkualitas</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">
              Ketahui skor similarity dan bagian yang perlu diperbaiki di skripsi, tesis, atau jurnalmu. No Repository,
              tanpa daftar akun, bayar QRIS mulai <b className="text-slate-900">{hargaTermurah}</b>.
            </p>
            <ul className="mt-6 grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
              {["No Repository, aman dicek ulang", "Laporan PDF lengkap", "Turnitin & DrillBit maks. 1×24 jam", "Cek AI keluar instan"].map((x) => (
                <li key={x} className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-brand" aria-hidden="true" /> {x}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#periksa" className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3.5 text-sm font-extrabold text-white shadow-brand transition-transform hover:-translate-y-0.5">
                <Upload className="h-4 w-4" aria-hidden="true" /> Cek Naskah Sekarang
              </a>
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 transition-colors hover:border-brand hover:text-brand">
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> Tanya Admin
              </a>
            </div>
          </div>

          {/* Kartu layanan & harga */}
          <div className="rounded-3xl border border-slate-100 bg-white p-5 text-slate-900 shadow-xl sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Pilih layanan</p>
            <ul className="mt-3 space-y-2.5">
              {LAYANAN.map((l) => {
                const tutup = !!habis[l.tab];
                return (
                  <li key={l.tab}>
                    <a
                      href={l.href ?? `/cek-plagiarisme?tab=${l.tab}#periksa`}
                      className={`group flex items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors ${
                        tutup ? "border-slate-100 bg-slate-50 opacity-70" : l.sorot ? "border-brand bg-brand-50 hover:bg-brand-50/70" : "border-slate-100 hover:border-brand/40"
                      }`}
                    >
                      <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${l.sorot ? "bg-brand text-white" : "bg-brand-50 text-brand"}`}>
                        <l.Ikon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                          {l.nama}
                          {l.sorot && !tutup && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-900">Terlaris</span>}
                          {tutup && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">Sedang tutup</span>}
                        </span>
                        <span className="block text-xs text-slate-500">{l.info}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-base font-extrabold text-brand">{l.harga}</span>
                        <span className="block text-[11px] text-slate-400">{l.satuan}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 flex-shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden="true" />
                    </a>
                  </li>
                );
              })}
            </ul>
            <a href="#periksa" className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-sm font-extrabold text-white transition-colors hover:bg-brand-light">
              Mulai cek <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </a>
            <p className="mt-3 text-center text-xs text-slate-400">Total pasti muncul otomatis setelah file diunggah.</p>
          </div>
        </div>
      </section>

      {/* ── Keuntungan (menumpang di bawah hero) ── */}
      <section className="relative -mt-10 px-4 lg:-mt-14">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {KEUNTUNGAN.map(({ Ikon, judul, teks }) => (
            <div key={judul} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-lg sm:p-5">
              <Ikon className="h-6 w-6 text-brand" aria-hidden="true" />
              <p className="mt-2 font-extrabold text-slate-900">{judul}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">{teks}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Alat pemeriksa ── */}
      <section id="periksa" className="scroll-mt-20 px-4 pb-16 pt-14 lg:pt-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">Mulai di sini</p>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">Upload naskahmu, biaya langsung terhitung</h2>
          <p className="mx-auto mb-8 mt-3 max-w-2xl text-center text-sm text-slate-500">
            Pilih tab layanan, unggah file, isi nomor WhatsApp, lalu bayar QRIS. Tujuannya memperbaiki cara mengutip,
            bukan mengakali pemeriksaan kampus.
          </p>
          <KotakPeriksa
            tarif={tarif.tarif}
            aktif={tarif.aktif}
            manual={tarif.manual}
            minimum={tarif.minimum}
            parafraseSiap={tarif.parafraseSiap}
            habis={tarif.habis}
            awalRiwayat={searchParams.tab === "riwayat"}
            awalTab={awalTab}
          />
        </div>
      </section>

      {/* ── Yang kamu dapat ── */}
      <section className="bg-brand-50/60 px-4 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">Yang kamu dapat</p>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">Bukan cuma angka persen</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {DAPAT.map(({ Ikon, judul, teks }) => (
              <div key={judul} className="rounded-3xl bg-white p-6 shadow-sm">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-white">
                  <Ikon className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-4 text-lg font-extrabold text-slate-900">{judul}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{teks}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Cara kerja ── */}
      <section className="px-4 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">Cara kerja</p>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">4 langkah, tanpa ribet</h2>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {LANGKAH.map(({ Ikon, judul, teks }, i) => (
              <li key={judul} className="relative rounded-3xl border border-slate-200 bg-white p-6">
                <span className="absolute right-5 top-4 text-3xl font-extrabold text-slate-100">{i + 1}</span>
                <Ikon className="h-6 w-6 text-brand" aria-hidden="true" />
                <p className="mt-3 font-extrabold text-slate-900">{judul}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{teks}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Testimoni ── */}
      <section className="bg-slate-50 px-4 py-16 lg:py-20">
        <TestimoniWhatsApp />
        <KotakTestimoni daftar={TESTIMONI_TEKS} />
      </section>

      {/* ── FAQ ── */}
      <section className="px-4 py-16 lg:py-20">
        <div className="mx-auto max-w-3xl">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">FAQ</p>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">Pertanyaan yang sering ditanyakan</h2>
          <div className="mt-8 space-y-3">
            {FAQ.map((f) => (
              <details key={f.t} className="group rounded-2xl border border-slate-200 bg-white px-5 py-4 open:shadow-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold text-slate-900">
                  {f.t}
                  <span className="text-xl text-brand transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.j}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Lanjutan: parafrase & bimbingan ── */}
      <section className="px-4 pb-16">
        <div className="mx-auto grid max-w-6xl gap-4 md:grid-cols-2">
          <a href="/parafrase" className="group flex items-start gap-4 rounded-3xl border-2 border-slate-100 bg-white p-6 transition-colors hover:border-brand/40">
            <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand"><PenLine className="h-6 w-6" aria-hidden="true" /></span>
            <span>
              <span className="block text-lg font-extrabold text-slate-900">Similarity tinggi? Parafrase manual</span>
              <span className="mt-1 block text-sm text-slate-600">Dikerjakan tim kalimat demi kalimat, sitasi tetap utuh. Mulai {formatRupiah(manual.parafrasePaket.nyantai.harga)}/1.000 kata.</span>
              <span className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand">Lihat Jasa Parafrase <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
            </span>
          </a>
          <Link href="/bimbingan" className="group flex items-start gap-4 rounded-3xl border-2 border-slate-100 bg-white p-6 transition-colors hover:border-brand/40">
            <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand"><FileText className="h-6 w-6" aria-hidden="true" /></span>
            <span>
              <span className="block text-lg font-extrabold text-slate-900">Mau belajar menulis ulang sendiri?</span>
              <span className="mt-1 block text-sm text-slate-600">Bimbingan online dengan mentor untuk merapikan sitasi dan bab yang bermasalah.</span>
              <span className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand">Lihat Bimbingan <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
            </span>
          </Link>
        </div>
      </section>

      {/* ── Penutup ── */}
      <section className="px-4 pb-16">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 rounded-3xl bg-brand-gradient p-8 text-center shadow-brand sm:p-12">
          <BadgeCheck className="h-10 w-10 text-amber-300" aria-hidden="true" />
          <h2 className="text-2xl font-extrabold text-white lg:text-3xl">Submit dengan tenang</h2>
          <p className="max-w-lg text-white/80">Cek dulu skor similarity-mu, perbaiki bagian yang ditandai, baru serahkan ke dosen.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <a href="#periksa" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-extrabold text-brand shadow-md">
              <Upload className="h-4 w-4" aria-hidden="true" /> Cek Naskah
            </a>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/50 px-6 py-3.5 text-sm font-bold text-white hover:bg-white/10">
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> Chat WhatsApp
            </a>
          </div>
        </div>
        <p className="mx-auto mt-8 flex max-w-2xl items-start gap-2 text-xs leading-relaxed text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          Turnitin, DrillBit, ZeroGPT, dan GPTZero adalah merek milik pemiliknya masing-masing. Ruang Konsul Solo tidak
          berafiliasi dengan, dan tidak disponsori oleh, pemilik merek tersebut.
        </p>
      </section>

      {/* ── Tombol tetap di HP ── */}
      <style>{`@media (max-width: 639px) { :root { --cta-tetap: 4.5rem; } }`}</style>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:hidden">
        <a href="#periksa" className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-sm font-extrabold text-white">
          <Upload className="h-4 w-4" aria-hidden="true" /> Cek Naskah · mulai {hargaTermurah}
        </a>
      </div>
      <div className="h-16 sm:hidden" aria-hidden="true" />
    </div>
  );
}
