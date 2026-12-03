import { AssistKnowledgeEntry, AssistMatchResult } from './types';

const PT_STOPWORDS = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'uns', 'umas', 'para', 'pra', 'por', 'com', 'sem', 'que', 'se',
  'ao', 'aos', 'esta', 'este', 'esse', 'essa', 'isso', 'aqui', 'ali', 'estao',
  'foi', 'ser', 'tem', 'muito', 'mais', 'menos', 'como', 'quando', 'onde',
  'qual', 'ja', 'ainda', 'so', 'mas', 'ou', 'pelo', 'pela', 'meu', 'minha',
  'nosso', 'nossa', 'maquina', 'equipamento', 'falha', 'problema', 'erro',
  'defeito', 'dando', 'fazendo', 'parece', 'acho', 'fazer', 'durante',
  'estou', 'preciso', 'devo', 'agora', 'hoje', 'turno', 'area', 'pessoal',
  'vai', 'conta', 'sobre', 'pelos', 'pelas', 'todo', 'toda'
]);

const GENERIC_DOMAIN_WORDS = new Set([
  'tanque', 'tanques', 'biorreator', 'biorreatores', 'linha', 'linhas',
  'sistema', 'processo', 'processos', 'valvula', 'valvulas', 'cultivo',
  'lote', 'desvio', 'parametro', 'parametros', 'controle', 'utilidade',
  'utilidades', 'caiu', 'queda', 'acabou', 'faltou', 'falta', 'parou',
  'parado', 'parada', 'perda', 'perde', 'perdeu', 'celula', 'posto',
  'travou', 'travado', 'travada', 'travamento', 'alarme', 'saida', 'entrada'
]);

// Clusters de sinônimos industriais 100% determinísticos e offline (sem chamadas de IA/rede)
const SYNONYM_GROUPS: string[][] = [
  ['vazamento', 'vazando', 'vaza', 'gotejando', 'pingando', 'escorrendo', 'rompimento', 'rompeu', 'estourou', 'furada', 'rasgou'],
  ['vapor', 'tubulacao', 'mangueira', 'cano'],
  ['cip', 'bico', 'bicos', 'cachimbo', 'vedacao', 'vedacoes', 'envasadora'],
  ['pressao', 'despressurizado', 'despressurizou', 'manometro', 'zerou', 'zerada', 'zerado'],
  ['filtro', 'saturacao', 'saturado', 'entupido', 'entupiu', 'obstruido', 'segregar', 'pop'],
  ['abaixo', 'baixa', 'baixo', 'frio', 'esfriou', 'gelado', 'aquecimento', 'aquecer'],
  ['acima', 'alta', 'alto', 'quente', 'esquentou', 'superaquecimento', 'resfriamento', 'resfriar', 'torre'],
  ['temperatura', 'termico', 'boiler', 'camisa', 'variacao', 'graus'],
  ['energia', 'luz', 'apagao', 'ihm', 'gerador', 'impelidor', 'compressor', 'desligou', 'blecaute', 'eletrica'],
  ['materia', 'prima', 'insumo', 'insumos', 'fracionamento', 'fracionar', 'preparo', 'administrativo'],
  ['atraso', 'atrasou', 'horario', 'limite', 'liberacao', 'postergar', 'densidade', 'optica', 'do_metric'],
  ['loto', 'bloqueio', 'cadeado', 'disjuntor', 'etiquetagem', 'desenergizar', 'seccionadora'],
  ['torno', 'cnc', 'castanha', 'ferramenta', 'colisao', 'setup', 'relogio', 'comparador'],
  ['prensa', 'chapa', 'matriz', 'invertida', 'refugo', 'sensor', 'cortina'],
  ['100l', '500l', '100', '500'],
  ['3000l', '5000l', '3000', '5000']
];

export function normalizeAssistText(input: string): string {
  const withDoMetric = (input || '')
    .replace(/\bd\.o\.?/gi, ' do_metric ')
    .replace(/\bDO\b/g, ' do_metric ');

  return withDoMetric
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SYNONYM_LOOKUP = new Map<string, string>();
SYNONYM_GROUPS.forEach((group, groupIdx) => {
  const canonical = `syn_${groupIdx}`;
  group.forEach(word => {
    SYNONYM_LOOKUP.set(normalizeAssistText(word), canonical);
  });
});

function stemPortuguese(word: string): string {
  if (word.length <= 4 || word === 'do_metric') return word;
  return (
    word
      .replace(
        /(amento|imento|acoes|icoes|ando|endo|indo|ados|idas|ado|ida|oes|aes|eis|res|ses|ns|es|s)$/,
        ''
      )
      .trim() || word
  );
}

export function extractFaultCodes(text: string): string[] {
  const matches =
    (text || '')
      .toUpperCase()
      .match(/\b(?:POP\.[A-Z]{2,4}\.\d{2,4}|[A-Z]{2,4}[-_ ]?\d{2,4}[A-Z]?)\b/g) ?? [];
  return Array.from(new Set(matches.map(m => m.replace(/[\s_]/g, '-'))));
}

function tokenize(text: string): string[] {
  const clean = normalizeAssistText(text);
  if (!clean) return [];
  const rawTokens = clean
    .split(' ')
    .filter(t => (t.length >= 2 || t === 'do_metric') && !PT_STOPWORDS.has(t));
  return Array.from(new Set(rawTokens));
}

function expandTokens(tokens: string[]): Set<string> {
  const expanded = new Set<string>();
  for (const t of tokens) {
    expanded.add(t);
    const stemmed = stemPortuguese(t);
    if (stemmed.length >= 3) expanded.add(stemmed);
    const syn = SYNONYM_LOOKUP.get(t) ?? SYNONYM_LOOKUP.get(stemmed);
    if (syn) expanded.add(syn);
  }
  return expanded;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

/**
 * Busca determinística local sobre os procedimentos homologados e aprendidos da planta.
 * Zero risco de alucinação e zero custo por consulta.
 */
export function matchAssistKnowledgeBase(
  queryText: string,
  knowledgeBase: AssistKnowledgeEntry[],
  selectedEquipment?: string
): AssistMatchResult[] {
  const cleanQuery = normalizeAssistText(queryText);
  if (!cleanQuery || knowledgeBase.length === 0) return [];

  const queryCodes = extractFaultCodes(queryText);
  const queryTokens = tokenize(queryText);
  const specificQueryTokens = queryTokens.filter(t => !GENERIC_DOMAIN_WORDS.has(t));

  const results: AssistMatchResult[] = [];

  for (const entry of knowledgeBase) {
    let symptomPoints = 0;
    const matchedTerms = new Set<string>();
    let exactCodeMatch = false;

    const entryCodeNorm = entry.code.toUpperCase().replace(/[\s_]/g, '-');
    if (entryCodeNorm && queryCodes.includes(entryCodeNorm)) {
      exactCodeMatch = true;
      symptomPoints += 90;
      matchedTerms.add(entry.code);
    } else if (
      entryCodeNorm &&
      entryCodeNorm.length >= 4 &&
      cleanQuery.includes(normalizeAssistText(entry.code))
    ) {
      exactCodeMatch = true;
      symptomPoints += 85;
      matchedTerms.add(entry.code);
    }

    let multiWordHit = false;
    for (const symptom of entry.symptoms) {
      const symNorm = normalizeAssistText(symptom);
      if (symNorm.length >= 5 && symNorm.includes(' ') && cleanQuery.includes(symNorm)) {
        multiWordHit = true;
        symptomPoints += 36;
        matchedTerms.add(symptom);
      }
    }

    const entryTitleTokens = tokenize(entry.title);
    const entrySymptomTokens = tokenize(`${entry.title} ${entry.symptoms.join(' ')}`);
    const entryExpanded = expandTokens(entrySymptomTokens);
    const entryTitleSet = new Set(entryTitleTokens);
    const entryTitleExpanded = expandTokens(entryTitleTokens);

    let specificHits = 0;
    let totalTokenHits = 0;

    for (const qt of queryTokens) {
      const isGeneric = GENERIC_DOMAIN_WORDS.has(qt);
      const qtStem = stemPortuguese(qt);
      const qtSyn = SYNONYM_LOOKUP.get(qt) ?? SYNONYM_LOOKUP.get(qtStem);

      const inTitle =
        entryTitleSet.has(qt) ||
        entryTitleExpanded.has(qtStem) ||
        (!!qtSyn && entryTitleExpanded.has(qtSyn));

      if (entrySymptomTokens.includes(qt) || entryExpanded.has(qtStem)) {
        totalTokenHits += 1;
        if (!isGeneric) specificHits += 1;
        symptomPoints += isGeneric ? (inTitle ? 7 : 3) : inTitle ? 24 : 18;
        matchedTerms.add(qt === 'do_metric' ? 'D.O.' : qt);
      } else if (qtSyn && entryExpanded.has(qtSyn)) {
        totalTokenHits += 1;
        if (!isGeneric) specificHits += 1;
        symptomPoints += isGeneric ? 3 : inTitle ? 18 : 14;
        matchedTerms.add(qt === 'do_metric' ? 'D.O.' : qt);
      } else if (!isGeneric && qt.length >= 5) {
        const fuzzyHit = entrySymptomTokens.find(
          et => !GENERIC_DOMAIN_WORDS.has(et) && et.length >= 5 && levenshtein(qt, et) <= 1
        );
        if (fuzzyHit) {
          totalTokenHits += 1;
          specificHits += 1;
          symptomPoints += 14;
          matchedTerms.add(fuzzyHit);
        }
      }
    }

    if ((exactCodeMatch || specificHits > 0) && queryTokens.length > 0) {
      const coverage = totalTokenHits / queryTokens.length;
      symptomPoints += Math.round(coverage * 22);
    }
    if (specificQueryTokens.length > 0 && specificHits > 0) {
      const specificCoverage = specificHits / specificQueryTokens.length;
      symptomPoints += Math.round(specificCoverage * 20);
    }

    const eqNorm = normalizeAssistText(entry.equipment);
    const eqTokens = tokenize(entry.equipment).filter(t => !GENERIC_DOMAIN_WORDS.has(t));
    const queryMentionsEntryEquipment =
      (eqNorm.length >= 4 && cleanQuery.includes(eqNorm)) ||
      eqTokens.some(et => queryTokens.includes(et));

    const selEqNorm = selectedEquipment ? normalizeAssistText(selectedEquipment) : '';
    const selectedChipMatches =
      !!selEqNorm &&
      selEqNorm !== 'outro equipamento' &&
      (eqNorm.includes(selEqNorm) || selEqNorm.includes(eqNorm));

    let totalPoints = symptomPoints;
    if (exactCodeMatch || specificHits > 0) {
      if (queryMentionsEntryEquipment) {
        totalPoints += 16;
      } else if (selectedChipMatches) {
        totalPoints += 6;
      }
    }

    const queryHasBelow =
      /\b(abaixo|baixa|baixo|frio|esfriou|gelado|caiu|baixou|desceu|diminuiu)\b/.test(cleanQuery);
    const queryHasAbove =
      /\b(acima|alta|alto|quente|esquentou|superaquecimento|subiu|aumentou|elevou)\b/.test(
        cleanQuery
      );
    const entryTitleNorm = normalizeAssistText(entry.title);
    if (queryHasBelow && !queryHasAbove && entryTitleNorm.includes('acima')) {
      totalPoints -= 26;
    }
    if (queryHasAbove && !queryHasBelow && entryTitleNorm.includes('abaixo')) {
      totalPoints -= 26;
    }

    const queryHasSmallTank = /\b(100l|500l|100|500)\b/.test(cleanQuery);
    const queryHasLargeTank = /\b(3000l|5000l|3000|5000)\b/.test(cleanQuery);
    if (queryHasSmallTank && /\b(3000l|5000l)\b/.test(entryTitleNorm)) {
      totalPoints -= 22;
    }
    if (queryHasLargeTank && /\b(100l|500l)\b/.test(entryTitleNorm)) {
      totalPoints -= 22;
    }

    const hasSufficientSignal =
      exactCodeMatch ||
      multiWordHit ||
      (specificHits >= 2 && totalPoints >= 34) ||
      (specificHits === 1 && specificQueryTokens.length <= 2 && totalPoints >= 30) ||
      (specificQueryTokens.length === 0 && totalTokenHits >= 2 && totalPoints >= 28);

    if (hasSufficientSignal) {
      const normalizedScore = Math.min(99, Math.max(10, Math.round(totalPoints)));
      results.push({
        entry,
        score: normalizedScore,
        matchedTerms: Array.from(matchedTerms).slice(0, 5),
        exactCodeMatch
      });
    }
  }

  const sorted = results.sort((a, b) => b.score - a.score);
  if (sorted.length === 0) return [];

  const topScore = sorted[0].score;
  const filtered = sorted.filter(
    (item, index) => index === 0 || (item.score >= 34 && item.score >= topScore * 0.48)
  );

  return filtered.slice(0, 3);
}

export function extractSuggestedKeywords(text: string): string[] {
  const codes = extractFaultCodes(text);
  const tokens = tokenize(text)
    .map(t => (t === 'do_metric' ? 'D.O.' : t))
    .filter(t => t.length >= 3);
  return Array.from(new Set([...codes, ...tokens])).slice(0, 8);
}
