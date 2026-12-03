'use client';

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DocumentAttachment,
  SearchMatchDetail,
  SearchMatchResult
} from '../types';
import { getEffectiveDocumentSections } from '@/lib/document-text-extractor';
import {
  BookOpen,
  Download,
  ExternalLink,
  Eye,
  File,
  FileCode,
  FileText,
  Filter,
  Layers,
  Search,
  Sparkles,
  X
} from 'lucide-react';
import { formatDate } from '@/lib/utils';

interface DeepSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  documents: DocumentAttachment[];
  sectors?: string[];
  tintedGlass?: boolean;
}

function stripAccents(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildAccentInsensitiveRegex(keyword: string): RegExp | null {
  const clean = keyword.trim();
  if (!clean) return null;
  const charMap: Record<string, string> = {
    a: '[aáàâãä]',
    e: '[eéèêë]',
    i: '[iíìîï]',
    o: '[oóòôõö]',
    u: '[uúùûü]',
    c: '[cç]',
    n: '[nñ]'
  };
  const escaped = stripAccents(clean)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .split('')
    .map(ch => charMap[ch] || ch)
    .join('');
  try {
    return new RegExp(`(${escaped})`, 'gi');
  } catch {
    return null;
  }
}

function downloadDoc(doc: DocumentAttachment) {
  const a = document.createElement('a');
  if (doc.fileDataUrl) {
    a.href = doc.fileDataUrl;
    a.download = doc.fileName;
  } else {
    const blob = new Blob([doc.content || ''], { type: 'text/plain;charset=utf-8' });
    a.href = URL.createObjectURL(blob);
    a.download = doc.fileName.endsWith('.txt') ? doc.fileName : `${doc.fileName}.txt`;
  }
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export const DeepSearchModal: React.FC<DeepSearchModalProps> = ({
  isOpen,
  onClose,
  documents,
  sectors = [],
  tintedGlass = false
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSector, setSelectedSector] = useState<string>('all');
  const [viewingDoc, setViewingDoc] = useState<DocumentAttachment | null>(null);

  // Busca profunda com mapeamento exato de POP + Página + Tópico + Trecho (insensível a acentos)
  const searchResults: SearchMatchResult[] = useMemo(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    const normQuery = stripAccents(trimmed);
    const queryWords = normQuery.split(/\s+/).filter(w => w.length >= 2);
    const results: SearchMatchResult[] = [];

    for (const doc of documents) {
      if (selectedCategory !== 'all' && doc.category !== selectedCategory) continue;
      if (
        selectedSector !== 'all' &&
        stripAccents(doc.sector || '') !== stripAccents(selectedSector) &&
        !stripAccents(doc.associatedName || '').includes(stripAccents(selectedSector))
      ) {
        continue;
      }

      const sections = getEffectiveDocumentSections(doc);
      const normTitle = stripAccents(
        `${doc.popCode || ''} ${doc.fileName} ${doc.associatedName || ''}`
      );
      const titleHit =
        normTitle.includes(normQuery) ||
        (queryWords.length > 1 && queryWords.every(w => normTitle.includes(w)));

      let totalOccurrences = 0;
      const matchedDetails: SearchMatchDetail[] = [];

      for (const sec of sections) {
        const secHay = stripAccents(`${sec.topicTitle}\n${sec.text}`);
        const exactIdx = stripAccents(sec.text).indexOf(normQuery);
        const topicHit = stripAccents(sec.topicTitle).includes(normQuery);
        const multiWordHit =
          queryWords.length > 1 && queryWords.every(w => secHay.includes(w));

        if (exactIdx !== -1 || topicHit || multiWordHit) {
          // Conta repetições exatas ou palavras correspondentes
          if (exactIdx !== -1) {
            let pos = exactIdx;
            const normSecText = stripAccents(sec.text);
            while (pos !== -1) {
              totalOccurrences += 1;
              pos = normSecText.indexOf(normQuery, pos + 1);
            }
          } else {
            totalOccurrences += 1;
          }

          let anchorIdx = exactIdx;
          if (anchorIdx === -1 && queryWords.length > 0) {
            anchorIdx = stripAccents(sec.text).indexOf(queryWords[0]);
          }

          let snippet = '';
          if (anchorIdx !== -1) {
            const start = Math.max(0, anchorIdx - 65);
            const end = Math.min(sec.text.length, anchorIdx + trimmed.length + 95);
            snippet =
              (start > 0 ? '...' : '') +
              sec.text.slice(start, end).replace(/\s+/g, ' ') +
              (end < sec.text.length ? '...' : '');
          } else {
            snippet = sec.text.slice(0, 150).replace(/\s+/g, ' ');
          }

          matchedDetails.push({
            pageNumber: sec.pageNumber,
            topicTitle: sec.topicTitle,
            snippet
          });
        }
      }

      if (totalOccurrences > 0 || titleHit) {
        if (totalOccurrences === 0 && titleHit) totalOccurrences = 1;
        const firstSnippet =
          matchedDetails[0]?.snippet || (doc.content || '').slice(0, 150) + '...';

        results.push({
          document: doc,
          snippet: firstSnippet,
          matchCount: totalOccurrences,
          matchedDetails: matchedDetails.slice(0, 4)
        });
      }
    }

    return results.sort((a, b) => b.matchCount - a.matchCount);
  }, [query, documents, selectedCategory, selectedSector]);

  if (!isOpen || typeof document === 'undefined') return null;

  const highlightMatch = (text: string, keyword: string) => {
    const regex = buildAccentInsensitiveRegex(keyword);
    if (!regex) return text;
    const parts = text.split(regex);
    return parts.map((part, idx) =>
      idx % 2 === 1 ? (
        <mark
          key={idx}
          className="bg-amber-300 text-slate-950 font-extrabold px-1 rounded"
        >
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const getFileIcon = (type: string) => {
    switch (type) {
      case 'pdf':
        return <FileText className="w-5 h-5 text-rose-500" />;
      case 'docx':
      case 'doc':
        return <FileCode className="w-5 h-5 text-blue-500" />;
      case 'txt':
        return <File className="w-5 h-5 text-slate-400" />;
      default:
        return <BookOpen className="w-5 h-5 text-amber-500" />;
    }
  };

  const QUICK_TERMS = [
    'bloqueio LOTO',
    'válvula de alívio',
    'luvas nitrílicas',
    'ar comprimido',
    '1000V',
    'trava-quedas',
    'relógio comparador'
  ];

  const viewingSections = viewingDoc ? getEffectiveDocumentSections(viewingDoc) : [];

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div
        className={`rounded-3xl shadow-2xl max-w-4xl w-full p-6 border my-8 transition-all ${
          tintedGlass
            ? 'aptis-glass-modal text-white border-white/10'
            : 'bg-white text-slate-900 border-slate-200'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between pb-4 border-b ${
            tintedGlass ? 'border-white/10' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-indigo-600 text-white flex items-center justify-center font-bold shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-lg font-bold ${tintedGlass ? 'text-white' : 'text-slate-900'}`}>
                  Busca Inteligente em POPs &amp; Normas (Deep Search)
                </h2>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider border ${
                    tintedGlass
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                      : 'bg-amber-100 text-amber-900 border-amber-200'
                  }`}
                >
                  POP • Página • Tópico
                </span>
              </div>
              <p className={`text-xs ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                Descubra instantaneamente em qual POP está cada instrução, qual é o tópico exato, a página e o que está escrito.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              tintedGlass
                ? 'text-slate-400 hover:text-white hover:bg-white/10'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Input Bar */}
        <div className="py-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-amber-500" />
            <input
              type="text"
              autoFocus
              placeholder="Pergunte ou digite qualquer termo (ex: 'válvula de alívio', 'ar comprimido', 'POP-025', 'luvas')..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              className={`w-full pl-11 pr-16 py-3 text-sm rounded-xl focus:outline-none font-medium transition-all shadow-xs ${
                tintedGlass
                  ? 'aptis-glass-input text-white placeholder-slate-400 border-amber-500/40 focus:border-amber-400'
                  : 'bg-amber-50/40 border-2 border-amber-300 focus:border-amber-500 focus:bg-white text-slate-900 placeholder-slate-400'
              }`}
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <span className="text-[11px] text-slate-400 font-semibold shrink-0">
              Testar busca rápida:
            </span>
            {QUICK_TERMS.map(term => (
              <button
                key={term}
                onClick={() => setQuery(term)}
                className={`px-2.5 py-1 rounded-lg text-xs transition-colors shrink-0 cursor-pointer border ${
                  tintedGlass
                    ? 'bg-white/10 hover:bg-amber-500/20 text-slate-200 hover:text-amber-300 border-white/15'
                    : 'bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 border-slate-200'
                }`}
              >
                {term}
              </button>
            ))}
          </div>
        </div>

        {/* Results Count & Filters */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 py-2.5 border-y text-xs ${
            tintedGlass ? 'border-white/10 text-slate-400' : 'border-slate-100 text-slate-500'
          }`}
        >
          <span>
            {query.trim().length >= 2 ? (
              <>
                Localizado em{' '}
                <strong className={tintedGlass ? 'text-white' : 'text-slate-900'}>
                  {searchResults.length}
                </strong>{' '}
                documento(s) / POP(s)
              </>
            ) : (
              `Base pronta com ${documents.length} documento(s) indexados por tópico`
            )}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className={`text-xs rounded-lg py-1 px-2 focus:outline-none ${
                tintedGlass
                  ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                  : 'bg-slate-50 border border-slate-200 text-slate-800'
              }`}
            >
              <option value="all">Todas as Categorias</option>
              <option value="procedure_pop">Somente POPs</option>
              <option value="norm_reference">Normas / NRs</option>
              <option value="certificate">Certificados</option>
              <option value="attendance_sheet">Listas de Presença</option>
            </select>

            {sectors.length > 0 && (
              <select
                value={selectedSector}
                onChange={e => setSelectedSector(e.target.value)}
                className={`text-xs rounded-lg py-1 px-2 focus:outline-none ${
                  tintedGlass
                    ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                <option value="all">Todas as Áreas</option>
                {sectors.map(sec => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Search Results List */}
        <div className="max-h-[52vh] overflow-y-auto py-3 space-y-3.5 pr-1">
          {query.trim().length >= 2 && searchResults.length === 0 ? (
            <div
              className={`py-12 text-center text-xs text-slate-400 italic rounded-xl border border-dashed ${
                tintedGlass ? 'bg-white/5 border-white/15' : 'bg-slate-50 border-slate-200'
              }`}
            >
              Nenhuma ocorrência de <strong>&quot;{query}&quot;</strong> encontrada nos POPs e documentos indexados.
            </div>
          ) : (
            searchResults.map(res => (
              <div
                key={res.document.id}
                className={`rounded-2xl p-4 border transition-all space-y-3 ${
                  tintedGlass
                    ? 'aptis-glass-subcard border-white/10 hover:border-amber-400/40'
                    : 'bg-white hover:bg-amber-50/20 border-slate-200 shadow-2xs'
                }`}
              >
                {/* Cabeçalho do POP encontrado */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`p-2 rounded-xl shrink-0 ${
                        tintedGlass ? 'bg-white/10' : 'bg-slate-100'
                      }`}
                    >
                      {getFileIcon(res.document.fileType)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {res.document.popCode && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                            {res.document.popCode}
                          </span>
                        )}
                        <h4
                          className={`text-xs sm:text-sm font-bold truncate ${
                            tintedGlass ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {highlightMatch(res.document.fileName, query)}
                        </h4>
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          tintedGlass ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Procedimento/Vínculo:{' '}
                        <strong className={tintedGlass ? 'text-slate-200' : 'text-slate-700'}>
                          {res.document.associatedName}
                        </strong>
                        {res.document.sector ? ` • Área: ${res.document.sector}` : ''} •{' '}
                        {formatDate(res.document.uploadDate)}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                      tintedGlass
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-amber-100 text-amber-900 border-amber-200'
                    }`}
                  >
                    {res.matchCount} ocorrência{res.matchCount > 1 ? 's' : ''}
                  </span>
                </div>

                {/* Lista de Tópicos & Páginas onde o termo foi localizado */}
                {res.matchedDetails && res.matchedDetails.length > 0 ? (
                  <div className="space-y-2">
                    {res.matchedDetails.map((det, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          tintedGlass
                            ? 'bg-slate-950/65 border-white/10 text-slate-200'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-cyan-400 inline-flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5" />
                            Tópico: {highlightMatch(det.topicTitle, query)}
                          </span>
                          {det.pageNumber && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-amber-300">
                              Página {det.pageNumber}
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-[11px] leading-relaxed">
                          &quot;{highlightMatch(det.snippet, query)}&quot;
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-mono leading-relaxed ${
                      tintedGlass
                        ? 'bg-slate-950/60 border-white/10 text-slate-300'
                        : 'bg-slate-50 border-slate-100 text-slate-700'
                    }`}
                  >
                    &quot;{highlightMatch(res.snippet, query)}&quot;
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {res.document.fileDataUrl && res.document.fileType === 'pdf' && (
                    <a
                      href={res.document.fileDataUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Abrir PDF Original
                    </a>
                  )}
                  <button
                    onClick={() => setViewingDoc(res.document)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                      tintedGlass
                        ? 'bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 border border-cyan-500/30'
                        : 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Ler POP Completo Destacado
                  </button>
                  <button
                    onClick={() => downloadDoc(res.document)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                      tintedGlass
                        ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                        : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Leitor completo com grifo em todos os tópicos */}
      {viewingDoc && (
        <div className="fixed inset-0 z-[110] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div
            className={`rounded-3xl shadow-2xl max-w-3xl w-full p-6 border flex flex-col max-h-[86vh] ${
              tintedGlass
                ? 'aptis-glass-modal text-white border-white/10'
                : 'bg-white text-slate-900 border-slate-200'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b ${
                tintedGlass ? 'border-white/10' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {getFileIcon(viewingDoc.fileType)}
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    {viewingDoc.popCode ? `[${viewingDoc.popCode}] ` : ''}
                    {viewingDoc.fileName}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {viewingDoc.associatedName}
                    {viewingDoc.sector ? ` • ${viewingDoc.sector}` : ''}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setViewingDoc(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-2.5 pr-1">
              {viewingSections.map((sec, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-slate-950/75 border border-white/10 text-slate-100 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-cyan-400">
                      {highlightMatch(sec.topicTitle, query)}
                    </span>
                    {sec.pageNumber && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-amber-300">
                        Página {sec.pageNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono whitespace-pre-wrap leading-relaxed">
                    {highlightMatch(sec.text, query)}
                  </p>
                </div>
              ))}
            </div>

            <div
              className={`pt-3 border-t flex items-center justify-end ${
                tintedGlass ? 'border-white/10' : 'border-slate-200'
              }`}
            >
              <button
                onClick={() => setViewingDoc(null)}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl cursor-pointer"
              >
                Fechar Visualizador
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
