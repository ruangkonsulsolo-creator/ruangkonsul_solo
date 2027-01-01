"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, MessageCircle } from "lucide-react";
import { BRAND } from "@/lib/brand";

/**
 * WAJIB setelah booking bimbingan lunas: konfirmasi jadwal ke admin lewat
 * WhatsApp. Pesan sudah terisi (nama, hari, jam, mentor, nomor booking).
 * Bila `otomatis`, WhatsApp dibuka sendiri setelah hitung mundur singkat.
 * Klik tombol dicatat ke server (bookings.konfirmasi_wa_at).
 */
export function KonfirmasiWaBooking({
  bookingId,
  nama,
  tanggal,
  mulai,
  selesai,
  mentor,
  kode,
  sudahKonfirmasi = false,
  otomatis = false,
}: {
  bookingId: string;
  nama: string;
  tanggal: string;
  mulai: string;
  selesai: string;
  mentor: string;
  kode: string;
  sudahKonfirmasi?: boolean;
  otomatis?: boolean;
}) {
  const [sudah, setSudah] = useState(sudahKonfirmasi);
  const [hitung, setHitung] = useState(otomatis && !sudahKonfirmasi ? 5 : 0);
  const dibuka = useRef(false);

  const namaTampil = nama && nama !== "Customer" ? nama : "...";
  const pesan =
    `Halo Min, aku ${namaTampil} ingin konfirmasi bahwa aku sudah booking jadwal bimbingan ` +
    `di hari ${tanggal || "..."}, jam ${mulai || "..."} - ${selesai || "..."} WIB, dengan mentor ${mentor}. ` +
    `No. booking: ${kode}. Mohon dikonfirmasi ya Min, terima kasih!`;
  const href = `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(pesan)}`;

  function catat() {
    setSudah(true);
    void fetch(`/api/booking/${bookingId}/konfirmasi-wa`, { method: "POST", keepalive: true }).catch(() => {});
  }

  // Hitung mundur lalu buka WhatsApp otomatis (sekali saja).
  useEffect(() => {
    if (hitung <= 0 || sudah) return;
    const t = setTimeout(() => {
      if (hitung === 1 && !dibuka.current) {
        dibuka.current = true;
        catat();
        window.location.href = href;
      }
      setHitung((n) => n - 1);
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hitung, sudah]);

  return (
    <section className={`overflow-hidden rounded-2xl border-2 bg-white shadow-sm print:hidden ${sudah ? "border-green-500" : "border-red-600"}`}>
      <div className={`flex items-start gap-3 px-4 py-3 sm:px-5 ${sudah ? "bg-green-50" : "bg-red-50"}`}>
        <span className={`mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-white ${sudah ? "bg-green-600" : "bg-red-600"}`}>
          {sudah ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <AlertTriangle className="h-5 w-5" aria-hidden="true" />}
        </span>
        <div className="min-w-0">
          <p className={`font-extrabold ${sudah ? "text-green-900" : "text-red-800"}`}>
            {sudah ? "Terima kasih! Pastikan pesannya terkirim di WhatsApp" : "WAJIB: konfirmasi jadwal ke admin via WhatsApp"}
          </p>
          <p className={`text-sm ${sudah ? "text-green-800" : "text-red-700"}`}>
            {sudah
              ? "Admin akan membalas dan menyiapkan sesimu. Kalau WhatsApp belum terbuka atau pesan belum terkirim, tekan tombol di bawah lagi."
              : "Pembayaranmu sudah diterima. Jadwal baru diproses setelah kamu mengirim pesan konfirmasi ini ke admin."}
          </p>
        </div>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        <dl className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 px-3 py-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-slate-500">Jadwal</dt><dd className="font-semibold text-slate-900">{tanggal}</dd></div>
          <div><dt className="text-xs text-slate-500">Jam</dt><dd className="font-semibold text-slate-900">{mulai} – {selesai} WIB</dd></div>
          <div><dt className="text-xs text-slate-500">Mentor</dt><dd className="font-semibold text-slate-900">{mentor}</dd></div>
          <div><dt className="text-xs text-slate-500">No. booking</dt><dd className="font-mono font-semibold text-slate-900">{kode}</dd></div>
        </dl>

        <p className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-700">Pesan: </span>
          {pesan}
        </p>

        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={catat}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-4 text-base font-extrabold text-white shadow-sm transition-opacity hover:opacity-90"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          {hitung > 0 && !sudah ? `Konfirmasi via WhatsApp (terbuka otomatis dalam ${hitung})` : "Konfirmasi via WhatsApp"}
        </a>
      </div>
    </section>
  );
}
