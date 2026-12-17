/**
 * Nicenames do WordPress que não coincidem com o slug atual do colunista.
 * Quem não tem perfil no portal vai para a lista, em vez de uma página 404.
 */
export const legacyAuthorPaths: Record<string, string> = {
  "edvancir-jose-fernandes": "/colunistas/edy-fernandes",
  "alexandre-pinto-siqueira": "/colunistas/alexandre-siqueira",
  "ajoia-brasil": "/colunistas/redacao",
  "super-admin": "/colunistas/redacao",
  "walter-felix-cardoso-junior": "/colunistas/walter-felix",
  "neimar-fernandes-lopes": "/colunistas/neimar-fernandes",
  "adriana-garcia-silva-dos-santos": "/colunistas/adriana-garcia",
  "cesar-wagner-maia-martins": "/colunistas/cesar-wagner",
  "marcia-cristina-ferreira-casali-de-araujo": "/colunistas/marcia-casali",
  "leandro-peters-heringer": "/colunistas/leandro-heringer",
  "eduardo-bastos-moreira-lima": "/colunistas/eduardo-bastos",
  "daniel-ataide-da-silva": "/colunistas/dan-berg",
  "luiz-gustavo-dos-santos-chrispino": "/colunistas/luiz-gustavo-chrispino",
  "silvia-maria-faga-fernandes": "/colunistas/silvia-faga",
  "mario-caetano-de-souza": "/colunistas/mario-plaka",
  "rogerio-aguiar-domingues": "/colunistas/rogerio-aguiar",
  "raimundo-pereira-cunha": "/colunistas/ray-cunha",
  "jorge-da-silva-bessa": "/colunistas/jorge-bessa",
  "ana-paula-rocha-teixeira": "/colunistas/ana-paula-rocha",
  "cristina-reis-graeml": "/colunistas/cristina-graeml",
  "jussara-aparecida-ribeiro": "/colunistas/jussara-ribeiro",
  "mauro-santana-goncalves": "/colunistas/mauro-but",
  "jose-roberto-santana-lima": "/colunistas/roberto-santana",
  "antonio-willian-saliba": "/colunistas/willian-saliba",
  "david-areias-vianna": "/colunistas/david-vianna",
  "jose-carlos-bortoloti": "/colunistas/profe-borto",
  "walter-paraiso-ribeiro-de-navarro-filho": "/colunistas/walter-navarro",
  "rafael-lorenzo-madeira-barretti": "/colunistas/rafael-barretti",
  "maria-rosa-moreira-pires": "/colunistas/maria-rosa-pires",
  "renata-marques-da-silva": "/colunistas/renata-marques",
  "zartha-vivianne-fraga-caetano": "/colunistas/zartha-griffin",
  "gabriel-pereira-da-costa": "/colunistas/gabriel-costa",
  "antonio-fernando-pinheiro-pedro": "/colunistas/fernando-pinheiro-pedro",
  "marcos-jose-pereira": "/colunistas/marcos-vanucci",
  "rita-de-cassia-neves-mundim": "/colunistas/rita-mundim",
  "celso-dias-neves": "/colunistas/celso-dias",
  "vitor-bizarro-fraga": "/colunistas/vitor-bizarro",
  "jessica-jaconetti-ydi": "/colunistas",
  "herminio-sergio-naddeo": "/colunistas",
  "iara-gomes-ballardin": "/colunistas",
  "maynard-marques-de-santa-rosa": "/colunistas",
  "david-agape-campos": "/colunistas",
};

export function legacyAuthorPath(slug: string) {
  return legacyAuthorPaths[slug] || (slug ? `/colunistas/${slug}` : "/colunistas");
}

/** Parâmetros do WordPress que criavam URL duplicada. `page` fica, é a paginação atual. */
const LEGACY_QUERY_KEYS = new Set([
  "wptouch_shortcode",
  "wptouch_switch",
  "replytocom",
  "author",
  "p",
  "page_id",
  "s",
]);

export function stripLegacyQuery(search: string) {
  if (!search || search === "?") return "";
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  let changed = false;
  for (const key of [...params.keys()]) {
    if (LEGACY_QUERY_KEYS.has(key)) {
      params.delete(key);
      changed = true;
    }
  }
  if (!changed) return search.startsWith("?") ? search : `?${search}`;
  const next = params.toString();
  return next ? `?${next}` : "";
}
