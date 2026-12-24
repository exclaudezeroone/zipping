import { OZET } from "../kapi.js";
import { esitMi, ozetle } from "./ozet.js";

export function cevapDogru(cevap) {
  const anahtar = process.env.ONAY_ANAHTARI;
  if (!anahtar) throw new Error("ONAY_ANAHTARI tanımlı değil.");
  return typeof cevap === "string" && esitMi(ozetle(cevap, anahtar), OZET);
}

// Tarayıcı cevabı x-cevap başlığında URL kodlu gönderir.
export function baslikDogru(request) {
  try {
    return cevapDogru(decodeURIComponent(request.headers.get("x-cevap") ?? ""));
  } catch (hata) {
    if (hata instanceof URIError) return false;
    throw hata;
  }
}

export const RED = () => Response.json({ error: "Cevap yanlış." }, { status: 401, headers: { "cache-control": "no-store" } });
