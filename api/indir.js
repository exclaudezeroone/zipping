import { issueSignedToken, presignUrl } from "@vercel/blob";
import { baslikDogru, RED } from "../lib/kontrol.js";

export async function GET(request) {
  try {
    if (!baslikDogru(request)) return RED();
    const pathname = new URL(request.url).searchParams.get("yol") ?? "";
    if (!pathname.startsWith("zips/")) return Response.json({ error: "Geçersiz dosya." }, { status: 400 });
    // Bağlantı yalnız bu dosya için ve 5 dakika geçerlidir.
    const validUntil = Date.now() + 5 * 60 * 1000;
    const token = await issueSignedToken({ pathname, operations: ["get"], validUntil });
    const { presignedUrl } = await presignUrl(token, { operation: "get", pathname, access: "private" });
    return Response.json({ url: presignedUrl }, { headers: { "cache-control": "no-store" } });
  } catch (hata) {
    console.error(hata);
    return Response.json({ error: "İndirme bağlantısı üretilemedi." }, { status: 500 });
  }
}
