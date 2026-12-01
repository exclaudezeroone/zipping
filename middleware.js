// Site kapalı. Tekrar açmak için bu dosyayı silip push edin.
export default function middleware() {
  return new Response("Site şu an kapalı.", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
