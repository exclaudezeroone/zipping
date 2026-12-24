#!/usr/bin/env bash
# Çalışınca siteyi açar; pencere kapatılınca siteyi kapatır.
# "./site.sh kapat" yalnızca kapatır.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
ADRES="https://zipping-khaki.vercel.app/"
SURE_SAAT=12   # pencere kapanamazsa (elektrik kesintisi vb.) site bu süre sonunda kendiliğinden kapanır

hata() { zenity --error --no-markup --width=420 --title="Zipping" --text="$1" 2>/dev/null; echo "$1" >&2; }

# $1: middleware.js'e yazılacak bitiş zamanı, $2: commit mesajı
yayinla() {
  git pull --rebase --autostash --quiet || return 1
  sed -i "s/^const ACIK_BITIS = .*;$/const ACIK_BITIS = $1;/" middleware.js || return 1
  if ! git diff --quiet HEAD -- middleware.js; then
    git commit --quiet -m "$2" -- middleware.js || return 1
  fi
  timeout 60 git push --quiet
}

# Vercel son commit'i yayınlayana ve site beklenen HTTP kodunu ($1) verene kadar bekler.
# Yalnız koda bakmak yetmez: eski sürüm de bir süre aynı kodu verebilir.
bekle() {
  local sha
  sha=$(git rev-parse HEAD)
  for _ in $(seq 60); do
    [ "$(gh api "repos/{owner}/{repo}/commits/$sha/status" -q .state 2>/dev/null)" = success ] &&
      [ "$(curl -s -o /dev/null -m 10 -w '%{http_code}' "$ADRES")" = "$1" ] && return 0
    sleep 3
  done
  return 1
}

pencereli_bekle() {
  bekle "$1" &
  local is=$!
  zenity --progress --pulsate --auto-close --no-cancel --title="Zipping" --text="$2" \
    < <(while kill -0 "$is" 2>/dev/null; do sleep 1; done; echo 100) 2>/dev/null
  wait "$is"
}

kapat() {
  if yayinla 0 "Siteyi kapat" && pencereli_bekle 503 "Site kapatılıyor..."; then
    notify-send "Zipping" "Site kapandı." 2>/dev/null
  else
    hata "DİKKAT: Site kapatılamadı, hâlâ açık olabilir. İnterneti kontrol edip kısayola tekrar çift tıklayın ve pencereyi kapatın."
    return 1
  fi
}

exec 9>".git/site.lock"
flock -n 9 || { hata "Zipping zaten çalışıyor."; exit 1; }

[ "$1" = "kapat" ] && { kapat; exit; }

# Buradan sonra nasıl çıkılırsa çıkılsın site kapatılır.
trap 'kill "$pencere" 2>/dev/null; kapat' EXIT
trap 'exit 1' HUP INT TERM

yayinla "$(( ($(date +%s) + SURE_SAAT * 3600) * 1000 ))" "Siteyi aç" || { hata "Site açılamadı. İnternet bağlantısını kontrol edin."; exit 1; }
pencereli_bekle 200 "Site açılıyor, Vercel yayınlıyor..." || { hata "Site 3 dakikada açılmadı. Vercel panelini kontrol edin."; exit 1; }
xdg-open "$ADRES" >/dev/null 2>&1 9>&- &

zenity --info --width=420 --title="Zipping açık" --ok-label="Siteyi kapat" \
  --text="Site yayında:\n$ADRES\n\nBu pencereyi kapattığınızda site yayından kalkar.\nEn geç $SURE_SAAT saat sonra kendiliğinden kapanır." 2>/dev/null 9>&- &
pencere=$!
wait "$pencere"
