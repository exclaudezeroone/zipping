#!/usr/bin/env bash
# Çalışınca siteyi açar; pencere kapatılınca siteyi kapatır.
# "./site.sh kapat" yalnızca kapatır. "./site.sh soru" soruyu ve cevabı değiştirir.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
PATH="$HOME/.local/bin:$PATH"   # masaüstünden açılınca gh burada bulunsun
ADRES="https://zipping-khaki.vercel.app/"
AYAR="$HOME/.config/zipping/ayar.json"   # soru, cevap ve anahtar yalnız bu bilgisayarda
SURE_SAAT=12   # pencere kapanamazsa (elektrik kesintisi vb.) site bu süre sonunda kendiliğinden kapanır

hata() { zenity --error --no-markup --width=420 --title="Zipping" --text="$1" 2>/dev/null; echo "$1" >&2; }

# Soru ve cevabı sorup AYAR dosyasına yazar. Anahtar ilk seferde üretilir.
ayarla() {
  local soru cevap yeni=
  [ -f "$AYAR" ] || yeni=1
  soru=$(zenity --entry --width=420 --title="Zipping" --text="İndirmeden önce sorulacak soru:" 2>/dev/null) || return 1
  cevap=$(zenity --entry --hide-text --width=420 --title="Zipping" --text="Cevabı (en az 12 karakter, tahmin edilemez olsun):" 2>/dev/null) || return 1
  [ -n "$soru" ] && [ "${#cevap}" -ge 12 ] || { hata "Soru boş olamaz, cevap en az 12 karakter olmalı."; return 1; }
  mkdir -p "$(dirname "$AYAR")" && chmod 700 "$(dirname "$AYAR")" || return 1
  SORU="$soru" CEVAP="$cevap" node -e '
    const fs = require("node:fs"), yol = process.argv[1];
    const eski = fs.existsSync(yol) ? JSON.parse(fs.readFileSync(yol)) : {};
    const anahtar = eski.anahtar ?? require("node:crypto").randomBytes(32).toString("hex");
    fs.writeFileSync(yol, JSON.stringify({ soru: process.env.SORU, cevap: process.env.CEVAP, anahtar }), { mode: 0o600 });
  ' "$AYAR" || return 1
  [ -n "$yeni" ] || return 0
  local anahtar
  anahtar=$(ayar anahtar)
  zenity --info --no-markup --width=520 --title="Vercel'e eklenecek anahtar" \
    --text="Vercel → proje → Settings → Environment Variables:\n\nAd: ONAY_ANAHTARI\nDeğer: $anahtar\n\nBunu bir kez yapmanız yeterli. Kimseyle paylaşmayın." 2>/dev/null
  return 0
}

ayar() { node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1]))[process.argv[2]]' "$AYAR" "$1"; }

# Sorunun metnini ve cevabın parmak izini kapi.js'e yazar.
kapi_yaz() {
  node --input-type=module -e '
    import fs from "node:fs";
    import { ozetle } from "./lib/ozet.js";
    const { soru, cevap, anahtar } = JSON.parse(fs.readFileSync(process.argv[1]));
    fs.writeFileSync("kapi.js", `// site.sh tarafından yazılır. Cevabın kendisi burada DEĞİLDİR.\nexport const SORU = ${JSON.stringify(soru)};\nexport const OZET = "${ozetle(cevap, anahtar)}";\n`);
  ' "$AYAR"
}

# Açılan sitenin cevabı kabul ettiğini doğrular. HTTP kodunu yazar.
dene() {
  local baslik
  baslik=$(node -p 'encodeURIComponent(JSON.parse(require("node:fs").readFileSync(process.argv[1])).cevap)' "$AYAR")
  curl -s -o /dev/null -m 20 -w '%{http_code}' -H @- "${ADRES}api/files" <<<"x-cevap: $baslik"
}

# $1: middleware.js'e yazılacak bitiş zamanı, $2: commit mesajı
yayinla() {
  git pull --rebase --autostash --quiet || return 1
  sed -i "s/^const ACIK_BITIS = .*;$/const ACIK_BITIS = $1;/" middleware.js || return 1
  if ! git diff --quiet HEAD -- middleware.js kapi.js; then
    git commit --quiet -m "$2" -- middleware.js kapi.js || return 1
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

[ "$1" = "soru" ] && { ayarla; exit; }
grep -qs '"soru"' "$AYAR" || ayarla || exit 1

# Buradan sonra nasıl çıkılırsa çıkılsın site kapatılır.
trap 'kill "$pencere" 2>/dev/null; kapat' EXIT
trap 'exit 1' HUP INT TERM

kapi_yaz || { hata "Soru dosyası yazılamadı."; exit 1; }
yayinla "$(( ($(date +%s) + SURE_SAAT * 3600) * 1000 ))" "Siteyi aç" || { hata "Site açılamadı. İnternet bağlantısını kontrol edin."; exit 1; }
pencereli_bekle 200 "Site açılıyor, Vercel yayınlıyor..." || { hata "Site 3 dakikada açılmadı. Vercel panelini kontrol edin."; exit 1; }
case "$(dene)" in
  200) ;;
  401) hata "Site cevabı kabul etmiyor: Vercel'deki ONAY_ANAHTARI bu bilgisayardakiyle aynı değil. Anahtarı görmek için: $AYAR"; exit 1 ;;
  *) hata "Site açıldı ama dosyalar okunamıyor. Vercel'de ONAY_ANAHTARI ve özel (private) Blob deposu ayarlı mı kontrol edin."; exit 1 ;;
esac
xdg-open "$ADRES" >/dev/null 2>&1 9>&- &

zenity --info --width=420 --title="Zipping açık" --ok-label="Siteyi kapat" \
  --text="Site yayında:\n$ADRES\n\nBu pencereyi kapattığınızda site yayından kalkar.\nEn geç $SURE_SAAT saat sonra kendiliğinden kapanır." 2>/dev/null 9>&- &
pencere=$!
wait "$pencere"
