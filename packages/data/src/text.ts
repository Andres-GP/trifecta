/**
 * Supersociedades' open data stores accented letters as U+FFFD
 * ("Fabricaci\uFFFDn de art\uFFFDculos"). The lost letter is recovered from
 * the word: suffix rules cover most of it, a word list covers the rest.
 */

const WORDS = new Map<string, string>([
  ["acad\uFFFDmica", "académica"],
  ["agr\uFFFDcola", "agrícola"],
  ["agr\uFFFDcolas", "agrícolas"],
  ["alcoh\uFFFDlicas", "alcohólicas"],
  ["al\uFFFDmbricas", "alámbricas"],
  ["an\uFFFDlisis", "análisis"],
  ["atl\uFFFDntico", "atlántico"],
  ["az\uFFFDcar", "azúcar"],
  ["a\uFFFDo", "año"],
  ["a\uFFFDos", "años"],
  ["a\uFFFDrea", "aérea"],
  ["a\uFFFDreo", "aéreo"],
  ["a\uFFFDreos", "aéreos"],
  ["bogot\uFFFD", "bogotá"],
  ["bol\uFFFDvar", "bolívar"],
  ["bot\uFFFDnicos", "botánicos"],
  ["boyac\uFFFD", "boyacá"],
  ["b\uFFFDsica", "básica"],
  ["b\uFFFDsicas", "básicas"],
  ["b\uFFFDsicos", "básicos"],
  ["caf\uFFFD", "café"],
  ["caol\uFFFDn", "caolín"],
  ["ca\uFFFDa", "caña"],
  ["celul\uFFFDsicas", "celulósicas"],
  ["cer\uFFFDmica", "cerámica"],
  ["ch\uFFFDa", "chía"],
  ["cient\uFFFDficas", "científicas"],
  ["cinematogr\uFFFDficas", "cinematográficas"],
  ["cl\uFFFDnicas", "clínicas"],
  ["crust\uFFFDceos", "crustáceos"],
  ["c\uFFFDcuta", "cúcuta"],
  ["c\uFFFDrdoba", "córdoba"],
  ["c\uFFFDrnicos", "cárnicos"],
  ["cúcuta", "cúcuta"],
  ["da\uFFFDos", "daños"],
  ["dem\uFFFDs", "demás"],
  ["dep\uFFFDsito", "depósito"],
  ["dep\uFFFDsitos", "depósitos"],
  ["dise\uFFFDo", "diseño"],
  ["econ\uFFFDmica", "económica"],
  ["electr\uFFFDnico", "electrónico"],
  ["electr\uFFFDnicos", "electrónicos"],
  ["ense\uFFFDanza", "enseñanza"],
  ["espa\uFFFDa", "españa"],
  ["farin\uFFFDceos", "farináceos"],
  ["fotogr\uFFFDfico", "fotográfico"],
  ["f\uFFFDnebres", "fúnebres"],
  ["f\uFFFDrreo", "férreo"],
  ["guain\uFFFDa", "guainía"],
  ["hist\uFFFDricos", "históricos"],
  ["ibagu\uFFFD", "ibagué"],
  ["inal\uFFFDmbricas", "inalámbricas"],
  ["inorg\uFFFDnicos", "inorgánicos"],
  ["jur\uFFFDdicas", "jurídicas"],
  ["l\uFFFDcteos", "lácteos"],
  ["l\uFFFDquidos", "líquidos"],
  ["mar\uFFFDtima", "marítima"],
  ["mar\uFFFDtimo", "marítimo"],
  ["medell\uFFFDn", "medellín"],
  ["metal\uFFFDferos", "metalíferos"],
  ["met\uFFFDlicos", "metálicos"],
  ["monter\uFFFDa", "montería"],
  ["m\uFFFDdica", "médica"],
  ["m\uFFFDdico", "médico"],
  ["m\uFFFDdicos", "médicos"],
  ["m\uFFFDquinas", "máquinas"],
  ["m\uFFFDsica", "música"],
  ["m\uFFFDviles", "móviles"],
  ["m\uFFFDxico", "méxico"],
  ["nari\uFFFDo", "nariño"],
  ["n\uFFFDquel", "níquel"],
  ["odontol\uFFFDgica", "odontológica"],
  ["odontol\uFFFDgicos", "odontológicos"],
  ["perif\uFFFDrico", "periférico"],
  ["perif\uFFFDricos", "periféricos"],
  ["peri\uFFFDdicas", "periódicas"],
  ["peri\uFFFDdicos", "periódicos"],
  ["per\uFFFD", "perú"],
  ["petr\uFFFDleo", "petróleo"],
  ["pl\uFFFDtano", "plátano"],
  ["popay\uFFFDn", "popayán"],
  ["pr\uFFFDctica", "práctica"],
  ["p\uFFFDblica", "pública"],
  ["p\uFFFDblico", "público"],
  ["quind\uFFFDo", "quindío"],
  ["qu\uFFFDmicas", "químicas"],
  ["qu\uFFFDmicos", "químicos"],
  ["ra\uFFFDces", "raíces"],
  ["r\uFFFDgimen", "régimen"],
  ["suced\uFFFDneos", "sucedáneos"],
  ["s\uFFFDlidos", "sólidos"],
  ["tecnol\uFFFDgica", "tecnológica"],
  ["tecnol\uFFFDgicas", "tecnológicas"],
  ["te\uFFFDido", "teñido"],
  ["trav\uFFFDs", "través"],
  ["tub\uFFFDrculos", "tubérculos"],
  ["t\uFFFDcnica", "técnica"],
  ["t\uFFFDcnicas", "técnicas"],
  ["t\uFFFDcnicos", "técnicos"],
  ["urab\uFFFD", "urabá"],
  ["vaup\uFFFDs", "vaupés"],
  ["v\uFFFDlvulas", "válvulas"],
  ["v\uFFFDveres", "víveres"],
  ["zool\uFFFDgicos", "zoológicos"],
  ["\uFFFDptica", "óptica"],
  ["\uFFFDptico", "óptico"],
  ["\uFFFDpticos", "ópticos"],
]);

const RULES: readonly [RegExp, string][] = [
  [/compa\uFFFD\uFFFDa/gi, "compañía"],
  [/i\uFFFDn\b/g, "ión"],
  [/\uFFFDn\b/g, "ón"],
  [/\uFFFDas\b/g, "ías"],
  [/\uFFFDa\b/g, "ía"],
  [/\uFFFDcul/g, "ícul"],
  [/\uFFFDctric/g, "éctric"],
  [/\uFFFDu/g, "éu"],
  [/\uFFFDstic/g, "ástic"],
  [/\uFFFDtic/g, "átic"],
];

function matchCase(original: string, fixed: string): string {
  if (original === original.toUpperCase() && /[A-Z]/.test(original)) return fixed.toUpperCase();
  if (original[0] && original[0] === original[0].toUpperCase() && /[A-Z]/.test(original[0]))
    return (fixed[0] ?? "").toUpperCase() + fixed.slice(1);
  return fixed;
}

/** Restore accents lost to U+FFFD. Unknown words keep a neutral dot, never a wrong letter. */
export function repair(text: string): string {
  if (!text.includes("\uFFFD")) return text;
  const out = text.replace(/[\p{L}\uFFFD]*\uFFFD[\p{L}\uFFFD]*/gu, (word) => {
    const lower = word.toLowerCase();
    const known = WORDS.get(lower);
    if (known) return matchCase(word, known);
    let fixed = lower;
    for (const [pattern, replacement] of RULES) fixed = fixed.replace(pattern, replacement);
    return matchCase(word, fixed);
  });
  return out.replace(/\uFFFD/g, "·");
}

/** Lowercase, no accents, no punctuation: for matching, never for display. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\uFFFD/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
