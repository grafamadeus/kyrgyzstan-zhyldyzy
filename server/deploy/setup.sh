#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════════════
# Кыргызстан жылдызы — one-shot server setup for a fresh Ubuntu 24.04 VPS.
#
#   ssh root@SERVER_IP
#   curl -fsSL https://raw.githubusercontent.com/grafamadeus/kyrgyzstan-zhyldyzy/main/server/deploy/setup.sh | bash
#
# Installs Node 22, Postgres, Redis, nginx, Let's Encrypt; creates the DB with
# random passwords; runs the API as a systemd service behind nginx at
#   https://api.<ip-with-dashes>.sslip.io      (free hostname, no domain needed)
# Re-running is safe: secrets are generated once and kept in /etc/zhyldyzy-vote/env.
# ════════════════════════════════════════════════════════════════════
set -euo pipefail

REPO=https://github.com/grafamadeus/kyrgyzstan-zhyldyzy.git
BRANCH=main
APP_DIR=/srv/zhyldyzy-vote
ENV_DIR=/etc/zhyldyzy-vote
ENV_FILE=$ENV_DIR/env
GOOGLE_CLIENT_ID=700285529551-246s21rd8n1oodgovfq8ijdqe3fmpm62.apps.googleusercontent.com
ALLOWED_ORIGINS=https://grafamadeus.github.io

[ "$(id -u)" -eq 0 ] || { echo "Run as root"; exit 1; }
export DEBIAN_FRONTEND=noninteractive

IP=$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
API_HOST="api.${IP//./-}.sslip.io"
echo "==> Public IP: $IP  →  API host: $API_HOST"

rand() { openssl rand -hex "${1:-32}"; }

echo "==> Packages"
apt-get update -qq
apt-get -y -qq upgrade
apt-get -y -qq install nginx postgresql redis-server git ufw curl ca-certificates apache2-utils certbot python3-certbot-nginx
if ! command -v node >/dev/null || ! node -v | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get -y -qq install nodejs
fi
node -v

echo "==> Firewall"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null

echo "==> deploy user"
id deploy >/dev/null 2>&1 || useradd --system --create-home --shell /bin/bash deploy

echo "==> Secrets / env"
mkdir -p "$ENV_DIR"
if [ ! -f "$ENV_FILE" ]; then
  PG_PW=$(rand 16); REDIS_PW=$(rand 16)
  cat > "$ENV_FILE" <<EOF
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
DATABASE_URL=postgres://zhyldyzyvote:${PG_PW}@127.0.0.1:5432/zhyldyzyvote
REDIS_URL=redis://:${REDIS_PW}@127.0.0.1:6379
VOTE_PEPPER=$(rand 32)
GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID}
ALLOWED_ORIGINS=${ALLOWED_ORIGINS}
ADMIN_TOKEN=$(rand 24)
VOTE_OPENS_AT=2026-12-07T00:00:00+06:00
VOTE_CLOSES_AT=2026-12-31T23:59:00+06:00
EOF
fi
chown root:deploy "$ENV_FILE"; chmod 640 "$ENV_FILE"
# shellcheck disable=SC1090
set -a; . "$ENV_FILE"; set +a
PG_PW=$(echo "$DATABASE_URL" | sed -E 's#.*zhyldyzyvote:([^@]+)@.*#\1#')
REDIS_PW=$(echo "$REDIS_URL" | sed -E 's#redis://:([^@]+)@.*#\1#')

echo "==> PostgreSQL"
sudo -u postgres psql -qtAc "SELECT 1 FROM pg_roles WHERE rolname='zhyldyzyvote'" | grep -q 1 \
  || sudo -u postgres psql -qc "CREATE ROLE zhyldyzyvote LOGIN PASSWORD '${PG_PW}'"
sudo -u postgres psql -qtAc "SELECT 1 FROM pg_database WHERE datname='zhyldyzyvote'" | grep -q 1 \
  || sudo -u postgres psql -qc "CREATE DATABASE zhyldyzyvote OWNER zhyldyzyvote"

echo "==> Redis"
RC=/etc/redis/redis.conf
sed -i -E "s/^#? ?requirepass .*/requirepass ${REDIS_PW}/" $RC
grep -q "^requirepass" $RC || echo "requirepass ${REDIS_PW}" >> $RC
sed -i -E "s/^#? ?maxmemory .*/maxmemory 256mb/" $RC
sed -i -E "s/^#? ?maxmemory-policy .*/maxmemory-policy allkeys-lru/" $RC
systemctl restart redis-server

echo "==> Code"
if [ ! -d "$APP_DIR/.git" ]; then
  git clone --quiet --branch "$BRANCH" "$REPO" "$APP_DIR"
fi
chown -R deploy:deploy "$APP_DIR"
sudo -u deploy git -C "$APP_DIR" fetch --quiet origin "$BRANCH"
sudo -u deploy git -C "$APP_DIR" reset --quiet --hard "origin/$BRANCH"
cd "$APP_DIR/server"
sudo -u deploy npm ci --omit=dev --silent
sudo -u deploy node --env-file="$ENV_FILE" scripts/migrate.mjs
sudo -u deploy node --env-file="$ENV_FILE" scripts/seed.mjs

echo "==> systemd"
cp deploy/zhyldyzy-vote.service /etc/systemd/system/
echo 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart zhyldyzy-vote' > /etc/sudoers.d/zhyldyzy-vote
chmod 440 /etc/sudoers.d/zhyldyzy-vote
systemctl daemon-reload
systemctl enable --quiet zhyldyzy-vote
systemctl restart zhyldyzy-vote
for i in $(seq 1 20); do curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:3000/health >/dev/null || { journalctl -u zhyldyzy-vote -n 40 --no-pager; exit 1; }

echo "==> nginx"
mkdir -p /var/cache/nginx/zhyldyzy_results
cat > /etc/nginx/conf.d/zhyldyzy-zones.conf <<'EOF'
proxy_cache_path /var/cache/nginx/zhyldyzy_results levels=1:2 keys_zone=zhyldyzy_results:5m max_size=64m inactive=10s use_temp_path=off;
limit_req_zone $binary_remote_addr zone=zh_vote:10m rate=20r/m;
limit_req_zone $binary_remote_addr zone=zh_api:10m  rate=600r/m;
EOF
# server{} block from the repo template, with zone names and host filled in
sed -n '/^server {/,$p' deploy/nginx-api.conf \
  | sed -e "s/api\.CHANGE-ME\.kg/${API_HOST}/g" -e 's/echo_vote/zh_vote/g' -e 's/echo_api/zh_api/g' \
  > /etc/nginx/sites-available/zhyldyzy-api
ln -sf /etc/nginx/sites-available/zhyldyzy-api /etc/nginx/sites-enabled/zhyldyzy-api
rm -f /etc/nginx/sites-enabled/default
ADMIN_PW_FILE=$ENV_DIR/admin-password
if [ ! -f /etc/nginx/zhyldyzy-admin.htpasswd ]; then
  rand 12 > "$ADMIN_PW_FILE"; chmod 600 "$ADMIN_PW_FILE"
  htpasswd -bc /etc/nginx/zhyldyzy-admin.htpasswd admin "$(cat "$ADMIN_PW_FILE")" 2>/dev/null
fi
nginx -t -q && systemctl reload nginx

echo "==> HTTPS (Let's Encrypt)"
certbot --nginx -n --agree-tos --register-unsafely-without-email --redirect -d "$API_HOST" \
  || echo "!! certbot failed — check that ports 80/443 are open (Hetzner firewall) and re-run this script"

echo "==> Nightly DB backup"
mkdir -p /var/backups/zhyldyzyvote && chown postgres:postgres /var/backups/zhyldyzyvote
cat > /etc/cron.d/zhyldyzy-backup <<'EOF'
17 3 * * * postgres pg_dump zhyldyzyvote | gzip > /var/backups/zhyldyzyvote/$(date +\%F).sql.gz && find /var/backups/zhyldyzyvote -name '*.sql.gz' -mtime +14 -delete
EOF

echo "==> Admin command: zhyldyzy"
cat > /usr/local/bin/zhyldyzy <<'EOF'
#!/usr/bin/env bash
# zhyldyzy status | stop | start | number <id> <n> | export | deploy
set -euo pipefail
. /etc/zhyldyzy-vote/env
# body always sent ('{}' by default): Fastify rejects an empty JSON body with 400
api() { local body='{}'; [ -n "${3:-}" ] && body=$3; curl -fsS -X "$1" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' "http://127.0.0.1:3000$2" -d "$body"; echo; }
case "${1:-status}" in
  status)
    curl -fsS http://127.0.0.1:3000/api/state; echo
    curl -fsS http://127.0.0.1:3000/api/results | python3 -c "$(cat <<'PY'
import sys, json
d = json.load(sys.stdin)
print("open:", d.get("open"), " total:", d["total"])
for p in sorted(d["participants"], key=lambda p: -p["votes"]):
    print("  #%-3s %7d  %s" % (p.get("number"), p["votes"], p["name"]))
PY
)" ;;
  stop)   api POST /api/admin/freeze ;;      # остановить голосование
  start)  api POST /api/admin/unfreeze ;;    # снова открыть
  number) api POST "/api/admin/participant/$2/number" "{\"number\":$3}" ;;
  export) F=/root/votes-$(date +%F-%H%M).csv; curl -fsS -H "Authorization: Bearer $ADMIN_TOKEN" http://127.0.0.1:3000/api/admin/export > "$F"; echo "saved $F ($(($(wc -l < "$F") - 1)) votes)" ;;
  deploy) sudo -u deploy /srv/zhyldyzy-vote/server/deploy/deploy.sh main ;;
  *) echo "usage: zhyldyzy status|stop|start|number <id> <n>|export|deploy"; exit 1 ;;
esac
EOF
chmod 755 /usr/local/bin/zhyldyzy

echo
echo "════════════════════════════════════════════════════════════"
echo " Готово.  API:  https://${API_HOST}"
curl -fsS "https://${API_HOST}/api/state" && echo || echo " (https пока не отвечает — см. сообщения certbot выше)"
echo " Управление:   zhyldyzy status | stop | start"
echo " Админ (nginx basic-auth): admin / $(cat "$ADMIN_PW_FILE" 2>/dev/null || echo 'см. '"$ADMIN_PW_FILE")"
echo "════════════════════════════════════════════════════════════"
