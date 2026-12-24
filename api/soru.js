import { SORU } from "../kapi.js";

export function GET() {
  return Response.json({ soru: SORU }, { headers: { "cache-control": "no-store" } });
}
