// site.sh bu satırı değiştirir: 0 = kapalı, aksi halde sitenin kapanacağı an (ms).
const ACIK_BITIS = 1798195264000;

export default function middleware() {
  if (Date.now() < ACIK_BITIS) return;
  return new Response("Site şu an kapalı.", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
