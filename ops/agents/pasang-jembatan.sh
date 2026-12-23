#!/usr/bin/env bash
# Pasang jembatan web tim ↔ Callista di VPS.  Jalankan:  sudo bash pasang-jembatan.sh
# Aman diulang. Tidak membuka port apa pun ke internet.
set -euo pipefail
U=rks; H=/home/$U
REPO="$H/rks/ruangkonsul_solo"
as_rks() { sudo -iu $U env PATH="$H/.local/bin:/usr/local/bin:/usr/bin:/bin" XDG_RUNTIME_DIR=/run/user/$(id -u $U) "$@" </dev/null; }

echo "== 1/5 Ambil kode terbaru"
as_rks git -C "$REPO" pull --ff-only

echo "== 2/5 Aktifkan API server Hermes (hanya 127.0.0.1)"
ENV="$H/.hermes/.env"
if ! grep -q '^API_SERVER_KEY=' "$ENV"; then
  printf 'API_SERVER_ENABLED=true\nAPI_SERVER_HOST=127.0.0.1\nAPI_SERVER_PORT=8642\nAPI_SERVER_KEY=%s\n' "$(openssl rand -hex 32)" >> "$ENV"
fi
sed -i 's/^API_SERVER_HOST=.*/API_SERVER_HOST=127.0.0.1/' "$ENV"
chown $U:$U "$ENV"; chmod 600 "$ENV"
HKEY=$(grep '^API_SERVER_KEY=' "$ENV" | tail -1 | cut -d= -f2-)

echo "== 3/5 Perbarui SOUL Callista (cadangan lama disimpan)"
[ -f "$H/.hermes/SOUL.md" ] && cp "$H/.hermes/SOUL.md" "$H/.hermes/SOUL.md.bak-$(date +%Y%m%d%H%M)"
install -o $U -g $U -m 644 "$REPO/ops/agents/callista/SOUL.md" "$H/.hermes/SOUL.md"

echo "== 4/5 Kunci jembatan"
install -d -o $U -g $U -m 700 "$H/rks/jembatan"
JENV="$H/rks/jembatan/.env"
BARU=0
if ! grep -q '^CALLISTA_JEMBATAN_KEY=' "$JENV" 2>/dev/null; then
  JKEY=$(openssl rand -hex 32); BARU=1
else
  JKEY=$(grep '^CALLISTA_JEMBATAN_KEY=' "$JENV" | cut -d= -f2-)
fi
printf 'RKS_WEB=https://ruangkonsul.id\nCALLISTA_JEMBATAN_KEY=%s\nHERMES_API=http://127.0.0.1:8642\nHERMES_API_KEY=%s\n' "$JKEY" "$HKEY" > "$JENV"
chown $U:$U "$JENV"; chmod 600 "$JENV"

echo "== 5/5 Layanan systemd"
NODE=$(command -v node)
install -d -o $U -g $U "$H/.config/systemd/user"
cat > "$H/.config/systemd/user/callista-jembatan.service" <<UNIT
[Unit]
Description=Jembatan web tim <-> Callista
After=network-online.target

[Service]
EnvironmentFile=$JENV
ExecStart=$NODE $REPO/ops/agents/jembatan-callista.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
UNIT
chown $U:$U "$H/.config/systemd/user/callista-jembatan.service"
as_rks systemctl --user daemon-reload
as_rks systemctl --user restart hermes-gateway
sleep 4
as_rks systemctl --user enable --now callista-jembatan
as_rks systemctl --user restart callista-jembatan
sleep 3
as_rks systemctl --user --no-pager status callista-jembatan | head -12 || true
curl -s -o /dev/null -w "Hermes API server: HTTP %{http_code}\n" http://127.0.0.1:8642/health || echo "Hermes API server belum menjawab"

echo
if [ "$BARU" = 1 ]; then
  echo "================================================================"
  echo " Tempel kunci ini di Vercel → Settings → Environment Variables:"
  echo "   Nama : CALLISTA_JEMBATAN_KEY   (Production, Sensitive)"
  echo "   Nilai: $JKEY"
  echo " Jangan kirim kunci ini lewat chat."
  echo "================================================================"
else
  echo "Kunci jembatan tidak berubah (sudah ada di Vercel)."
fi
