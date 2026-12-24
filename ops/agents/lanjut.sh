#!/usr/bin/env bash
# Lanjutan pasang.sh: Hermes sudah terpasang, tinggal profil Callista & Rissa,
# kunci rahasia, dan gateway Telegram. Tidak memanggil wizard interaktif Hermes.
# Jalankan:  sudo bash lanjut.sh
set -euo pipefail

U=rks
H=/home/$U
REPO_RAW=https://raw.githubusercontent.com/ruangkonsulsolo-creator/ruangkonsul_solo/main/ops/agents
HERMES="$H/.local/bin/hermes"
as_rks() { sudo -iu "$U" env PATH="$H/.local/bin:/usr/local/bin:/usr/bin:/bin" XDG_RUNTIME_DIR="/run/user/$(id -u $U)" "$@" </dev/null; }

[ -x "$HERMES" ] || { echo "Hermes belum terpasang di $HERMES. Jalankan pasang.sh dulu."; exit 1; }

echo "== 1/5 Kunci rahasia (tempel, tidak tampil di layar)"
read -rsp "ANTHROPIC_API_KEY (sk-ant-...): " ANTHROPIC_API_KEY; echo
read -rsp "TELEGRAM_BOT_TOKEN dari @BotFather: " TELEGRAM_BOT_TOKEN; echo
read -rp  "ID Telegram owner (angka): " TELEGRAM_ALLOWED_USERS
read -rsp "GITHUB_TOKEN (github_pat_...): " GITHUB_TOKEN; echo
case "$ANTHROPIC_API_KEY" in sk-ant-*) ;; *) echo "Key Claude harus diawali sk-ant-. Ulangi."; exit 1;; esac
case "$TELEGRAM_ALLOWED_USERS" in ''|*[!0-9,]*) echo "ID Telegram harus angka. Ulangi."; exit 1;; esac

echo "== 2/5 Callista (profil utama + Telegram)"
install -d -o $U -g $U -m 700 "$H/.hermes" "$H/rks"
touch "$H/rks/buku-brief.md"; chown $U:$U "$H/rks/buku-brief.md"
curl -fsSL "$REPO_RAW/callista/SOUL.md" -o "$H/.hermes/SOUL.md"
umask 077
# Pertahankan baris .env lain yang mungkin dibuat Hermes, ganti hanya kunci kita.
touch "$H/.hermes/.env"
sed -i '/^\(ANTHROPIC_API_KEY\|TELEGRAM_BOT_TOKEN\|TELEGRAM_ALLOWED_USERS\)=/d' "$H/.hermes/.env"
printf 'ANTHROPIC_API_KEY=%s\nTELEGRAM_BOT_TOKEN=%s\nTELEGRAM_ALLOWED_USERS=%s\n' \
  "$ANTHROPIC_API_KEY" "$TELEGRAM_BOT_TOKEN" "$TELEGRAM_ALLOWED_USERS" >> "$H/.hermes/.env"
chown $U:$U "$H/.hermes/SOUL.md" "$H/.hermes/.env"; chmod 600 "$H/.hermes/.env"
as_rks "$HERMES" config set model.provider anthropic || true
as_rks "$HERMES" config set model.default claude-sonnet-5-5 || true

echo "== 3/5 Rissa (profil terpisah, tanpa Telegram)"
[ -d "$H/rks/ruangkonsul_solo" ] || as_rks git clone https://github.com/ruangkonsulsolo-creator/ruangkonsul_solo.git "$H/rks/ruangkonsul_solo"
[ -d "$H/.hermes/profiles/rissa" ] || as_rks "$HERMES" profile create rissa || true
install -d -o $U -g $U -m 700 "$H/.hermes/profiles/rissa"
curl -fsSL "$REPO_RAW/rissa/SOUL.md" -o "$H/.hermes/profiles/rissa/SOUL.md"
touch "$H/.hermes/profiles/rissa/.env"
sed -i '/^\(ANTHROPIC_API_KEY\|GITHUB_TOKEN\|GH_TOKEN\)=/d' "$H/.hermes/profiles/rissa/.env"
printf 'ANTHROPIC_API_KEY=%s\nGITHUB_TOKEN=%s\nGH_TOKEN=%s\n' "$ANTHROPIC_API_KEY" "$GITHUB_TOKEN" "$GITHUB_TOKEN" >> "$H/.hermes/profiles/rissa/.env"
chown -R $U:$U "$H/.hermes/profiles/rissa"; chmod 600 "$H/.hermes/profiles/rissa/.env"
as_rks "$HERMES" -p rissa config set model.provider anthropic || true
as_rks "$HERMES" -p rissa config set model.default claude-sonnet-5-5 || true
unset ANTHROPIC_API_KEY TELEGRAM_BOT_TOKEN GITHUB_TOKEN

echo "== 4/5 Gateway Telegram Callista sebagai layanan"
loginctl enable-linger $U
as_rks "$HERMES" gateway install || true
as_rks "$HERMES" gateway start || true
sleep 5

echo "== 5/5 Cek"
as_rks "$HERMES" gateway status || true
echo
echo "Selesai. Kirim 'halo' ke bot Telegram Callista."
echo "Kalau tidak dibalas, kirim screenshot hasil: sudo -iu $U hermes gateway status"
