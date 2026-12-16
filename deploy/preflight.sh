#!/usr/bin/env bash
# READ-ONLY server survey. Changes nothing: no installs, no writes, no restarts.
# It prints names, ports and versions only; it never prints passwords, keys or config bodies.
# Run as root (or with sudo) so it can see which program owns each port.
export LC_ALL=C
h() { printf '\n===== %s =====\n' "$1"; }

h "WHO / WHEN"
echo "user: $(id -un)  host: $(hostname)  date: $(date -u +%FT%TZ)"

h "OS / HARDWARE"
grep -E '^(PRETTY_NAME|VERSION_ID)=' /etc/os-release 2>/dev/null
echo "kernel: $(uname -r)  arch: $(uname -m)"
echo "cpu cores: $(nproc)"
free -h 2>/dev/null | sed -n '1,3p'
df -h / /var /opt /home 2>/dev/null | awk '!seen[$0]++'
echo "uptime: $(uptime -p 2>/dev/null)"
echo "load: $(cut -d' ' -f1-3 /proc/loadavg)"

h "PUBLIC IP"
curl -s -m 5 https://api.ipify.org 2>/dev/null || echo "(could not fetch)"; echo

h "LISTENING PORTS (port + program name only)"
ss -tlnpH 2>/dev/null | awk '{print $4"  "$6}' | sed 's/users:((//; s/))//' | sort -u

h "WHAT OWNS 80 / 443 / 22"
for p in 80 443 22; do
  echo "port $p: $(ss -tlnpH "sport = :$p" 2>/dev/null | awk '{print $6}' | sed 's/users:((//; s/))//' | sort -u | tr '\n' ' ')"
done

h "RUNNING SERVICES"
systemctl list-units --type=service --state=running --no-legend 2>/dev/null | awk '{print $1}'

h "WEB SERVERS / PANELS / RUNTIMES (installed or running)"
for s in nginx apache2 httpd caddy lsws openlitespeed traefik haproxy varnish; do
  command -v "$s" >/dev/null 2>&1 && echo "found: $s"
  systemctl is-active --quiet "$s" 2>/dev/null && echo "active: $s"
done
for d in /usr/local/lsws /usr/local/hestia /usr/local/cpanel /usr/local/psa /www/server/panel /usr/local/CyberCP /opt/coolify /data/coolify /etc/easypanel /usr/local/vesta /usr/local/mgr5 /opt/hpanel /usr/local/hpanel; do
  [ -e "$d" ] && echo "panel dir: $d"
done
for c in node pm2 php php-fpm python3 pip3 go ruby java ffmpeg git psql mysql mariadb redis-server; do
  command -v "$c" >/dev/null 2>&1 && echo "found: $c ($("$c" --version 2>&1 | head -1 | cut -c1-60))"
done

h "WEB SITES CONFIGURED (server_name / ServerName / listen lines only)"
if command -v nginx >/dev/null 2>&1; then
  nginx -T 2>/dev/null | grep -E '^\s*(server_name|listen)\s' | sed 's/^\s*//' | sort -u | head -60
fi
if [ -d /etc/apache2 ]; then grep -rhE '^\s*(ServerName|ServerAlias|<VirtualHost)' /etc/apache2/sites-enabled 2>/dev/null | sed 's/^\s*//' | sort -u | head -60; fi
if [ -d /usr/local/lsws/conf ]; then grep -rhE 'vhDomain|member ' /usr/local/lsws/conf/httpd_config.conf 2>/dev/null | head -40; fi

h "DOCKER"
if command -v docker >/dev/null 2>&1; then
  docker --version
  docker compose version 2>/dev/null
  echo "-- containers (name | image | ports | status)"
  docker ps -a --format '{{.Names}} | {{.Image}} | {{.Ports}} | {{.Status}}' 2>/dev/null
  echo "-- networks";  docker network ls --format '{{.Name}} ({{.Driver}})' 2>/dev/null
  echo "-- volumes (count): $(docker volume ls -q 2>/dev/null | wc -l)"
else
  echo "docker: not installed"
fi

h "DATABASES"
for s in postgresql mysql mariadb mongod redis-server redis; do
  systemctl is-active --quiet "$s" 2>/dev/null && echo "active: $s"
done

h "FIREWALL"
(ufw status verbose 2>/dev/null || echo "ufw: not available/inactive") | head -30
echo "iptables rules: $(iptables -S 2>/dev/null | wc -l)  nft tables: $(nft list tables 2>/dev/null | wc -l)"
systemctl is-active fail2ban 2>/dev/null | sed 's/^/fail2ban: /'

h "SSH SETTINGS (effective)"
sshd -T 2>/dev/null | grep -E '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|allowusers|allowgroups) ' || echo "(sshd -T unavailable)"

h "USERS (names only)"
echo "login users:"; awk -F: '$3>=1000 && $7 !~ /(nologin|false)$/ {print "  "$1" (home "$6")"}' /etc/passwd
echo "sudo/admin group members: $(getent group sudo wheel 2>/dev/null | cut -d: -f4 | tr '\n' ' ')"
echo "processes by user:"; ps -eo user= | sort | uniq -c | sort -rn | head -10

h "TOP MEMORY PROCESSES (program names only)"
ps -eo pid,user,%mem,%cpu,comm --sort=-%mem | head -12

h "OUTBOUND REACHABILITY"
for u in https://github.com https://ghcr.io https://registry-1.docker.io/v2/ https://acme-v02.api.letsencrypt.org/directory; do
  printf '%s -> ' "$u"; curl -s -o /dev/null -m 8 -w '%{http_code}\n' "$u" 2>/dev/null || echo "FAILED"
done

h "DNS CHECK FOR THE NEW SITE"
echo "academy.suhanurrahman.com resolves to: $(getent hosts academy.suhanurrahman.com | awk '{print $1}' | tr '\n' ' ')"

h "TIME SYNC"
timedatectl 2>/dev/null | grep -E 'System clock synchronized|NTP service|Time zone'

h "DONE (nothing was changed)"
