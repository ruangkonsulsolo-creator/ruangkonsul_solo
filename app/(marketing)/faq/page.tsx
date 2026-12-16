import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { HalamanLegal, type BagianLegal } from "@/components/legal/HalamanLegal";

export const metadata: Metadata = {
  title: "FAQ",
  description: `Pertanyaan yang sering diajukan seputar layanan, pembayaran, saldo, dan refund di ${BRAND.name}.`,
  alternates: { canonical: "/faq" },
};

type Tanya = { q: string; a: string };

const KELOMPOK: Array<{ judul: string; isi: Tanya[] }> = [
  {
    judul: "Layanan",
    isi: [
      { q: "Apa itu Ruang Konsul Solo?", a: "Layanan bimbingan dan konsultasi belajar untuk mahasiswa S1–S3: sesi bersama mentor untuk skripsi, tesis, dan disertasi (daring atau tatap muka di Solo), alat bantu cek kemiripan dan indikasi AI, serta merchandise wisuda." },
      { q: "Apakah skripsi saya dikerjakan tim kalian?", a: "Tidak. Kamu yang menulis; mentor membantu arah, metode, dan cara menulisnya. Kami tidak menerima pesanan pembuatan naskah jadi." },
      { q: "Satu sesi bimbingan berapa lama?", a: "Enam puluh menit, daring atau tatap muka di Solo. Bisa diperpanjang kalau slot mentor berikutnya kosong." },
      { q: "Bagaimana cara booking bimbingan?", a: "Daftar akun, pilih mentor dan slot jadwal, lalu bayar. Jadwal langsung terkunci setelah pembayaran berhasil." },
      { q: "Berapa lama hasil cek naskah keluar?", a: "Cek AI dan parafrase otomatis selesai dalam hitungan menit. Laporan Turnitin dikirim tim maksimal 1×24 jam ke Riwayat Pesanan dan WhatsApp." },
      { q: "Apakah naskah saya aman?", a: "Naskah hanya diproses untuk pesananmu, disimpan di penyimpanan terenkripsi, dan tidak dibagikan ke pihak lain. Cek Turnitin memakai pengaturan No Repository." },
    ],
  },
  {
    judul: "Pembayaran & saldo",
    isi: [
      { q: "Metode pembayaran apa saja yang tersedia?", a: "QRIS (semua m-banking dan e-wallet) serta Virtual Account bank, diproses oleh payment gateway resmi. Kamu juga bisa membayar dengan saldo akun." },
      { q: "Pembayaran saya sudah berhasil, tapi pesanan belum aktif?", a: "Biasanya aktif dalam beberapa detik. Muat ulang halaman Riwayat Pesanan; kalau lebih dari 15 menit belum berubah, hubungi admin dengan menyertakan nomor pesanan." },
      { q: "Apa itu saldo dan bonus isi saldo?", a: "Saldo adalah deposit di akunmu untuk membayar layanan. Isi saldo pertama mendapat bonus 20% (maksimal Rp100.000). Saldo tidak dapat dicairkan menjadi uang." },
      { q: "Apakah ada bukti pembayaran?", a: "Ya. Setiap pembayaran berhasil mendapat receipt yang bisa dibuka dan diunduh dari Riwayat Pesanan." },
    ],
  },
  {
    judul: "Pembatalan & refund",
    isi: [
      { q: "Bisakah saya membatalkan pesanan?", a: "Bisa sesuai Kebijakan Refund: laporan tim yang belum dikirim lebih dari 1×24 jam boleh dibatalkan dengan pengembalian penuh, dan jadwal bimbingan bisa diubah paling lambat 24 jam sebelum sesi." },
      { q: "Bagaimana cara mengajukan refund?", a: `Hubungi admin lewat WhatsApp ${BRAND.whatsappDisplay} atau email ${BRAND.email} dengan menyertakan nomor pesanan/receipt. Refund dikembalikan ke saldo atau rekening/e-wallet atas namamu dalam 3–7 hari kerja.` },
    ],
  },
];

const bagian: BagianLegal[] = KELOMPOK.map((k) => ({
  judul: k.judul,
  isi: (
    <div className="space-y-4">
      {k.isi.map((t) => (
        <div key={t.q}>
          <h3 className="font-bold text-slate-800">{t.q}</h3>
          <p>{t.a}</p>
        </div>
      ))}
    </div>
  ),
}));

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: KELOMPOK.flatMap((k) => k.isi).map((t) => ({
    "@type": "Question",
    name: t.q,
    acceptedAnswer: { "@type": "Answer", text: t.a },
  })),
};

export default function FaqPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <HalamanLegal
        judul="Pertanyaan yang Sering Diajukan (FAQ)"
        diperbarui="16 Desember 2026"
        aktif="/faq"
        ringkasan={<>Tidak menemukan jawabanmu? Hubungi admin lewat WhatsApp {BRAND.whatsappDisplay} atau email {BRAND.email}.</>}
        bagian={bagian}
      />
    </>
  );
}
