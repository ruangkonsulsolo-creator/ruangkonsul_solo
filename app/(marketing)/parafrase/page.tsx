import type { Metadata } from "next";
import {
  ArrowDown, BadgeCheck, BookOpenCheck, CheckCircle2, Clock, FileText, Lock, MessageCircle, PenLine, QrCode,
  Quote, ShieldCheck, Sparkles, Upload, UserCheck,
} from "lucide-react";
import { NavbarUtama } from "@/components/ui/NavbarUtama";
import { KotakPeriksa } from "@/components/periksa/KotakPeriksa";
import { TestimoniWhatsApp } from "@/components/landing/TestimoniWhatsApp";
import { ambilTarifPeriksa } from "@/lib/periksa/tarif";
import { hitungBiaya, TARIF } from "@/lib/periksa/types";
import { formatRupiah } from "@/lib/utils/format-currency";
import { waLink } from "@/lib/brand";

const JUDUL = "Jasa Parafrase File Proposal 100% Garansi Manual, Akurat & No AI";
const DESKRIPSI =
  "Parafrase skripsi, proposal, tesis, dan jurnal dikerjakan manual oleh tim, bukan AI. Makna, sitasi, dan istilah teknis tetap utuh. Mulai Rp5.000/1.000 kata, ada paket kilat maks. 12 jam. Hasil Word dikirim via WhatsApp.";

export const metadata: Metadata = {
  title: { absolute: JUDUL },
  description: DESKRIPSI,
  alternates: { canonical: "/parafrase" },
  openGraph: { title: JUDUL, description: DESKRIPSI, url: "/parafrase" },
};

export const dynamic = "force-dynamic";

const KEUNGGULAN = [
  { Ikon: UserCheck, judul: "100% manual, no AI", teks: "Setiap kalimat disusun ulang oleh tim kami, bukan diputar mesin parafrase atau chatbot." },
  { Ikon: BookOpenCheck, judul: "Makna tetap akurat", teks: "Isi, arah temuan, dan logika argumenmu dijaga, hanya susunan kalimatnya yang berubah." },
  { Ikon: Quote, judul: "Sitasi tidak dihapus", teks: "Kutipan, tahun, angka, rumus, dan istilah teknis dipertahankan seperti aslinya." },
  { Ikon: PenLine, judul: "Bahasa akademik natural", teks: "Hasilnya enak dibaca dosen: formal, runtut, dan tidak kaku seperti tulisan mesin." },
];

const LANGKAH = [
  { Ikon: Upload, judul: "Upload file Word", teks: "Hingga 5 file .docx sekaligus, tanpa batas jumlah kata." },
  { Ikon: FileText, judul: "Biaya langsung muncul", teks: "Dihitung otomatis per 1.000 kata, transparan sebelum bayar." },
  { Ikon: QrCode, judul: "Bayar QRIS", teks: "Pakai e-wallet atau m-banking apa pun, tanpa perlu daftar akun." },
  { Ikon: MessageCircle, judul: "Hasil via WhatsApp", teks: "File Word dikirim sesuai paket: Nyantai, Express (1×24 jam), atau Mepet (maks. 12 jam)." },
];

const FAQ = [
  { t: "Apakah parafrasenya pakai AI?", j: "Tidak. Naskahmu dikerjakan manual oleh tim Ruang Konsul, kalimat demi kalimat. Itulah kenapa prosesnya dalam hitungan jam, bukan menit. Pilih paket Nyantai, Express (1×24 jam), atau Mepet (maks. 12 jam) sesuai deadline-mu." },
  { t: "File apa yang bisa dikirim?", j: "File Word (.docx), maksimal 50 MB per file, hingga 5 file dalam satu pesanan. Kalau naskahmu PDF atau .doc, buka di Word lalu simpan sebagai .docx." },
  { t: "Bagaimana biayanya dihitung?", j: "Per file, tiap 1.000 kata dibulatkan ke atas, sesuai paket waktu. Kalau kamu minta target turun similarity, ada tambahan +15% (turun s.d. 20 poin), +25% (21–50 poin), atau +30% (di atas 50 poin). Jumlah kata dan totalnya muncul otomatis begitu file diunggah, sebelum kamu membayar." },
  { t: "Apakah sitasi dan daftar pustaka ikut diubah?", j: "Tidak. Kutipan, nama penulis, tahun, angka, dan istilah teknis dipertahankan. Parafrase menyusun ulang kalimatmu, bukan menghapus sumbernya." },
  { t: "Hasilnya dikirim ke mana?", j: "Ke nomor WhatsApp yang kamu isi saat memesan, berupa link unduh file Word. Hasilnya juga tersimpan di Riwayat Pesanan dan bisa diunduh lagi kapan saja." },
  { t: "Apakah naskahku aman?", j: "Ya. File disimpan di penyimpanan privat yang hanya bisa dibuka tim yang mengerjakan, dan tidak kami bagikan ke pihak lain." },
  { t: "Kalau ada bagian hasil yang kurang pas?", j: "Hubungi admin lewat WhatsApp dengan menyebut nomor pesananmu. Tim kami akan membantu mengecek bagian tersebut." },
];

export default async function HalamanParafrase(props: { searchParams: Promise<{ tab?: string }> }) {
  const searchParams = await props.searchParams;
  const tarif = await ambilTarifPeriksa();
  const paket = tarif.manual.parafrasePaket;
  const per1000 = paket.nyantai.harga;
  const biaya = (kata: number, harga: number) =>
    hitungBiaya(kata, "parafrase", { ...TARIF, parafrase: harga }, { parafrase: tarif.manual.parafraseMin });
  const estimasi = (jam: number) => (jam > 24 ? `maks. ${Math.round(jam / 24)} hari` : jam === 24 ? "maks. 1×24 jam" : `maks. ${jam} jam`);
  const PAKET = (["nyantai", "express", "mepet"] as const).map((k) => ({
    nama: { nyantai: "Nyantai", express: "Express", mepet: "Mepet" }[k],
    ...paket[k],
  }));
  const wa = waLink("Halo Min! Saya mau tanya soal jasa parafrase file proposal/skripsi saya.");

  return (
    <div className="min-h-screen bg-white">
      <NavbarUtama />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden bg-brand-gradient px-4 pb-16 pt-12 text-white lg:pb-24 lg:pt-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-black/10 blur-2xl" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-widest">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Jasa Parafrase · Ruang Konsul Solo
            </span>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              Jasa Parafrase File Proposal{" "}
              <span className="text-amber-300">100% Garansi Manual, Akurat &amp; No AI</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">
              Proposal, skripsi, tesis, atau jurnal diparafrase kalimat demi kalimat oleh tim kami. Maknanya tetap,
              sitasinya utuh, bahasanya rapi khas tulisan akademik.
            </p>
            <ul className="mt-6 grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
              {["Dikerjakan manual, bukan AI", "Sitasi & istilah teknis aman", "Paket kilat maks. 12 jam", "Hasil Word via WhatsApp"].map((x) => (
                <li key={x} className="flex items-center gap-2 text-sm font-semibold">
                  <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-amber-300" aria-hidden="true" /> {x}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#pesan" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-extrabold text-brand shadow-lg transition-transform hover:-translate-y-0.5">
                <Upload className="h-4 w-4" aria-hidden="true" /> Upload Naskah Sekarang
              </a>
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/50 px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-white/10">
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> Tanya Admin
              </a>
            </div>
          </div>

          {/* Kartu harga */}
          <div className="rounded-3xl bg-white p-6 text-slate-900 shadow-2xl sm:p-8">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Harga transparan</p>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="text-sm font-semibold text-slate-500">mulai</span>
              <span className="text-4xl font-extrabold tracking-tight text-brand">{formatRupiah(per1000)}</span>
              <span className="text-sm font-medium text-slate-500">/ 1.000 kata</span>
            </p>
            <ul className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {PAKET.map((c) => (
                <li key={c.nama} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span>
                    <span className="block font-bold text-slate-800">{c.nama} · {formatRupiah(c.harga)}/1.000 kata</span>
                    <span className="text-xs text-slate-500">{estimasi(c.jam)} · proposal 8.000 kata</span>
                  </span>
                  <span className="font-extrabold text-slate-900">{formatRupiah(biaya(8000, c.harga))}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">Pilih paket sesuai deadline. Untuk target turun similarity ada tambahan +15% (s.d. 20 poin), +25% (21–50 poin), atau +30% (di atas 50 poin). Total pasti muncul otomatis setelah file diunggah.</p>
            <a href="#pesan" className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-sm font-extrabold text-white transition-colors hover:bg-brand-light">
              Hitung biaya naskahku <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </a>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <Lock className="h-3 w-3" aria-hidden="true" /> Bayar QRIS · tanpa daftar akun
            </p>
          </div>
        </div>
      </section>

      {/* ── Sebelum / sesudah ── */}
      <section className="px-4 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">Seperti apa hasilnya?</p>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">Kalimat baru, makna &amp; sitasi tetap</h2>
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <span className="rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">Sebelum</span>
              <p className="mt-4 leading-relaxed text-slate-700">
                Hasil penelitian menunjukkan bahwa motivasi belajar memiliki pengaruh yang signifikan terhadap prestasi
                akademik mahasiswa <b>(Pratama, 2021)</b>. Semakin tinggi motivasi belajar, maka semakin tinggi pula
                prestasi akademik yang dicapai.
              </p>
            </div>
            <div className="rounded-3xl border-2 border-brand bg-white p-6 shadow-card">
              <span className="rounded-full bg-brand px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white">Sesudah · manual</span>
              <p className="mt-4 leading-relaxed text-slate-800">
                Temuan <b>Pratama (2021)</b> mengungkap bahwa prestasi akademik mahasiswa dipengaruhi secara signifikan
                oleh motivasi belajarnya; mahasiswa dengan dorongan belajar yang lebih kuat cenderung meraih capaian
                akademik yang lebih baik.
              </p>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-slate-400">Contoh ilustrasi gaya pengerjaan.</p>
        </div>
      </section>

      {/* ── Keunggulan ── */}
      <section className="bg-brand-50 px-4 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">Kenapa manual?</p>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">Bukan sekadar ganti sinonim</h2>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {KEUNGGULAN.map(({ Ikon, judul, teks }) => (
              <li key={judul} className="rounded-3xl bg-white p-6 shadow-sm">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-white">
                  <Ikon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-extrabold text-slate-900">{judul}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{teks}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Cara pesan ── */}
      <section className="px-4 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">Cara pesan</p>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">4 langkah, tanpa ribet</h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {LANGKAH.map(({ Ikon, judul, teks }, i) => (
              <li key={judul} className="relative rounded-3xl border border-slate-200 bg-white p-6">
                <span className="absolute right-5 top-5 text-4xl font-extrabold text-brand-100">{i + 1}</span>
                <Ikon className="h-7 w-7 text-brand" aria-hidden="true" />
                <h3 className="mt-4 font-extrabold text-slate-900">{judul}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{teks}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Form pesan ── */}
      <section id="pesan" className="scroll-mt-20 bg-slate-50 px-4 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-brand">Pesan sekarang</p>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900 lg:text-3xl">Upload naskahmu, biaya langsung terhitung</h2>
            <p className="mx-auto mt-2 max-w-xl text-slate-600">
              <Clock className="-mt-0.5 mr-1 inline h-4 w-4 text-brand" aria-hidden="true" />
              Hasil dikirim ke WhatsApp sesuai paket waktu yang kamu pilih, dihitung sejak pembayaran terkonfirmasi.
            </p>
          </div>
          <KotakPeriksa
            tarif={tarif.tarif}
            aktif={tarif.aktif}
            manual={tarif.manual}
            minimum={tarif.minimum}
            parafraseSiap={tarif.parafraseSiap}
            habis={tarif.habis}
            awalRiwayat={searchParams.tab === "riwayat"}
            awalTab="parafrase"
            tanpaJudul
          />
        </div>
      </section>

      {/* ── Testimoni ── */}
      <section className="px-4 py-16 lg:py-20">
        <p className="text-center text-xs font-bold uppercase tracking-widest text-brand">Kata klien Ruang Konsul</p>
        <h2 className="mb-8 mt-2 text-center text-2xl font-extrabold text-slate-900 lg:text-3xl">Sudah dipercaya mahasiswa dari berbagai kampus</h2>
        <TestimoniWhatsApp />
      </section>

      {/* ── FAQ ── */}
      <section className="bg-slate-50 px-4 py-16 lg:py-20">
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
          <p className="mt-6 flex items-start gap-2 rounded-2xl bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-brand" aria-hidden="true" />
            Parafrase tidak menghapus kewajiban menyitasi: gagasan dari sumber lain tetap harus dicantumkan sumbernya.
            Baca ulang hasilnya sebelum diserahkan.
          </p>
        </div>
      </section>

      {/* ── Penutup ── */}
      <section className="px-4 py-16">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 rounded-3xl bg-brand-gradient p-8 text-center shadow-brand sm:p-12">
          <BadgeCheck className="h-10 w-10 text-amber-300" aria-hidden="true" />
          <h2 className="text-2xl font-extrabold text-white lg:text-3xl">Proposalmu siap diparafrase hari ini</h2>
          <p className="max-w-lg text-white/80">Upload sekarang, bayar QRIS, dan terima file Word hasil parafrase manual di WhatsApp, bahkan maks. 12 jam dengan paket Mepet.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <a href="#pesan" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-extrabold text-brand shadow-md">
              <Upload className="h-4 w-4" aria-hidden="true" /> Upload Naskah
            </a>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/50 px-6 py-3.5 text-sm font-bold text-white hover:bg-white/10">
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> Chat WhatsApp
            </a>
          </div>
        </div>
      </section>

      {/* ── Tombol tetap di HP (popup testimoni digeser ke atasnya) ── */}
      <style>{`@media (max-width: 639px) { :root { --cta-tetap: 4.5rem; } }`}</style>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:hidden">
        <a href="#pesan" className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-sm font-extrabold text-white">
          <Upload className="h-4 w-4" aria-hidden="true" /> Upload Naskah · mulai {formatRupiah(per1000)}/1.000 kata
        </a>
      </div>
      <div className="h-16 sm:hidden" aria-hidden="true" />
    </div>
  );
}
