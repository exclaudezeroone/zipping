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

function satir({ ad, boyut, url, tarih }) {
  const li = document.createElement("li");
  const bilgi = document.createElement("div");
  const isim = document.createElement("b");
  isim.textContent = ad;
  const small = document.createElement("small");
  const gun = new Date(tarih).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
  small.textContent = `${boyutYaz(boyut)} · ${gun}`;
  bilgi.append(isim, small);
  const a = document.createElement("a");
  a.href = url;
  a.textContent = "İndir";
  li.append(bilgi, a);
  return li;
}

async function listele() {
  try {
    const cevap = await fetch("/api/files");
    if (!cevap.ok) throw new Error();
    const dosyalar = await cevap.json();
    $("liste").replaceChildren(...dosyalar.map(satir));
    $("bos").textContent = dosyalar.length ? "" : "Henüz dosya yok.";
  } catch {
    $("bos").textContent = "Dosya listesi alınamadı.";
  }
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
    const blob = await uploadPresigned(`zips/${Date.now()}/${ad}`, dosya, {
      access: "public",
      handleUploadUrl: "/api/upload",
      contentType: "application/zip",
      multipart: dosya.size > 20 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => {
        $("cubuk").value = percentage;
        durum(`Yükleniyor... %${Math.round(percentage)}`);
      },
    });
    // Liste önbellekte olabilir, yeni dosyayı hemen ekle.
    $("liste").prepend(satir({ ad, boyut: dosya.size, url: blob.downloadUrl, tarih: Date.now() }));
    $("bos").textContent = "";
    $("dosya").value = "";
    secileniYaz();
    durum("Yüklendi. Başkalarının listesinde bir dakika içinde görünür.");
  } catch (hata) {
    console.error(hata);
    durum("Yükleme başarısız oldu.", true);
  } finally {
    $("dugme").disabled = false;
    $("cubuk").hidden = true;
  }
});

listele();
