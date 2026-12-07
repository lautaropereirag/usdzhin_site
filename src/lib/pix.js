// Adapta la respuesta de ComparaPix (un objeto con una clave por proveedor) a
// la lista que ya consume el resto del sitio.
//
// El `buy` de BRLARS es cuantos pesos sale un real pagando por Pix con ese
// proveedor: el mismo sentido que el `ask` de comparadolar, menor es mejor.

const SYMBOL = "BRLARS";

// La API no manda el nombre para mostrar. La mayoria sale bien del slug; aca
// van solo los que no.
const PRETTY_NAMES = {
  arq: "ARQ",
  astropay: "AstroPay",
  cocos: "Pix Cocos",
  p2pme: "P2P.me",
  satoshitango: "Satoshi Tango",
  uala: "Ualá",
  "yodl-pay": "Yodl",
  "banco-icbc": "ICBC",
  "banco-nacion": "Banco Nación",
  "real-tarjeta": "Tarjeta",
  "real-tarjeta-mep": "Tarjeta con dólar MEP",
};

const prettyNameFor = (slug, provider) =>
  provider.name ??
  PRETTY_NAMES[slug] ??
  slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

export const adaptPixQuotes = (payload) => {
  if (!payload || typeof payload !== "object") return [];

  return Object.entries(payload)
    .map(([slug, provider]) => {
      const quote = provider?.quotes?.find((item) => item.symbol === SYMBOL);
      // Una cotizacion que la propia fuente marca como vencida no puede ganar
      // el podio: se deja afuera en vez de mostrarla con una advertencia.
      if (!quote || !(quote.buy > 0) || provider.stale) return null;

      return {
        slug,
        prettyName: prettyNameFor(slug, provider),
        logo: provider.logo,
        url: provider.url,
        ask: quote.buy,
        // Pagar con Pix tiene una sola punta. El `sell` que traen algunos
        // exchanges no le sirve a quien viaja, asi que no hay venta ni spread.
        bid: 0,
        hasFees: Boolean(provider.hasFees),
        // Las filas que no son Pix (pagar con tarjeta) no compiten: son la vara
        // contra la que se mide el mejor Pix.
        isReference: !provider.isPix,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.ask - b.ask);
};
