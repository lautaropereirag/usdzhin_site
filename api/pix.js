// Cotizaciones Pix de ComparaPix, pedidas del lado del servidor.
//
// Su API es publica pero solo acepta browsers de su propio dominio: a cualquier
// otro Origin le responde 403. Por eso el front le pega a /api/pix y no directo.
const UPSTREAM = "https://api.comparapix.ar/quotes";

export default async function handler(req, res) {
  try {
    const upstream = await fetch(UPSTREAM, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
    const body = await upstream.text();

    // ComparaPix refresca cada ~5 min. Se cachea eso mismo en el CDN de Vercel:
    // asi el poll de 60 s de cada pestaña abierta no se traslada a una API
    // gratuita de un tercero.
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=600");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.status(200).send(body);
  } catch (err) {
    console.error("pix upstream:", err);
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: "pix_upstream_unavailable" });
  }
}
