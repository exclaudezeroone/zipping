import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned } from "@vercel/blob/client";
import { cevapDogru } from "../lib/kontrol.js";

const MAX_BOYUT = 500 * 1024 * 1024;
const YOL = /^zips\/\d{13}\/[\p{L}\p{M}\p{N}_ .()-]{1,100}\.zip$/u;

export async function POST(request) {
  try {
    const sonuc = await handleUploadPresigned({
      body: await request.json(),
      request,
      // Yükleme sonrası bildirim kullanmıyoruz; anahtar yoksa da çalışsın.
      webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || "kullanilmiyor",
      getSignedToken: async (pathname, cevap) => {
        if (!cevapDogru(cevap)) throw new Error("Cevap yanlış.");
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
