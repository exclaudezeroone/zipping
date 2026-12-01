import { createHash, timingSafeEqual } from "node:crypto";
import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned } from "@vercel/blob/client";

const MAX_BOYUT = 500 * 1024 * 1024;
const YOL = /^zips\/\d{13}\/[\p{L}\p{M}\p{N}_ .()-]{1,100}\.zip$/u;

function sifreDogru(request) {
  const beklenen = process.env.UPLOAD_PASSWORD;
  if (!beklenen) return false; // şifre ayarlanmadıysa kimse yükleyemez
  const ozet = (s) => createHash("sha256").update(s).digest();
  const gelen = decodeURIComponent(request.headers.get("x-sifre") ?? "");
  return timingSafeEqual(ozet(gelen), ozet(beklenen));
}

const yetkisiz = () => Response.json({ error: "Şifre yanlış." }, { status: 401 });

// Tarayıcı, yüklemeye başlamadan önce şifreyi buradan kontrol eder.
export function GET(request) {
  return sifreDogru(request) ? new Response(null, { status: 204 }) : yetkisiz();
}

export async function POST(request) {
  if (!sifreDogru(request)) return yetkisiz();
  try {
    const sonuc = await handleUploadPresigned({
      body: await request.json(),
      request,
      // Yükleme sonrası bildirim kullanmıyoruz; anahtar yoksa da çalışsın.
      webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || "kullanilmiyor",
      getSignedToken: async (pathname) => {
        if (!YOL.test(pathname)) throw new Error("Geçersiz dosya adı.");
        const token = await issueSignedToken({
          pathname,
          operations: ["put"],
          allowedContentTypes: ["application/zip"],
          maximumSizeInBytes: MAX_BOYUT,
          validUntil: Date.now() + 60 * 60 * 1000,
        });
        return { token, urlOptions: { addRandomSuffix: false, allowOverwrite: false } };
      },
    });
    return Response.json(sonuc);
  } catch (hata) {
    console.error(hata);
    return Response.json({ error: "Yükleme başlatılamadı." }, { status: 400 });
  }
}
