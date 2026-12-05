// Medidas caseiras padronizadas (referência IBGE/TBCA – POF 2008-2009).
export type HouseholdMeasure = { label: string; grams: number };

type Rule = { match: RegExp; exclude?: RegExp; measures: HouseholdMeasure[] };

const RULES: Rule[] = [
  { match: /\barroz\b.*cozid|\barroz\b/i, exclude: /\bcru|farinha|biscoito|bolacha/i, measures: [
    { label: "1 colher de sopa cheia", grams: 25 }, { label: "1 escumadeira", grams: 90 }, { label: "1 xícara", grams: 158 } ] },
  { match: /\bfeij[aã]o\b/i, exclude: /\bcru/i, measures: [
    { label: "1 colher de sopa", grams: 17 }, { label: "1 concha média", grams: 130 } ] },
  { match: /\baveia\b/i, measures: [
    { label: "1 colher de sopa", grams: 15 }, { label: "1 xícara", grams: 80 } ] },
  { match: /\bazeite\b|\b[oó]leo\b/i, measures: [
    { label: "1 colher de chá", grams: 4.5 }, { label: "1 colher de sopa", grams: 9 } ] },
  { match: /pasta de amendoim|manteiga de amendoim/i, measures: [
    { label: "1 colher de chá", grams: 7 }, { label: "1 colher de sopa", grams: 15 } ] },
  { match: /\bwhey\b/i, measures: [{ label: "1 scoop", grams: 30 }] },
  { match: /\bovo\b/i, exclude: /\bp[oó]\b|\bclara/i, measures: [{ label: "1 unidade", grams: 50 }] },
  { match: /\bp[aã]o\b.*franc[eê]s|\bp[aã]o\b.*sal\b/i, measures: [{ label: "1 unidade", grams: 50 }] },
  { match: /\bp[aã]o\b.*forma/i, measures: [{ label: "1 fatia", grams: 25 }] },
  { match: /\bbanana\b/i, measures: [{ label: "1 unidade média", grams: 86 }] },
  { match: /\bleite\b/i, exclude: /\bp[oó]\b|condensado|coco/i, measures: [
    { label: "1 copo americano", grams: 165 }, { label: "1 xícara", grams: 240 } ] },
  { match: /\ba[cç][uú]car\b/i, measures: [{ label: "1 colher de chá", grams: 5 }, { label: "1 colher de sopa", grams: 12 }] },
  { match: /\bbatata\b/i, exclude: /frita|chips|palha/i, measures: [{ label: "1 colher de sopa", grams: 30 }, { label: "1 unidade média", grams: 140 }] },
];

/** Medidas caseiras oficiais para alimentos da tabela base (não se aplica a marcas). */
export function householdMeasures(name: string): HouseholdMeasure[] {
  for (const r of RULES) if (r.match.test(name) && !(r.exclude?.test(name))) return r.measures;
  return [];
}
