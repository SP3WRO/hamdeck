#!/bin/bash
# HamDeck: instalacja na Debianie 12/13 (uruchom jako root z folderu, do którego skopiowałeś HamDeck)
#
#   sudo bash deploy/install.sh hamdeck.czysty.eu SP5ABC [port]
#
# Argumenty:
#   domena  - adres strony
#   znak    - (opcjonalnie) znak, którym mostek loguje się do APRS-IS w trybie tylko-odbiór
#   port    - (opcjonalnie) lokalny port mostka, domyślnie 8073
# Każda osoba odwiedzająca stronę przy pierwszej wizycie sama podaje swój znak i lokator;
# zostają one w jej przeglądarce.
#
# Skrypt instaluje Node.js, zakłada użytkownika "hamdeck", kopiuje pliki do /opt/hamdeck i uruchamia
# usługę "hamdeck". Potem podpina domenę do serwera WWW: jeśli działa już Apache, używa Apache;
# w przeciwnym razie nginx. Na końcu certbot wystawia certyfikat HTTPS.
# Ponowne uruchomienie aktualizuje pliki i ustawienia.
set -euo pipefail

DOMAIN="${1:-}"; CALL="${2:-N0CALL}"; PORT="${3:-8073}"
if [[ -z "$DOMAIN" ]]; then
  echo "Użycie: sudo bash deploy/install.sh <domena> [znak do logowania w APRS-IS] [port, domyślnie 8073]"
  echo "Przykład: sudo bash deploy/install.sh hamdeck.czysty.eu SP5ABC"
  exit 1
fi
[[ $EUID -eq 0 ]] || { echo "Uruchom jako root (sudo)."; exit 1; }
CALL="${CALL^^}"
[[ "$CALL" =~ ^[A-Z0-9]{3,7}(-[0-9]{1,2})?$ ]] || { echo "Znak wygląda na niepoprawny: $CALL"; exit 1; }
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "Domena wygląda na niepoprawną: $DOMAIN"; exit 1; }
[[ "$PORT" =~ ^[0-9]{4,5}$ ]] && (( PORT>=1024 && PORT<=65535 )) || { echo "Port musi być liczbą 1024-65535: $PORT"; exit 1; }

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for f in hamdeck.html aprs-bridge.mjs deploy/hamdeck.service deploy/nginx-hamdeck.conf deploy/apache-hamdeck.conf; do
  [[ -f "$SRC/$f" ]] || { echo "Brak pliku $SRC/$f"; exit 1; }
done

echo "== Pakiety"
apt-get update -q
apt-get install -y -q nodejs certbot curl iproute2
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if (( NODE_MAJOR < 18 )); then echo "Potrzebny Node.js 18 lub nowszy (jest $NODE_MAJOR)."; exit 1; fi

echo "== Pliki w /opt/hamdeck"
id hamdeck >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin hamdeck
install -d -m 755 /opt/hamdeck
install -m 644 "$SRC/hamdeck.html" /opt/hamdeck/hamdeck.html
install -m 644 "$SRC/aprs-bridge.mjs" /opt/hamdeck/aprs-bridge.mjs

echo "== Usługa systemd (APRS-IS jako $CALL, tylko odbiór, port $PORT)"
systemctl stop hamdeck 2>/dev/null || true
# the port must be free: show who holds it instead of failing silently
if ss -Hltn "sport = :$PORT" | grep -q .; then
  echo "Port $PORT jest zajęty przez:"
  ss -Hltnp "sport = :$PORT" | sed 's/^/   /'
  echo "Jeśli to mostek uruchomiony wcześniej ręcznie (node aprs-bridge.mjs), zatrzymaj go:"
  echo "   sudo pkill -f aprs-bridge.mjs"
  echo "albo zainstaluj na innym porcie:"
  echo "   sudo bash deploy/install.sh $DOMAIN $CALL $((PORT+1))"
  exit 1
fi
sed -e "s/--call N0CALL/--call $CALL/" -e "s/--port 8073/--port $PORT/" "$SRC/deploy/hamdeck.service" > /etc/systemd/system/hamdeck.service
systemctl daemon-reload
systemctl enable hamdeck >/dev/null
systemctl restart hamdeck
sleep 2
systemctl is-active --quiet hamdeck || { journalctl -u hamdeck -n 30 --no-pager; echo "Usługa nie wystartowała."; exit 1; }
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" && echo "   mostek odpowiada na 127.0.0.1:$PORT"

# ---------- web server: reuse a running Apache, otherwise nginx ----------
port80_owner() { ss -Hltnp 'sport = :80' | grep -oE 'users:\(\("[^"]+' | head -1 | sed 's/users:(("//'; }

if systemctl is-active --quiet apache2 2>/dev/null; then
  echo "== Apache (już działa na tym serwerze)"
  apt-get install -y -q python3-certbot-apache
  a2enmod -q proxy proxy_http >/dev/null
  sed -e "s/ServerName hamdeck.czysty.eu/ServerName $DOMAIN/" -e "s#http://127.0.0.1:8073/#http://127.0.0.1:$PORT/#g" \
    "$SRC/deploy/apache-hamdeck.conf" > /etc/apache2/sites-available/hamdeck.conf
  a2ensite -q hamdeck >/dev/null
  apachectl configtest
  systemctl reload apache2
  # a leftover nginx from an earlier run would fight Apache for port 80
  if [[ -L /etc/nginx/sites-enabled/hamdeck ]]; then rm -f /etc/nginx/sites-enabled/hamdeck; fi
  CERT_PLUGIN=apache
else
  echo "== nginx"
  OWNER="$(port80_owner || true)"
  if [[ -n "$OWNER" && "$OWNER" != "nginx" ]]; then
    echo "Port 80 zajmuje program \"$OWNER\", więc nginx nie może wystartować:"
    ss -Hltnp 'sport = :80' | sed 's/^/   /'
    echo "Napisz, co to za program, a przygotuję konfigurację dla niego."
    exit 1
  fi
  apt-get install -y -q nginx python3-certbot-nginx
  sed -e "s/server_name hamdeck.czysty.eu;/server_name $DOMAIN;/" -e "s#http://127.0.0.1:8073#http://127.0.0.1:$PORT#" \
    "$SRC/deploy/nginx-hamdeck.conf" > /etc/nginx/sites-available/hamdeck
  ln -sf /etc/nginx/sites-available/hamdeck /etc/nginx/sites-enabled/hamdeck
  nginx -t
  systemctl enable nginx >/dev/null
  if systemctl is-active --quiet nginx; then systemctl reload nginx; else systemctl restart nginx; fi
  systemctl is-active --quiet nginx || { journalctl -u nginx -n 20 --no-pager; echo "nginx nie wystartował."; exit 1; }
  CERT_PLUGIN=nginx
fi

# the domain must already point at this server, otherwise Let's Encrypt cannot verify it
if curl -fsS -o /dev/null -m 10 -H "Host: $DOMAIN" http://127.0.0.1/; then
  echo "   $DOMAIN działa przez HTTP na tym serwerze"
else
  echo "Uwaga: lokalny test http://$DOMAIN nie przeszedł; sprawdź konfigurację serwera WWW."
fi

echo "== Certyfikat HTTPS (certbot zapyta o e-mail i zgodę na warunki Let's Encrypt)"
if [[ -d "/etc/letsencrypt/live/$DOMAIN" ]]; then
  certbot "--$CERT_PLUGIN" -d "$DOMAIN" --redirect --reinstall -n || true
else
  certbot "--$CERT_PLUGIN" -d "$DOMAIN" --redirect
fi

echo
echo "Gotowe: https://$DOMAIN"
echo "Logi:       journalctl -u hamdeck -f"
echo "Restart:    systemctl restart hamdeck"
