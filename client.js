import { uploadPresigned } from "@vercel/blob/client";

const MAX_BOYUT = 500 * 1024 * 1024;
const $ = (id) => document.getElementById(id);

function boyutYaz(b) {
  for (const birim of ["B", "KB", "MB"]) {
    if (b < 1024) return `${Math.round(b)} ${birim}`;
    b /= 1024;
  }
  return `${b.toFixed(1)} GB`;
}

let cevap = sessionStorage.getItem("cevap") ?? "";

// Doğru cevap olmadan sunucu hiçbir şey vermez.
async function iste(yol) {
  const yanit = await fetch(yol, { headers: { "x-cevap": encodeURIComponent(cevap) } });
  if (!yanit.ok) throw Object.assign(new Error(), { durum: yanit.status });
  return yanit.json();
}

async function indir(yol, dugme) {
  dugme.disabled = true;
  try {
    location.href = (await iste(`/api/indir?yol=${encodeURIComponent(yol)}`)).url;
  } catch {
    $("durum").textContent = "İndirme başlatılamadı.";
    $("durum").className = "hata";
  } finally {
    dugme.disabled = false;
  }
}

function satir({ ad, yol, boyut, tarih }) {
  const li = document.createElement("li");
  const bilgi = document.createElement("div");
  const isim = document.createElement("b");
  isim.textContent = ad;
  const small = document.createElement("small");
  const gun = new Date(tarih).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
  small.textContent = `${boyutYaz(boyut)} · ${gun}`;
  bilgi.append(isim, small);
  const dugme = document.createElement("button");
  dugme.type = "button";
  dugme.textContent = "İndir";
  dugme.addEventListener("click", () => indir(yol, dugme));
  li.append(bilgi, dugme);
  return li;
}

// Cevap doğruysa listeyi gösterir, değilse soru ekranında kalır.
async function listele() {
  try {
    const dosyalar = await iste("/api/files");
    sessionStorage.setItem("cevap", cevap);
    $("kapi").hidden = true;
    $("icerik").hidden = false;
    $("liste").replaceChildren(...dosyalar.map(satir));
    $("bos").textContent = dosyalar.length ? "" : "Henüz dosya yok.";
  } catch (hata) {
    $("kapiDurum").textContent = hata.durum === 401 ? "Cevap yanlış." : "Siteye bağlanılamadı.";
  }
}

$("kapi").addEventListener("submit", async (olay) => {
  olay.preventDefault();
  cevap = $("cevap").value;
  $("kapiDurum").textContent = "Kontrol ediliyor...";
  await listele();
});

async function basla() {
  try {
    $("soru").textContent = (await (await fetch("/api/soru")).json()).soru;
  } catch {
    $("soru").textContent = "Soru alınamadı.";
  }
  if (cevap) await listele();
}

// Zip dosyaları "PK" ile başlar.
async function zipMi(dosya) {
  const [a, b] = new Uint8Array(await dosya.slice(0, 2).arrayBuffer());
  return a === 0x50 && b === 0x4b;
}

const BOS_METIN = $("secilen").textContent;
const secileniYaz = () => { $("secilen").textContent = $("dosya").files[0]?.name ?? BOS_METIN; };
$("dosya").addEventListener("change", secileniYaz);
for (const tur of ["dragenter", "dragover", "dragleave", "drop"]) {
  $("birak").addEventListener(tur, (olay) => {
    olay.preventDefault();
    $("birak").classList.toggle("uzerinde", tur === "dragenter" || tur === "dragover");
    if (tur === "drop" && olay.dataTransfer.files.length && !$("dugme").disabled) {
      $("dosya").files = olay.dataTransfer.files;
      secileniYaz();
    }
  });
}

$("form").addEventListener("submit", async (olay) => {
  olay.preventDefault();
  const dosya = $("dosya").files[0];
  const durum = (metin, hata = false) => {
    $("durum").textContent = metin;
    $("durum").className = hata ? "hata" : "";
  };
  if (!dosya.name.toLowerCase().endsWith(".zip") || !(await zipMi(dosya)))
    return durum("Sadece geçerli .zip dosyası yükleyebilirsiniz.", true);
  if (dosya.size > MAX_BOYUT) return durum("Dosya çok büyük (en fazla 500 MB).", true);

  $("dugme").disabled = true;
  $("cubuk").value = 0;
  $("cubuk").hidden = false;
  try {
    const govde = dosya.name.slice(0, -4).normalize("NFC")
      .replace(/[^\p{L}\p{M}\p{N}_ .()-]/gu, "_").slice(0, 80).trim() || "dosya";
    const ad = `${govde}.zip`;
    durum("Yükleniyor...");
    await uploadPresigned(`zips/${Date.now()}/${ad}`, dosya, {
      access: "private",
      clientPayload: cevap,
      handleUploadUrl: "/api/upload",
      contentType: "application/zip",
      multipart: dosya.size > 20 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => {
        $("cubuk").value = percentage;
        durum(`Yükleniyor... %${Math.round(percentage)}`);
      },
    });
    $("dosya").value = "";
    secileniYaz();
    durum("Yüklendi.");
    await listele();
  } catch (hata) {
    console.error(hata);
    durum("Yükleme başarısız oldu.", true);
  } finally {
    $("dugme").disabled = false;
    $("cubuk").hidden = true;
  }
});

basla();
