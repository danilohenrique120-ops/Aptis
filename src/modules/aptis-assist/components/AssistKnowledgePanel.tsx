'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PlantSector } from '@/types/sectors';
import type { DocumentAttachment } from '@/modules/training-matrix/types';
import { AssistKnowledgeEntry } from '../types';
import { normalizeAssistText } from '../assist-matcher';
import {
  convertPopToAssistDraft,
  extractTextAndSectionsFromFile
} from '@/lib/document-text-extractor';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react';

interface AssistKnowledgePanelProps {
  entries: AssistKnowledgeEntry[];
  sectors: PlantSector[];
  complianceDocs: DocumentAttachment[];
  canManage: boolean;
  onCreateNew: () => void;
  onCreateFromPopDraft: (draft: {
    code: string;
    title: string;
    sectorName?: string;
    symptoms: string[];
    steps: string[];
    safetyNote: string;
    sourcePopCode?: string;
  }) => void;
  onEdit: (entry: AssistKnowledgeEntry) => void;
  onDelete: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (entries: AssistKnowledgeEntry[]) => { added: number; updated: number };
  onOpenPhoto: (src: string) => void;
  tintedGlass?: boolean;
}

export function AssistKnowledgePanel({
  entries,
  sectors,
  complianceDocs,
  canManage,
  onCreateNew,
  onCreateFromPopDraft,
  onEdit,
  onDelete,
  onExportJson,
  onImportJson,
  onOpenPhoto,
  tintedGlass = false
}: AssistKnowledgePanelProps) {
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [isParsingPop, setIsParsingPop] = useState(false);
  const [isCompliancePickerOpen, setIsCompliancePickerOpen] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const popFileInputRef = useRef<HTMLInputElement | null>(null);

  const popComplianceList = useMemo(
    () =>
      complianceDocs.filter(
        d => d.category === 'procedure_pop' || d.category === 'norm_reference'
      ),
    [complianceDocs]
  );

  const filtered = useMemo(() => {
    const q = normalizeAssistText(search);
    return entries.filter(item => {
      if (
        sectorFilter !== 'all' &&
        item.sectorId !== sectorFilter &&
        item.sectorName !== sectorFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = normalizeAssistText(
        `${item.code} ${item.title} ${item.equipment} ${item.sectorName} ${item.symptoms.join(' ')} ${item.steps.join(' ')}`
      );
      return hay.includes(q);
    });
  }, [entries, search, sectorFilter]);

  const learnedCount = entries.filter(e => e.source === 'learned').length;
  const convertedCount = entries.filter(e => e.source === 'pop_converted').length;

  const handleUploadPopFileToDraft = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingPop(true);
    setFeedback('');

    try {
      const extracted = await extractTextAndSectionsFromFile(file);
      const draft = convertPopToAssistDraft({
        title: extracted.suggestedTitle,
        code: extracted.detectedCode,
        content: extracted.content,
        sections: extracted.sections
      });
      onCreateFromPopDraft({
        ...draft,
        sourcePopCode: extracted.detectedCode
      });
    } catch {
      setFeedback('Não foi possível converter este arquivo automaticamente.');
    } finally {
      setIsParsingPop(false);
      e.target.value = '';
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list: unknown[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.knowledgeBase)
          ? parsed.knowledgeBase
          : [];
      const valid: AssistKnowledgeEntry[] = list
        .filter(
          (item): item is Partial<AssistKnowledgeEntry> =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as AssistKnowledgeEntry).title === 'string' &&
            Array.isArray((item as AssistKnowledgeEntry).steps)
        )
        .map((item, idx) => ({
          id: item.id || `kb-imp-${Date.now()}-${idx}`,
          code: item.code || `IMP-${idx + 1}`,
          title: item.title!,
          sectorId: item.sectorId,
          sectorName: item.sectorName || sectors[0]?.name || 'Operações',
          equipment: item.equipment || 'Equipamento geral',
          symptoms: Array.isArray(item.symptoms) ? item.symptoms : [item.title!],
          steps: item.steps!,
          safetyNote: item.safetyNote,
          estimatedMinutes: Number(item.estimatedMinutes) || 10,
          source: item.source || 'preconfigured',
          usageCount: Number(item.usageCount) || 0,
          createdAt: item.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          referencePhoto: item.referencePhoto
        }));

      if (valid.length === 0) {
        setFeedback('Nenhum guia válido encontrado no arquivo JSON.');
      } else {
        const res = onImportJson(valid);
        setFeedback(`Base atualizada: ${res.added} novos guias e ${res.updated} atualizados.`);
      }
    } catch {
      setFeedback('Erro ao ler arquivo JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const cardClass = tintedGlass
    ? 'aptis-glass-dark rounded-3xl p-5 border border-white/10 text-white'
    : 'aptis-glass-light bg-white rounded-3xl p-5 border border-slate-200 text-slate-900 shadow-2xs';

  return (
    <div className="space-y-5 w-full">
      {/* Cabeçalho da Base Técnica & Conversores de POP */}
      <div className={cardClass}>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-cyan-400" />
              Base Técnica de Sobrevivência Operacional ({entries.length})
            </h3>
            <p className={`text-xs mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
              {learnedCount} aprendidos de ocorrências reais • {convertedCount} gerados a partir de POPs oficiais • sincronizados com o QR Code da linha.
            </p>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={popFileInputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleUploadPopFileToDraft}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => popFileInputRef.current?.click()}
                disabled={isParsingPop}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                  tintedGlass
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/35'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                }`}
                title="Sobe um POP em PDF ou Word e pré-preenche automaticamente o Guia Passo a Passo"
              >
                {isParsingPop ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileUp className="w-3.5 h-3.5" />
                )}
                Converter POP (PDF/Word)
              </button>

              <button
                type="button"
                onClick={() => setIsCompliancePickerOpen(true)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                  tintedGlass
                    ? 'bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border-purple-500/35'
                    : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border-purple-300'
                }`}
                title="Importar um POP já cadastrado no Aptis Compliance e transformar em checklist rápido"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Puxar do Aptis Compliance ({popComplianceList.length})
              </button>

              <input
                ref={jsonInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportJsonFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className={`p-2 rounded-xl border cursor-pointer ${
                  tintedGlass
                    ? 'aptis-glass-subcard border-white/10 text-slate-300 hover:text-white'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
                title="Importar JSON"
              >
                <Upload className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className={`p-2 rounded-xl border cursor-pointer ${
                  tintedGlass
                    ? 'aptis-glass-subcard border-white/10 text-slate-300 hover:text-white'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
                title="Exportar backup JSON"
              >
                <Download className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onCreateNew}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Nova Solução
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div className="mt-3 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs">
            {feedback}
          </div>
        )}

        {/* Busca e Filtro por Setor */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mt-4 pt-4 border-t border-white/10">
          <div className="relative sm:col-span-8">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por código (ex: SEG-02, DPQ-05), equipamento ou sintoma..."
              className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs focus:outline-none ${
                tintedGlass
                  ? 'aptis-glass-input text-white placeholder-slate-400'
                  : 'bg-slate-50 border border-slate-200 text-slate-900'
              }`}
            />
          </div>
          <select
            value={sectorFilter}
            onChange={e => setSectorFilter(e.target.value)}
            className={`sm:col-span-4 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none ${
              tintedGlass
                ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                : 'bg-slate-50 border border-slate-200 text-slate-900'
            }`}
          >
            <option value="all">Todas as Áreas</option>
            {sectors.map(sec => (
              <option key={sec.id} value={sec.name}>
                {sec.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Lista Expansível de Procedimentos */}
      <div className="space-y-3">
        {filtered.map(item => {
          const expanded = expandedId === item.id;
          return (
            <div key={item.id} className={cardClass}>
              <button
                type="button"
                onClick={() => setExpandedId(expanded ? null : item.id)}
                className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold px-2.5 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                      {item.code}
                    </span>
                    <span className="text-slate-400">{item.sectorName}</span>
                    <span className="text-slate-400 font-mono">• {item.usageCount} consultas</span>
                    {item.source === 'learned' && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        Aprendida em campo
                      </span>
                    )}
                    {item.source === 'pop_converted' && (
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold">
                        Convertida de {item.sourcePopCode || 'POP'}
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm sm:text-base font-black mt-1.5">{item.title}</h4>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">
                    {item.equipment} — Gatilhos: {item.symptoms.slice(0, 6).join(', ')}
                  </p>
                </div>
                {expanded ? (
                  <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                )}
              </button>

              {expanded && (
                <div className="mt-4 pt-4 border-t border-white/10 space-y-3.5 text-xs">
                  {item.safetyNote && (
                    <div
                      className={`p-3 rounded-2xl border flex items-start gap-2 ${
                        tintedGlass
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Segurança:</strong> {item.safetyNote}
                      </span>
                    </div>
                  )}

                  <div>
                    <span className="font-bold uppercase text-[10px] tracking-wider text-slate-400 block mb-2">
                      Passos de Resposta Rápida (~{item.estimatedMinutes} min)
                    </span>
                    <ol className="space-y-1.5">
                      {item.steps.map((st, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="font-mono font-bold text-cyan-400">{idx + 1}.</span>
                          <span className="leading-relaxed">{st}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {item.referencePhoto && (
                    <button
                      type="button"
                      onClick={() => onOpenPhoto(item.referencePhoto!)}
                      className="rounded-xl overflow-hidden border border-white/15 block cursor-pointer"
                    >
                      <img src={item.referencePhoto} alt={item.title} className="h-28 w-44 object-cover" />
                    </button>
                  )}

                  {canManage && (
                    <div className="pt-2 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className={`px-3 py-1.5 rounded-xl border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          tintedGlass
                            ? 'aptis-glass-subcard border-white/15 text-slate-200 hover:text-white'
                            : 'bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Remover o procedimento "${item.title}"?`)) {
                            onDelete(item.id);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Seletor de POPs do Aptis Compliance */}
      {isCompliancePickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
            <div
              className={`rounded-3xl shadow-2xl max-w-xl w-full p-6 border space-y-4 ${
                tintedGlass
                  ? 'aptis-glass-modal text-white border-white/10'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-black flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                    Importar POP Oficial do Aptis Compliance
                  </h3>
                  <p className="text-xs text-slate-400">
                    Selecione um POP da sua biblioteca oficial para gerar automaticamente um Guia Operacional Passo a Passo.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar importador do Aptis Compliance"
                  onClick={() => setIsCompliancePickerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {popComplianceList.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    Nenhum POP cadastrado no Aptis Compliance ainda. Suba seus PDFs lá ou use o botão &quot;Converter POP (PDF/Word)&quot;.
                  </p>
                ) : (
                  popComplianceList.map(doc => (
                    <div
                      key={doc.id}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                        tintedGlass
                          ? 'aptis-glass-subcard border-white/10'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0 text-xs">
                        <div className="font-bold truncate">
                          {doc.popCode ? `[${doc.popCode}] ` : ''}
                          {doc.associatedName || doc.fileName}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {doc.fileName} {doc.sector ? `• ${doc.sector}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const draft = convertPopToAssistDraft({
                            title: doc.associatedName || doc.fileName,
                            code: doc.popCode,
                            content: doc.content,
                            sections: doc.sections
                          });
                          setIsCompliancePickerOpen(false);
                          onCreateFromPopDraft({
                            ...draft,
                            sectorName: doc.sector,
                            sourcePopCode: doc.popCode || draft.code
                          });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        Converter em Guia
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
