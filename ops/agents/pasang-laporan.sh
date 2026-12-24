#!/usr/bin/env bash
# Pasang laporan harian 20.00 WIB (Arel & Calva → Telegram owner).
# Jalankan di VPS:  sudo bash ~rks/rks/ruangkonsul_solo/ops/agents/pasang-laporan.sh
# Aman diulang. Memakai kunci jembatan & token bot Callista yang sudah ada.
set -euo pipefail
U=rks; H=/home/$U
REPO="$H/rks/ruangkonsul_solo"
as_rks() { sudo -iu $U env PATH="$H/.local/bin:/usr/local/bin:/usr/bin:/bin" XDG_RUNTIME_DIR=/run/user/$(id -u $U) "$@" </dev/null; }

echo "== 1/3 Ambil kode terbaru"
as_rks git -C "$REPO" pull --ff-only

echo "== 2/3 Layanan + timer systemd (20.00 WIB setiap hari)"
NODE=$(command -v node)
D="$H/.config/systemd/user"
install -d -o $U -g $U "$D"
cat > "$D/rks-laporan.service" <<UNIT
[Unit]
Description=Laporan harian Arel & Calva ke Telegram
After=network-online.target

[Service]
Type=oneshot
EnvironmentFile=$H/rks/jembatan/.env
EnvironmentFile=$H/.hermes/.env
ExecStart=$NODE $REPO/ops/agents/laporan-harian.mjs
UNIT
cat > "$D/rks-laporan.timer" <<UNIT
[Unit]
Description=Jadwal laporan harian 20.00 WIB

[Timer]
OnCalendar=*-*-* 20:00:00 Asia/Jakarta
Persistent=true

[Install]
WantedBy=timers.target
UNIT
chown $U:$U "$D/rks-laporan.service" "$D/rks-laporan.timer"
loginctl enable-linger $U || true
as_rks systemctl --user daemon-reload
as_rks systemctl --user enable --now rks-laporan.timer

echo "== 3/3 Kirim laporan percobaan sekarang"
as_rks systemctl --user start rks-laporan.service && echo "Cek Telegram: PDF laporan hari ini seharusnya sudah masuk." \
  || as_rks journalctl --user -u rks-laporan --no-pager -n 20
as_rks systemctl --user list-timers rks-laporan.timer --no-pager || true
