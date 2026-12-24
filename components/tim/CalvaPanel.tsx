"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, jamWib, rupiah, tglWib } from "./api";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

type Data = any;
const TAB = [
  { k: "jadwal", l: "Jadwal mentor" },
  { k: "absensi", l: "Absensi" },
  { k: "kinerja", l: "Kinerja admin" },
  { k: "rekrutmen", l: "Rekrutmen" },
  { k: "fee", l: "Fee & komisi", owner: true },
  { k: "anggota", l: "Anggota tim", owner: true },
];
const TAHAP = ["baru", "seleksi", "wawancara", "uji_coba", "diterima", "ditolak"] as const;
const LABEL_TAHAP: Record<string, string> = { baru: "Baru", seleksi: "Seleksi berkas", wawancara: "Wawancara", uji_coba: "Uji coba", diterima: "Diterima", ditolak: "Ditolak" };
const hariLabel = (iso: string) => new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(new Date(iso + "T12:00:00+07:00"));

const kotak = "rounded-xl border border-slate-200 bg-white";
const input = "rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm";

export function CalvaPanel() {
  const router = useRouter();
  const sp = useSearchParams();
  const tab = sp.get("tab") ?? "jadwal";
  const [periode, setPeriode] = useState(sp.get("periode") ?? "");
  const [d, setD] = useState<Data | null>(null);
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);
  const [kandidat, setKandidat] = useState<any | null>(null);
  const [anggota, setAnggota] = useState<any | null>(null);

  const muat = useCallback(async () => {
    try { setD(await api(`/api/admin/tim/calva${periode ? `?periode=${periode}` : ""}`)); } catch (e: any) { setInfo({ ok: false, teks: e.message }); }
  }, [periode]);
  useEffect(() => { muat(); }, [muat]);

  async function aksi(body: any, kunci: string, ok?: string) {
    setSibuk(kunci); setInfo(null);
    try { await api("/api/admin/tim/calva", body); if (ok) setInfo({ ok: true, teks: ok }); await muat(); return true; }
    catch (e: any) { setInfo({ ok: false, teks: e.message }); return false; }
    finally { setSibuk(null); }
  }

  if (!d) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
  const saya = d.anggota.find((x: any) => x.profile_id === d.saya);
  const absenSaya = saya ? d.kinerja.find((k: any) => k.anggota_id === saya.id)?.hari_ini : null;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Calva · HR</h1>
          <p className="text-sm text-slate-500">Jadwal mentor, absensi, kinerja admin, rekrutmen{d.owner ? ", dan fee tim" : ""}.</p>
        </div>
        <div className="ml-auto flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
          <span className="text-slate-600">Absen saya hari ini:</span>
          {absenSaya?.masuk_at ? <span className="text-slate-900">masuk {jamWib.format(new Date(absenSaya.masuk_at))}{absenSaya.pulang_at ? ` · pulang ${jamWib.format(new Date(absenSaya.pulang_at))}` : ""}</span> : <span className="text-slate-400">belum</span>}
          {!absenSaya?.masuk_at && <button onClick={() => aksi({ aksi: "absen", jenis: "masuk" }, "absen", "Absen masuk tercatat.")} disabled={!!sibuk} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white">Masuk</button>}
          {absenSaya?.masuk_at && !absenSaya?.pulang_at && <button onClick={() => aksi({ aksi: "absen", jenis: "pulang" }, "absen", "Absen pulang tercatat.")} disabled={!!sibuk} className="rounded-lg bg-slate-700 px-3 py-1 text-xs font-medium text-white">Pulang</button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {TAB.filter((t) => !t.owner || d.owner).map((t) => (
          <button key={t.k} onClick={() => router.replace(`/admin/tim/calva?tab=${t.k}`)}
            className={cn("rounded-lg px-3 py-1.5 text-sm", tab === t.k ? "bg-brand text-white" : "bg-white text-slate-600 hover:bg-slate-100")}>{t.l}</button>
        ))}
        {["absensi", "kinerja", "fee"].includes(tab) && (
          <input type="month" value={periode || d.periode} onChange={(e) => setPeriode(e.target.value)} className={cn(input, "ml-auto")} />
        )}
      </div>
      {info && <p className={cn("rounded-lg px-3 py-2 text-sm", info.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{info.teks}</p>}

      {tab === "jadwal" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={kotak}>
            <h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold">Sesi 7 hari ke depan ({d.sesi.length})</h2>
            <ul className="divide-y divide-slate-100">
              {d.sesi.map((s: any) => (
                <li key={s.id} className="px-5 py-2.5 text-sm">
                  <p className="font-medium text-slate-900">{hariLabel(s.tanggal)} · {s.jam} · {s.mentor}</p>
                  <p className="text-xs text-slate-500">{s.klien}{s.topik ? ` · ${s.topik}` : ""} · {s.status === "pending" ? "belum dikonfirmasi" : "terkonfirmasi"} · {s.nomor}</p>
                </li>
              ))}
              {!d.sesi.length && <li className="px-5 py-6 text-center text-sm text-slate-400">Tidak ada sesi terjadwal.</li>}
            </ul>
          </div>
          <div className={kotak}>
            <h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold">Ketersediaan mingguan mentor</h2>
            <ul className="divide-y divide-slate-100">
              {d.jadwal.map((m: any) => (
                <li key={m.mentor_id} className="px-5 py-2.5 text-sm">
                  <p className="flex items-center gap-2 font-medium text-slate-900">{m.nama}
                    <span className={cn("rounded-full px-2 text-[10px]", m.tersedia ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>{m.tersedia ? "menerima sesi" : "tidak tersedia"}</span>
                  </p>
                  <p className="text-xs text-slate-500">{m.pola.length ? m.pola.join(" · ") : "Belum mengisi jadwal"}</p>
                  {m.bidang.length > 0 && <p className="text-xs text-slate-400">{m.bidang.join(", ")}</p>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === "absensi" && (
        <div className={cn(kotak, "overflow-x-auto")}>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-5 py-2">Nama</th><th className="px-3 py-2">Hari ini</th><th className="px-3 py-2">Hadir</th><th className="px-3 py-2">Izin/sakit</th><th className="px-3 py-2">Alpa</th>{d.owner && <th className="px-3 py-2">Tandai hari ini</th>}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {d.kinerja.map((k: any) => (
                <tr key={k.anggota_id}>
                  <td className="px-5 py-2"><span className="font-medium">{k.nama}</span> <span className="text-xs capitalize text-slate-400">{k.peran}</span></td>
                  <td className="px-3 py-2 text-xs text-slate-600">{k.hari_ini ? (k.hari_ini.masuk_at ? `${jamWib.format(new Date(k.hari_ini.masuk_at))}${k.hari_ini.pulang_at ? `–${jamWib.format(new Date(k.hari_ini.pulang_at))}` : ""}` : k.hari_ini.status) : "—"}</td>
                  <td className="px-3 py-2">{k.hadir}</td><td className="px-3 py-2">{k.izin_sakit}</td><td className="px-3 py-2">{k.alpa}</td>
                  {d.owner && (
                    <td className="px-3 py-2">
                      <select defaultValue="" onChange={(e) => e.target.value && aksi({ aksi: "set_absen", anggota_id: k.anggota_id, tanggal: d.hariIni, status: e.target.value }, "set")} className={input}>
                        <option value="">—</option>{["hadir", "izin", "sakit", "alpa", "libur"].map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-5 py-3 text-xs text-slate-500">Admin menekan Masuk/Pulang di kanan atas setiap hari. Rekap dihitung per bulan yang dipilih.</p>
        </div>
      )}

      {tab === "kinerja" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div className={cn(kotak, "p-4")}><p className="text-xs text-slate-500">Chat menunggu dibalas</p><p className="text-2xl font-bold">{d.menungguDibalas}</p></div>
            <div className={cn(kotak, "p-4")}><p className="text-xs text-slate-500">Balasan dari HP (30 hari)</p><p className="text-2xl font-bold">{d.balasanDariHp}</p></div>
          </div>
          <div className={cn(kotak, "overflow-x-auto")}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-5 py-2">Admin</th><th className="px-3 py-2">Balasan dari web (30 hari)</th><th className="px-3 py-2">Median waktu respons</th><th className="px-3 py-2">Hadir bulan ini</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {d.kinerja.map((k: any) => (
                  <tr key={k.anggota_id}>
                    <td className="px-5 py-2 font-medium">{k.nama}</td>
                    <td className="px-3 py-2">{k.balasan_30h}</td>
                    <td className="px-3 py-2">{k.median_respons_menit == null ? "—" : k.median_respons_menit < 60 ? `${k.median_respons_menit} menit` : `${(k.median_respons_menit / 60).toFixed(1)} jam`}</td>
                    <td className="px-3 py-2">{k.hadir} hari</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-5 py-3 text-xs text-slate-500">Waktu respons dihitung dari pesan klien sampai balasan pertama. Balasan yang dikirim dari aplikasi WA di HP tidak tercatat per admin.</p>
          </div>
        </div>
      )}

      {tab === "rekrutmen" && (
        <div className="space-y-3">
          <button onClick={() => setKandidat({ nama: "", wa: "", email: "", posisi: "mentor", bidang: "", tautan_cv: "", tahap: "baru", catatan: "" })} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">+ Kandidat</button>
          {kandidat && (
            <div className={cn(kotak, "grid gap-2 p-4 md:grid-cols-3")}>
              {[["nama", "Nama"], ["wa", "WhatsApp"], ["email", "Email"], ["posisi", "Posisi"], ["bidang", "Bidang keahlian"], ["tautan_cv", "Tautan CV / portofolio"]].map(([k, l]) => (
                <label key={k} className="text-xs text-slate-600">{l}<input value={kandidat[k] ?? ""} onChange={(e) => setKandidat({ ...kandidat, [k]: e.target.value })} className={cn(input, "mt-1 w-full")} /></label>
              ))}
              <label className="text-xs text-slate-600">Tahap<select value={kandidat.tahap} onChange={(e) => setKandidat({ ...kandidat, tahap: e.target.value })} className={cn(input, "mt-1 w-full")}>{TAHAP.map((t) => <option key={t} value={t}>{LABEL_TAHAP[t]}</option>)}</select></label>
              <label className="text-xs text-slate-600">Jadwal wawancara<input type="datetime-local" value={kandidat.jadwal_wawancara?.slice(0, 16) ?? ""} onChange={(e) => setKandidat({ ...kandidat, jadwal_wawancara: e.target.value ? new Date(e.target.value).toISOString() : null })} className={cn(input, "mt-1 w-full")} /></label>
              <label className="text-xs text-slate-600">Nilai (1–5)<input type="number" min={1} max={5} value={kandidat.nilai ?? ""} onChange={(e) => setKandidat({ ...kandidat, nilai: e.target.value ? Number(e.target.value) : null })} className={cn(input, "mt-1 w-full")} /></label>
              <label className="text-xs text-slate-600 md:col-span-3">Catatan<textarea value={kandidat.catatan ?? ""} onChange={(e) => setKandidat({ ...kandidat, catatan: e.target.value })} rows={2} className={cn(input, "mt-1 w-full")} /></label>
              <div className="flex gap-2 md:col-span-3">
                <button onClick={async () => { const k = kandidat; const isi = { id: k.id, nama: k.nama, wa: k.wa ?? "", email: k.email ?? "", posisi: k.posisi || "mentor", bidang: k.bidang ?? "", tautan_cv: k.tautan_cv ?? "", tahap: k.tahap, jadwal_wawancara: k.jadwal_wawancara ?? null, nilai: k.nilai ?? null, catatan: k.catatan ?? "" }; if (await aksi({ aksi: "kandidat", ...isi }, "kandidat", "Kandidat tersimpan.")) setKandidat(null); }} disabled={sibuk === "kandidat"} className="rounded-lg bg-brand px-4 py-1.5 text-sm text-white">Simpan</button>
                <button onClick={() => setKandidat(null)} className="rounded-lg border border-slate-200 px-4 py-1.5 text-sm">Batal</button>
              </div>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            {TAHAP.map((t) => (
              <div key={t} className="rounded-xl bg-slate-100 p-2">
                <p className="px-1 pb-2 text-xs font-semibold text-slate-600">{LABEL_TAHAP[t]} ({d.kandidat.filter((k: any) => k.tahap === t).length})</p>
                <div className="space-y-2">
                  {d.kandidat.filter((k: any) => k.tahap === t).map((k: any) => (
                    <button key={k.id} onClick={() => setKandidat(k)} className="block w-full rounded-lg bg-white p-2 text-left text-xs shadow-sm hover:ring-1 hover:ring-brand/30">
                      <p className="font-medium text-slate-900">{k.nama}</p>
                      <p className="text-slate-500">{k.posisi}{k.bidang ? ` · ${k.bidang}` : ""}</p>
                      {k.jadwal_wawancara && <p className="text-slate-500">🗓 {tglWib.format(new Date(k.jadwal_wawancara))}</p>}
                      {k.nilai && <p className="text-amber-600">{"★".repeat(k.nilai)}</p>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "fee" && d.owner && d.fee && (
        <div className={cn(kotak, "overflow-x-auto")}>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-5 py-2">Nama</th><th className="px-3 py-2">Skema</th><th className="px-3 py-2">Sesi selesai</th><th className="px-3 py-2">Omzet sesi</th><th className="px-3 py-2">Usulan fee</th><th className="px-3 py-2">Status</th><th className="px-3 py-2"></th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {d.fee.map((f: any) => {
                const t = f.tersimpan;
                return (
                  <tr key={f.anggota_id}>
                    <td className="px-5 py-2"><span className="font-medium">{f.nama}</span> <span className="text-xs capitalize text-slate-400">{f.peran}</span></td>
                    <td className="px-3 py-2 text-xs text-slate-600">{f.skema === "persen" ? `${f.nilai}% omzet` : `${rupiah(f.nilai)}/bulan`}</td>
                    <td className="px-3 py-2">{f.sesi}</td>
                    <td className="px-3 py-2">{rupiah(f.dasar)}</td>
                    <td className="px-3 py-2 font-medium">{rupiah(t ? t.jumlah + t.bonus - t.potongan : f.usulan)}</td>
                    <td className="px-3 py-2 text-xs">{t ? (t.status === "dibayar" ? "✅ Dibayar" : t.status === "disetujui" ? "Disetujui" : "Draf") : "—"}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        {(!t || t.status === "draf") && <button onClick={() => aksi({ aksi: "fee", anggota_id: f.anggota_id, periode: d.periode, dasar: f.dasar, jumlah: f.usulan, bonus: t?.bonus ?? 0, potongan: t?.potongan ?? 0, status: "disetujui" }, "fee", "Fee disetujui.")} className="rounded border border-slate-200 px-2 py-0.5 text-xs">Setujui</button>}
                        {t && t.status === "disetujui" && <button onClick={() => aksi({ aksi: "fee", anggota_id: f.anggota_id, periode: d.periode, dasar: t.dasar, jumlah: t.jumlah, bonus: t.bonus, potongan: t.potongan, status: "dibayar" }, "fee", "Ditandai sudah dibayar.")} className="rounded bg-emerald-600 px-2 py-0.5 text-xs text-white">Tandai dibayar</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-5 py-3 text-xs text-slate-500">Mentor: persen dari harga sesi bimbingan yang selesai bulan ini. Admin: nominal tetap per bulan. Atur skema di tab Anggota tim. “Tandai dibayar” hanya pencatatan; transfer tetap Anda lakukan sendiri.</p>
        </div>
      )}

      {tab === "anggota" && d.owner && (
        <div className="space-y-3">
          <button onClick={() => setAnggota({ nama: "", peran: "admin", wa: "", aktif: true, skema_fee: "tetap", nilai_fee: 0 })} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">+ Anggota</button>
          {anggota && (
            <div className={cn(kotak, "grid gap-2 p-4 md:grid-cols-4")}>
              <label className="text-xs text-slate-600">Nama<input value={anggota.nama} onChange={(e) => setAnggota({ ...anggota, nama: e.target.value })} className={cn(input, "mt-1 w-full")} /></label>
              <label className="text-xs text-slate-600">Peran<select value={anggota.peran} onChange={(e) => setAnggota({ ...anggota, peran: e.target.value })} className={cn(input, "mt-1 w-full")}><option value="admin">Admin</option><option value="mentor">Mentor</option><option value="owner">Owner</option></select></label>
              <label className="text-xs text-slate-600">WhatsApp<input value={anggota.wa ?? ""} onChange={(e) => setAnggota({ ...anggota, wa: e.target.value })} className={cn(input, "mt-1 w-full")} /></label>
              <label className="text-xs text-slate-600">Mulai kerja<input type="date" value={anggota.mulai_kerja ?? ""} onChange={(e) => setAnggota({ ...anggota, mulai_kerja: e.target.value || null })} className={cn(input, "mt-1 w-full")} /></label>
              <label className="text-xs text-slate-600">Skema fee<select value={anggota.skema_fee} onChange={(e) => setAnggota({ ...anggota, skema_fee: e.target.value })} className={cn(input, "mt-1 w-full")}><option value="persen">Persen omzet sesi</option><option value="tetap">Nominal tetap / bulan</option></select></label>
              <label className="text-xs text-slate-600">{anggota.skema_fee === "persen" ? "Persen (%)" : "Nominal (Rp)"}<input type="number" min={0} value={anggota.nilai_fee} onChange={(e) => setAnggota({ ...anggota, nilai_fee: Number(e.target.value) || 0 })} className={cn(input, "mt-1 w-full")} /></label>
              <label className="flex items-center gap-2 pt-5 text-xs text-slate-600"><input type="checkbox" checked={anggota.aktif} onChange={(e) => setAnggota({ ...anggota, aktif: e.target.checked })} /> Aktif</label>
              <div className="flex gap-2 pt-4">
                <button onClick={async () => { const { id, nama, peran, wa, aktif, skema_fee, nilai_fee, mulai_kerja, catatan } = anggota; if (await aksi({ aksi: "anggota", id, nama, peran, wa: wa ?? "", aktif, skema_fee, nilai_fee, mulai_kerja: mulai_kerja ?? null, catatan: catatan ?? "" }, "anggota", "Anggota tersimpan.")) setAnggota(null); }} className="rounded-lg bg-brand px-4 py-1.5 text-sm text-white">Simpan</button>
                <button onClick={() => setAnggota(null)} className="rounded-lg border border-slate-200 px-4 py-1.5 text-sm">Batal</button>
              </div>
            </div>
          )}
          <div className={cn(kotak, "overflow-x-auto")}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-5 py-2">Nama</th><th className="px-3 py-2">Peran</th><th className="px-3 py-2">WhatsApp</th><th className="px-3 py-2">Skema fee</th><th className="px-3 py-2">Status</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {d.anggota.map((x: any) => (
                  <tr key={x.id}>
                    <td className="px-5 py-2 font-medium">{x.nama}</td>
                    <td className="px-3 py-2 capitalize">{x.peran}</td>
                    <td className="px-3 py-2 text-slate-600">{x.wa ?? "—"}</td>
                    <td className="px-3 py-2 text-xs">{x.skema_fee === "persen" ? `${x.nilai_fee}%` : rupiah(x.nilai_fee)}</td>
                    <td className="px-3 py-2 text-xs">{x.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td className="px-3 py-2"><button onClick={() => setAnggota(x)} className="text-xs text-brand">Ubah</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
