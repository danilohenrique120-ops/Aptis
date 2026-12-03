import type {
  DocumentAttachment,
  DocumentCategory,
  DocumentFileType,
  DocumentIndexedSection
} from '@/modules/training-matrix/types';

export interface ExtractedDocumentPayload {
  fileName: string;
  fileType: DocumentFileType;
  fileSize: string;
  suggestedCategory: DocumentCategory;
  detectedCode?: string;
  suggestedTitle: string;
  pageCount?: number;
  content: string;
  sections: DocumentIndexedSection[];
  fileDataUrl?: string;
  extractionNote: string;
}

const MAX_DATA_URL_BYTES = 3.5 * 1024 * 1024; // 3.5 MB seguro para persistência rápida

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export function detectDocumentCode(fileName: string, textSample = ''): string | undefined {
  const combined = `${fileName.replace(/_/g, ' ')} \n ${textSample.slice(0, 800)}`;
  const match = combined.match(
    /\b((?:POP|IT|LPO|OPL|PRG|NR)[-. ]?[A-Z0-9]{1,5}(?:[-.][A-Z0-9]{1,5})?)\b/i
  );
  return match ? match[1].toUpperCase().replace(/\s+/g, '-') : undefined;
}

export function inferCategoryFromFile(fileName: string, textSample = ''): DocumentCategory {
  const hay = `${fileName} ${textSample.slice(0, 500)}`.toLowerCase();
  if (/\b(pop|procedimento operacional|instru[cç][aã]o de trabalho|\bit[-_ ]|\blpo\b)\b/.test(hay)) {
    return 'procedure_pop';
  }
  if (/\b(lista de presen[cç]a|assinatura|participantes aprovados)\b/.test(hay)) {
    return 'attendance_sheet';
  }
  if (/\b(aso|atestado de sa[uú]de ocupacional|aptid[aã]o cl[ií]nica)\b/.test(hay)) {
    return 'medical_aso';
  }
  if (/\b(certificado|concluiu com aproveitamento)\b/.test(hay)) {
    return 'certificate';
  }
  if (/\b(nr[- ]?\d{1,2}|norma regulamentadora|iso \d{4,5})\b/.test(hay)) {
    return 'norm_reference';
  }
  return 'procedure_pop';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Falha ao codificar arquivo.'));
    reader.readAsDataURL(file);
  });
}

function detectHeadingOnLine(line: string): { heading: string; remainder?: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 120) return null;

  // 1. Tópicos numerados clássicos de POPs: "1. OBJETIVO:", "2.1 Bloqueio LOTO", "3 - ETAPAS CRÍTICAS"
  const numbered = trimmed.match(
    /^(\d{1,2}(?:\.\d{1,2}){0,2}\s*[.)-]\s*[A-ZÀ-Úa-zà-ú0-9][^\n:]{2,75})(?::\s*(.*))?$/
  );
  if (numbered) {
    const candidate = numbered[1].trim();
    const words = candidate.split(/\s+/);
    // Evita confundir frases longas comuns de passos numerados (> 10 palavras em minúsculas) com título de seção
    const upperLetters = (candidate.match(/[A-ZÀ-Ú]/g) || []).length;
    const lowerLetters = (candidate.match(/[a-zà-ú]/g) || []).length;
    const isMostlyUpper = upperLetters >= 4 && upperLetters >= lowerLetters;
    if (isMostlyUpper || words.length <= 7 || Boolean(numbered[2])) {
      return {
        heading: candidate,
        remainder: numbered[2]?.trim() || undefined
      };
    }
  }

  // 2. Cabeçalhos em CAIXA ALTA de POP: "OBJETIVO:", "EPIs OBRIGATÓRIOS:", "PASSO A PASSO"
  const upperMatch = trimmed.match(/^([A-ZÀ-Ú][A-ZÀ-Ú0-9\s/()\-–&]{3,65})(?::\s*(.*))?$/);
  if (upperMatch) {
    const candidate = upperMatch[1].trim();
    const letters = (candidate.match(/[A-ZÀ-Ú]/g) || []).length;
    if (letters >= 4) {
      return {
        heading: candidate,
        remainder: upperMatch[2]?.trim() || undefined
      };
    }
  }

  return null;
}

/**
 * Segmenta o texto de um POP/documento em seções indexadas por Página e Tópico.
 */
export function parseDocumentSections(
  fullText: string,
  pages?: Array<{ pageNumber: number; text: string }>
): DocumentIndexedSection[] {
  const sections: DocumentIndexedSection[] = [];

  const sourceBlocks: Array<{ pageNumber?: number; text: string }> =
    Array.isArray(pages) && pages.length > 0 ? pages : [{ pageNumber: undefined, text: fullText }];

  let currentTopic = 'Cabeçalho / Identificação do Documento';

  for (const block of sourceBlocks) {
    const lines = (block.text || '').split(/\r?\n/);
    let buffer: string[] = [];

    const flushBuffer = () => {
      const joined = buffer.join('\n').trim();
      if (joined) {
        sections.push({
          pageNumber: block.pageNumber,
          topicTitle: currentTopic,
          text: joined
        });
      }
      buffer = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const detected = detectHeadingOnLine(line);
      if (detected) {
        flushBuffer();
        currentTopic = detected.heading;
        if (detected.remainder) {
          buffer.push(detected.remainder);
        }
      } else {
        buffer.push(line);
      }
    }

    flushBuffer();
  }

  if (sections.length === 0 && fullText.trim()) {
    sections.push({
      topicTitle: 'Conteúdo Integral',
      text: fullText.trim()
    });
  }

  return sections;
}

/**
 * Garante seções indexadas mesmo para documentos legados que só possuíam `content`.
 */
export function getEffectiveDocumentSections(
  doc: Pick<DocumentAttachment, 'content' | 'sections'>
): DocumentIndexedSection[] {
  if (Array.isArray(doc.sections) && doc.sections.length > 0) {
    return doc.sections;
  }
  return parseDocumentSections(doc.content || '');
}

async function extractPdfPages(
  arrayBuffer: ArrayBuffer
): Promise<Array<{ pageNumber: number; text: string }>> {
  const pdfjs = await import('pdfjs-dist');
  if (typeof window !== 'undefined' && pdfjs.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer)
  });
  const pdf = await loadingTask.promise;
  const pages: Array<{ pageNumber: number; text: string }> = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    // Reconstrói quebras de linha reais agrupando itens por coordenada Y
    const items = textContent.items as Array<{
      str?: string;
      transform?: number[];
      hasEOL?: boolean;
    }>;

    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of items) {
      const str = item.str ?? '';
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        const needsSpace =
          currentLine.length > 0 &&
          !currentLine.endsWith(' ') &&
          str.length > 0 &&
          !str.startsWith(' ');
        currentLine += (needsSpace ? ' ' : '') + str;
      }

      if (item.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
        lastY = null;
      } else if (y !== null) {
        lastY = y;
      }
    }

    if (currentLine.trim()) {
      lines.push(currentLine.trim());
    }

    pages.push({
      pageNumber: pageNum,
      text: lines.join('\n')
    });
  }

  return pages;
}

/**
 * Extrai texto real, páginas e tópicos de arquivos PDF (.pdf), Word (.docx) e Texto (.txt/.md/.csv).
 */
export async function extractTextAndSectionsFromFile(
  file: File
): Promise<ExtractedDocumentPayload> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const fileSize = formatFileSize(file.size);
  let fileType: DocumentFileType = 'pdf';
  if (ext === 'docx') fileType = 'docx';
  else if (ext === 'doc') fileType = 'doc';
  else if (ext === 'txt' || ext === 'md' || ext === 'csv') fileType = 'txt';
  else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) fileType = 'image';

  let fileDataUrl: string | undefined;
  if (file.size <= MAX_DATA_URL_BYTES) {
    try {
      fileDataUrl = await readFileAsDataUrl(file);
    } catch {
      fileDataUrl = undefined;
    }
  }

  let content = '';
  let pageCount: number | undefined;
  let sections: DocumentIndexedSection[] = [];
  let extractionNote = '';

  try {
    if (ext === 'pdf') {
      const buffer = await file.arrayBuffer();
      const pages = await extractPdfPages(buffer);
      pageCount = pages.length;
      content = pages
        .map(p => `[Página ${p.pageNumber}]\n${p.text}`)
        .join('\n\n')
        .trim();
      sections = parseDocumentSections(content, pages);

      const nonEmptyChars = pages.reduce((acc, p) => acc + p.text.trim().length, 0);
      if (nonEmptyChars < 20) {
        extractionNote =
          'PDF escaneado como imagem (sem camada de texto selecionável). Você pode complementar palavras-chave no campo abaixo.';
      } else {
        extractionNote = `Leitura automática concluída: ${pages.length} página(s) e ${sections.length} tópico(s) indexados.`;
      }
    } else if (ext === 'docx') {
      const buffer = await file.arrayBuffer();
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ arrayBuffer: buffer });
      content = (result.value || '').trim();
      sections = parseDocumentSections(content);
      extractionNote = `Documento Word lido com sucesso: ${sections.length} tópico(s) indexados.`;
    } else if (fileType === 'txt') {
      content = (await file.text()).trim();
      sections = parseDocumentSections(content);
      extractionNote = `Texto lido integralmente: ${sections.length} tópico(s) indexados.`;
    } else {
      extractionNote =
        'Formato binário/imagem anexado. Adicione palavras-chave ou resumo abaixo se desejar buscá-lo no Deep Search.';
    }
  } catch (err) {
    console.warn('Aviso ao extrair texto do documento:', err);
    extractionNote =
      'Não foi possível ler automaticamente todas as páginas deste arquivo. Você pode colar ou complementar o texto manualmente abaixo.';
  }

  const cleanBaseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const detectedCode = detectDocumentCode(file.name, content);
  const suggestedCategory = inferCategoryFromFile(file.name, content);

  return {
    fileName: file.name,
    fileType,
    fileSize,
    suggestedCategory,
    detectedCode,
    suggestedTitle: detectedCode ? `${detectedCode} — ${cleanBaseName}` : cleanBaseName,
    pageCount,
    content,
    sections,
    fileDataUrl,
    extractionNote
  };
}

/**
 * Converte automaticamente o texto/seções de um POP oficial em um rascunho estruturado
 * de Guia de Sobrevivência Operacional para o Aptis Assist (Passo a Passo + Segurança + Gatilhos).
 */
export function convertPopToAssistDraft(input: {
  title: string;
  code?: string;
  content: string;
  sections?: DocumentIndexedSection[];
}): {
  code: string;
  title: string;
  symptoms: string[];
  steps: string[];
  safetyNote: string;
} {
  const sections =
    Array.isArray(input.sections) && input.sections.length > 0
      ? input.sections
      : parseDocumentSections(input.content);

  const detectedCode = input.code || detectDocumentCode(input.title, input.content) || 'POP-001';
  const cleanTitle = input.title
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  // Extrai nota de segurança (EPI, LOTO, risco, atenção, regra crítica)
  const safetyLines: string[] = [];
  const stepCandidates: string[] = [];

  for (const sec of sections) {
    const topicLower = sec.topicTitle.toLowerCase();
    const lines = sec.text
      .split(/\r?\n/)
      .map(l => l.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);

    if (/(epi|seguran[cç]a|risco|perigo|aten[cç][aã]o|bloqueio|loto|regra cr[ií]tica)/.test(topicLower)) {
      safetyLines.push(...lines.slice(0, 2));
    }

    if (/(passo|instru[cç]|etapa|procedimento|a[cç][aã]o|como fazer|manobra|opera[cç][aã]o)/.test(topicLower)) {
      for (const l of lines) {
        if (l.length >= 12 && l.length <= 260) {
          stepCandidates.push(l.replace(/^\d+[.)-]\s*/, ''));
        }
      }
    }
  }

  // Fallback se o POP não usou cabeçalhos explícitos de "Passo a passo"
  if (stepCandidates.length === 0) {
    const allLines = input.content
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => /^([-•*]|\d+[.)-])\s+.{10,}/.test(l));

    for (const l of allLines.slice(0, 8)) {
      stepCandidates.push(l.replace(/^([-•*]|\d+[.)-])\s+/, '').trim());
    }
  }

  if (safetyLines.length === 0) {
    const matchSafety = input.content
      .split(/\r?\n/)
      .find(l => /(proibido|obrigat[oó]rio|epi|desenergiz|despressuriz|bloqueio|loto|nunca)/i.test(l));
    if (matchSafety) safetyLines.push(matchSafety.trim());
  }

  // Extrai gatilhos/palavras-chave relevantes do título e tópicos
  const rawTokens = `${detectedCode} ${cleanTitle} ${sections.map(s => s.topicTitle).join(' ')}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.\-\s]/g, ' ')
    .split(/\s+/)
    .filter(
      w =>
        w.length >= 4 &&
        ![
          'procedimento',
          'operacional',
          'padrao',
          'objetivo',
          'etapas',
          'instrucoes',
          'geral',
          'pagina',
          'cabecalho',
          'identificacao',
          'documento',
          'revisao',
          'historico'
        ].includes(w)
    );

  const uniqueTriggers = Array.from(new Set([detectedCode, ...rawTokens])).slice(0, 8);

  return {
    code: detectedCode,
    title: cleanTitle,
    symptoms: uniqueTriggers.length > 0 ? uniqueTriggers : [detectedCode, cleanTitle],
    steps:
      stepCandidates.length > 0
        ? stepCandidates.slice(0, 8)
        : [
            'Consultar parâmetros e bloqueios obrigatórios descritos no POP.',
            'Executar a manobra operacional conforme sequência homologada da área.',
            'Registrar qualquer desvio encontrado e comunicar a supervisão do turno.'
          ],
    safetyNote:
      safetyLines.join(' ') ||
      'Utilizar EPIs obrigatórios do setor e confirmar bloqueio seguro antes de intervir.'
  };
}
