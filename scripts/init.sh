#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
select_mode "${1:-demo}"
if [[ $# -gt 0 ]]; then shift; fi
[[ ! -L "$envfile" ]] || die "Unexpected symlink"
if [[ -e "$envfile" ]]; then echo "Kept $envfile"; exit 0; fi
docker info >/dev/null 2>&1 || die 'Start Docker first'
version=$(docker compose version --short)
[[ $version =~ ^v?([0-9]+)\.([0-9]+) ]] || die 'Need Compose 2.24+'
(( BASH_REMATCH[1]>2 || (BASH_REMATCH[1]==2 && BASH_REMATCH[2]>=24) )) || die 'Need Compose 2.24+'
random(){ openssl rand -hex 32; }
command -v openssl >/dev/null || die 'Install OpenSSL first'
free(){ if (echo >/dev/tcp/127.0.0.1/"$1") 2>/dev/null; then die "Port $1 is in use"; fi; }
port=18766; username=123; password=123
gid=33
case "$mode" in
  production)
    [[ ${1:-} == --origin && ${2:-} =~ ^https://[a-z0-9.-]+(:[0-9]+)?$ ]] || die 'Use --origin https://returns.example.com'
    origin=$2; shift 2
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --username) username=$2; shift 2;;
        --gid) gid=$2; shift 2;;
        *) die "Unknown option";;
      esac
    done
    [[ $username =~ ^[A-Za-z0-9_.-]{1,128}$ && $gid =~ ^[0-9]+$ ]] || die 'Invalid ADMIN_USERNAME or SOCKET_GID'
    read -rs -p "ADMIN_PASSWORD (16+ characters; Enter generates one): " password
    echo
    if [[ -z $password ]]; then password=$(random)
    else
      read -rs -p "Repeat ADMIN_PASSWORD: " again; echo
      [[ $again == "$password" ]] || die 'Mismatch'
    fi
    [[ ${#password} -ge 16 && ${#password} -le 1024 && $password =~ ^[a-zA-Z0-9_.,:@%+=!?/-]+$ ]] || die 'Invalid ADMIN_PASSWORD; use letters, digits or _.,:@%+=!?/-'
    if printf %s "$password" | grep -Eiq 'example|change.?me|placeholder|password|^123456|^(.)\1+$';then die 'Invalid ADMIN_PASSWORD';fi
    ;;
  *)
    if [[ $mode == development ]];then port=18767; free 15432;fi
    if [[ ${1:-} == --port ]];then port=$2;fi
    [[ $port =~ ^[1-9][0-9]{3,4}$ ]] && ((port<65536)) || die 'Invalid APP_PORT'
    free "$port"; origin=http://localhost:$port;;
esac
for path in run private backups; do
  [[ ! -L $path ]] || die 'Refusing symlink for runtime directory'
done
mkdir -p run private backups
pg=$(random); pgroot=$(random); appsecret=$(random); cardkey=$(random)
temp=$(mktemp "./.env.tmp.XXXXXX")
trap 'rm -f "$temp"' EXIT
cat >"$temp" <<CONF
APP_MODE=$mode
APP_VERSION=1.0.0
APP_ORIGIN=$origin
APP_PORT=$port
ADMIN_USERNAME=$username
ADMIN_PASSWORD=$password
POSTGRES_DB=return_address
POSTGRES_USER=return_app
PG_PASSWORD=$pg
PG_ROOT_PASSWORD=$pgroot
APP_SECRET=$appsecret
CARD_ENCRYPTION_KEY=$cardkey
APP_IMAGE=return-address-card-$mode:1.0.0
TZ=Asia/Shanghai
STATIC_DIR=web/dist
CONF
if [[ $mode == development ]]; then
  echo "DATABASE_URL=postgresql://return_app:$pg@127.0.0.1:15432/return_address" >>"$temp"
elif [[ $mode == production ]]; then
  printf 'SOCKET_PATH=/run/rac/app.sock\nSOCKET_GID=%s\n' "$gid" >>"$temp"
fi
if [[ ! -e private/$mode.key ]];then (set -C; random >"private/$mode.key"); fi
ln "$temp" "$envfile"
echo "Created $envfile (0600). Save the config and private/$mode.key separately."
