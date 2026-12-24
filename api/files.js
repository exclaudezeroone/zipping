import { list } from "@vercel/blob";
import { baslikDogru, RED } from "../lib/kontrol.js";

export async function GET(request) {
  try {
    if (!baslikDogru(request)) return RED();
    const { blobs } = await list({ prefix: "zips/", limit: 1000 });
    const dosyalar = blobs
      .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
      .map((b) => ({ ad: b.pathname.split("/").pop(), yol: b.pathname, boyut: b.size, tarih: b.uploadedAt }));
    // Şifreli içerik: hiçbir yerde önbelleğe alınmaz.
    return Response.json(dosyalar, { headers: { "cache-control": "no-store" } });
  } catch (hata) {
    console.error(hata);
    return Response.json({ error: "Depolama bağlantısı kurulamadı." }, { status: 500 });
  }
}
