import { createHmac, timingSafeEqual } from "node:crypto";

// Cevabın gizli anahtarla parmak izi. Anahtar olmadan parmak izinden cevap denenemez,
// bu yüzden herkese açık repoda durabilir.
export function ozetle(cevap, anahtar) {
  const duz = cevap.normalize("NFC").trim().toLocaleLowerCase("tr");
  return createHmac("sha256", anahtar).update(duz).digest("hex");
}

export function esitMi(a, b) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
