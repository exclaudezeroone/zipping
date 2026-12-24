import { list } from "@vercel/blob";

export async function GET() {
  try {
    const { blobs } = await list({ prefix: "zips/", limit: 1000 });
    const dosyalar = blobs
      .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
      .map((b) => ({ ad: b.pathname.split("/").pop(), boyut: b.size, url: b.downloadUrl, tarih: b.uploadedAt }));
    // Listeleme kotadan düştüğü için sonuç 60 saniye önbellekte tutulur.
    return Response.json(dosyalar, { headers: { "Vercel-CDN-Cache-Control": "s-maxage=60" } });
  } catch (hata) {
    console.error(hata);
    return Response.json({ error: "Depolama bağlantısı kurulamadı." }, { status: 500 });
  }
}
