#!/usr/bin/env bash
# Pasang Callista (orkestrator, Telegram) + Rissa (software engineer) di VPS Ubuntu 24.04.
# Jalankan di konsol VPS (pakai sudo bila login sebagai pengguna biasa):
#   curl -fsSL https://raw.githubusercontent.com/ruangkonsulsolo-creator/ruangkonsul_solo/main/ops/agents/pasang.sh -o pasang.sh
#   sudo bash pasang.sh
# Skrip ini tidak berisi kunci apa pun. Kunci diketik sendiri oleh owner saat diminta
# (tidak tampil di layar) dan hanya disimpan di file .env di server.
set -euo pipefail

USER_AGENT=rks
REPO_RAW=https://raw.githubusercontent.com/ruangkonsulsolo-creator/ruangkonsul_solo/main/ops/agents

echo "== 1/6 Update sistem & paket dasar"
apt-get update -y && apt-get upgrade -y
apt-get install -y git curl ufw unattended-upgrades ca-certificates
ufw allow OpenSSH && ufw --force enable

echo "== 2/6 Pengguna khusus agent ($USER_AGENT), bukan root"
id "$USER_AGENT" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$USER_AGENT"
loginctl enable-linger "$USER_AGENT"

echo "== 3/6 Node.js 22 + GitHub CLI (untuk Rissa)"
if ! command -v node >/dev/null; then curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs; fi
if ! command -v gh >/dev/null; then
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /etc/apt/keyrings/githubcli-archive-keyring.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list
  apt-get update -y && apt-get install -y gh
fi

echo "== 4/6 Kunci rahasia (ketik/tempel, tidak tampil di layar)"
read -rsp "ANTHROPIC_API_KEY (sk-ant-...): " ANTHROPIC_API_KEY; echo
read -rsp "TELEGRAM_BOT_TOKEN dari @BotFather: " TELEGRAM_BOT_TOKEN; echo
read -rp  "ID Telegram owner (angka dari @userinfobot): " TELEGRAM_ALLOWED_USERS
read -rsp "GITHUB_TOKEN fine-grained (repo ruangkonsul_solo, Contents+Pull requests: Read/Write): " GITHUB_TOKEN; echo

echo "== 5/6 Pasang Hermes Agent + profil Callista & Rissa"
sudo -iu "$USER_AGENT" bash -s <<EOF
set -euo pipefail
curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash
export PATH="\$HOME/.local/bin:\$PATH"
mkdir -p ~/rks && touch ~/rks/buku-brief.md
[ -d ~/rks/ruangkonsul_solo ] || git clone https://github.com/ruangkonsulsolo-creator/ruangkonsul_solo.git ~/rks/ruangkonsul_solo

# Callista = profil bawaan (~/.hermes)
mkdir -p ~/.hermes
curl -fsSL $REPO_RAW/callista/SOUL.md -o ~/.hermes/SOUL.md
umask 077
cat > ~/.hermes/.env <<ENV
ANTHROPIC_API_KEY=$ANTHROPIC_API_KEY
TELEGRAM_BOT_TOKEN=$TELEGRAM_BOT_TOKEN
TELEGRAM_ALLOWED_USERS=$TELEGRAM_ALLOWED_USERS
ENV
hermes config set model.default anthropic/claude-sonnet-5-5 || true

# Rissa = profil terpisah, tanpa Telegram (diperintah lewat Callista)
hermes profile create rissa || true
curl -fsSL $REPO_RAW/rissa/SOUL.md -o ~/.hermes/profiles/rissa/SOUL.md
cat > ~/.hermes/profiles/rissa/.env <<ENV
ANTHROPIC_API_KEY=$ANTHROPIC_API_KEY
GITHUB_TOKEN=$GITHUB_TOKEN
GH_TOKEN=$GITHUB_TOKEN
ENV
rissa config set model.default anthropic/claude-sonnet-5-5 || hermes -p rissa config set model.default anthropic/claude-sonnet-5-5 || true
EOF
unset ANTHROPIC_API_KEY TELEGRAM_BOT_TOKEN GITHUB_TOKEN

echo "== 6/6 Jalankan gateway Telegram Callista sebagai layanan"
sudo -iu "$USER_AGENT" bash -lc 'export PATH="$HOME/.local/bin:$PATH"; hermes gateway install && hermes gateway start || hermes gateway status'

echo
echo "Selesai. Kirim pesan 'halo' ke bot Telegram Callista."
echo "Kalau tidak dibalas: sudo -iu $USER_AGENT bash -lc 'hermes doctor; hermes gateway status'"
