import os
import re
import tempfile
import zipfile
from pathlib import Path

from flask import Flask, redirect, render_template_string, request, send_from_directory, url_for

KLASOR = Path(__file__).parent / "uploads"
KLASOR.mkdir(exist_ok=True)
MAX_MB = 500

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_MB * 1024 * 1024

SAYFA = """<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Zip Paylaş</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 600px; margin: 40px auto; padding: 0 16px; }
  form { border: 2px dashed #aaa; border-radius: 8px; padding: 20px; }
  button { padding: 6px 16px; cursor: pointer; }
  li { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid #ddd; }
  ul { list-style: none; padding: 0; }
  a { overflow-wrap: anywhere; }
  small { color: #777; white-space: nowrap; }
  .hata { color: #c00; }
</style>
</head>
<body>
  <h1>Zip Paylaş</h1>
  <form method="post" action="{{ url_for('yukle') }}" enctype="multipart/form-data">
    <input type="file" name="dosya" accept=".zip" required>
    <button>Yükle</button>
  </form>
  {% if hata %}<p class="hata">{{ hata }}</p>{% endif %}
  <h2>Dosyalar</h2>
  <ul>
  {% for ad, boyut in dosyalar %}
    <li><a href="{{ url_for('indir', ad=ad) }}">{{ ad }}</a><small>{{ boyut }}</small></li>
  {% else %}
    <li>Henüz dosya yok.</li>
  {% endfor %}
  </ul>
</body>
</html>"""


def boyut_yaz(b):
    for birim in ("B", "KB", "MB"):
        if b < 1024:
            return f"{b:.0f} {birim}"
        b /= 1024
    return f"{b:.1f} GB"


def sayfa(hata=None):
    yollar = sorted(
        (p for p in KLASOR.glob("*.zip") if not p.name.startswith(".")),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    dosyalar = [(p.name, boyut_yaz(p.stat().st_size)) for p in yollar]
    return render_template_string(SAYFA, dosyalar=dosyalar, hata=hata)


def temiz_ad(ad):
    """Klasör yollarını ve tehlikeli karakterleri atar, Türkçe harfleri korur."""
    ad = ad.replace("\\", "/").split("/")[-1]
    govde = re.sub(r"[^\w .()-]", "_", ad[:-4]).strip(" .")
    return govde[:60] or "dosya"


@app.get("/")
def anasayfa():
    return sayfa()


@app.post("/yukle")
def yukle():
    dosya = request.files.get("dosya")
    if not dosya or not dosya.filename.lower().endswith(".zip"):
        return sayfa("Sadece .zip dosyası yükleyebilirsiniz."), 400

    fd, gecici = tempfile.mkstemp(dir=KLASOR, prefix=".", suffix=".tmp")
    os.close(fd)
    try:
        dosya.save(gecici)
        if not zipfile.is_zipfile(gecici):
            return sayfa("Bu dosya geçerli bir zip değil."), 400
        govde = temiz_ad(dosya.filename)
        ad, n = f"{govde}.zip", 1
        while True:
            try:
                os.link(gecici, KLASOR / ad)  # var olan dosyanın üzerine yazmaz
                break
            except FileExistsError:
                ad, n = f"{govde} ({n}).zip", n + 1
    finally:
        os.remove(gecici)
    return redirect(url_for("anasayfa"))


@app.get("/indir/<ad>")
def indir(ad):
    if ad.startswith(".") or not ad.endswith(".zip"):
        return sayfa("Dosya bulunamadı."), 404
    return send_from_directory(KLASOR, ad, as_attachment=True)


@app.errorhandler(413)
def cok_buyuk(_):
    return sayfa(f"Dosya çok büyük (en fazla {MAX_MB} MB)."), 413


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
