'use client';

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DocumentAttachment,
  DocumentCategory,
  DocumentFileType
} from '../types';
import {
  ExtractedDocumentPayload,
  extractTextAndSectionsFromFile,
  getEffectiveDocumentSections,
  parseDocumentSections
} from '@/lib/document-text-extractor';
import {
  BookOpen,
  Building2,
  Check,
  Download,
  ExternalLink,
  Eye,
  File,
  FileCode,
  FileText,
  Layers,
  Loader2,
  Paperclip,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { formatDate } from '@/lib/utils';

interface DocumentManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  documents: DocumentAttachment[];
  onAddDocument: (doc: DocumentAttachment) => void;
  onAddDocuments?: (docs: DocumentAttachment[]) => void;
  onDeleteDocument: (docId: string) => void;
  sectors?: string[];
  initialSelectedCategory?: string;
  tintedGlass?: boolean;
}

function triggerDocumentDownload(doc: DocumentAttachment) {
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

export const DocumentManagerModal: React.FC<DocumentManagerModalProps> = ({
  isOpen,
  onClose,
  documents,
  onAddDocument,
  onAddDocuments,
  onDeleteDocument,
  sectors = [],
  initialSelectedCategory = 'all',
  tintedGlass = false
}) => {
  const [activeTab, setActiveTab] = useState<'list' | 'upload'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(initialSelectedCategory);
  const [selectedSectorFilter, setSelectedSectorFilter] = useState('all');
  const [viewingDoc, setViewingDoc] = useState<DocumentAttachment | null>(null);
  const [viewMode, setViewMode] = useState<'topics' | 'raw'>('topics');

  // Upload state (suporta 1 arquivo detalhado ou lote de vários POPs de uma vez)
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionStatus, setExtractionStatus] = useState('');
  const [extractedBatch, setExtractedBatch] = useState<ExtractedDocumentPayload[]>([]);

  const [fileName, setFileName] = useState('');
  const [popCode, setPopCode] = useState('');
  const [sector, setSector] = useState(sectors[0] || 'Geral');
  const [fileType, setFileType] = useState<DocumentFileType>('pdf');
  const [category, setCategory] = useState<DocumentCategory>('procedure_pop');
  const [associatedName, setAssociatedName] = useState('');
  const [textContent, setTextContent] = useState('');
  const [fileSize, setFileSize] = useState('0 KB');
  const [pageCount, setPageCount] = useState<number | undefined>(undefined);
  const [fileDataUrl, setFileDataUrl] = useState<string | undefined>(undefined);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    setIsExtracting(true);
    setExtractionStatus(`Lendo páginas e tópicos de ${files.length} arquivo(s)...`);

    try {
      const results: ExtractedDocumentPayload[] = [];
      for (let i = 0; i < files.length; i++) {
        setExtractionStatus(
          `Extraindo texto real (${i + 1}/${files.length}): ${files[i].name}...`
        );
        const item = await extractTextAndSectionsFromFile(files[i]);
        results.push(item);
      }

      if (results.length === 1) {
        const single = results[0];
        setExtractedBatch([]);
        setFileName(single.fileName);
        setPopCode(single.detectedCode || '');
        setFileType(single.fileType);
        setCategory(single.suggestedCategory);
        setAssociatedName(single.suggestedTitle);
        setTextContent(single.content);
        setFileSize(single.fileSize);
        setPageCount(single.pageCount);
        setFileDataUrl(single.fileDataUrl);
        setExtractionStatus(single.extractionNote);
      } else {
        setExtractedBatch(results);
        setCategory('procedure_pop');
        const totalPages = results.reduce((acc, r) => acc + (r.pageCount || 1), 0);
        const totalTopics = results.reduce((acc, r) => acc + r.sections.length, 0);
        setExtractionStatus(
          `Lote pronto! ${results.length} documentos lidos (${totalPages} páginas e ${totalTopics} tópicos identificados).`
        );
      }
    } finally {
      setIsExtracting(false);
      e.target.value = '';
    }
  };

  const handleSaveUpload = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().split('T')[0];

    // Salvamento em lote (vários POPs da área enviados juntos)
    if (extractedBatch.length > 1) {
      const createdDocs: DocumentAttachment[] = extractedBatch.map((item, idx) => ({
        id: `doc-${Date.now()}-${idx}`,
        fileName: item.fileName,
        fileType: item.fileType,
        fileSize: item.fileSize,
        uploadDate: today,
        category: item.suggestedCategory || category,
        popCode: item.detectedCode,
        sector: sector || 'Geral',
        associatedName: item.suggestedTitle,
        pageCount: item.pageCount,
        sections: item.sections,
        fileDataUrl: item.fileDataUrl,
        content:
          item.content ||
          `Documento ${item.fileName} indexado no setor ${sector || 'Geral'}.`
      }));

      if (onAddDocuments) {
        onAddDocuments(createdDocs);
      } else {
        createdDocs.forEach(d => onAddDocument(d));
      }

      setUploadSuccess(true);
      setTimeout(() => {
        setUploadSuccess(false);
        setExtractedBatch([]);
        setExtractionStatus('');
        setActiveTab('list');
      }, 900);
      return;
    }

    if (!fileName.trim()) return;

    const parsedSections = parseDocumentSections(textContent);
    const newDoc: DocumentAttachment = {
      id: `doc-${Date.now()}`,
      fileName: fileName.trim(),
      fileType,
      fileSize: fileSize || '120 KB',
      uploadDate: today,
      category,
      popCode: popCode.trim() || undefined,
      sector: sector || 'Geral',
      pageCount,
      sections: parsedSections,
      fileDataUrl,
      content:
        textContent.trim() ||
        `Documento ${fileName.trim()} vinculado a ${associatedName || 'Geral'}.`,
      associatedName: associatedName.trim() || popCode.trim() || 'Geral'
    };

    onAddDocument(newDoc);
    setUploadSuccess(true);
    setTimeout(() => {
      setUploadSuccess(false);
      setActiveTab('list');
      setFileName('');
      setPopCode('');
      setTextContent('');
      setAssociatedName('');
      setPageCount(undefined);
      setFileDataUrl(undefined);
      setExtractionStatus('');
    }, 900);
  };

  const filteredDocs = documents.filter(doc => {
    const matchesCategory = selectedCategory === 'all' || doc.category === selectedCategory;
    const matchesSector =
      selectedSectorFilter === 'all' ||
      (doc.sector || '').toLowerCase() === selectedSectorFilter.toLowerCase() ||
      (doc.associatedName || '').toLowerCase().includes(selectedSectorFilter.toLowerCase());
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      doc.fileName.toLowerCase().includes(q) ||
      (doc.popCode && doc.popCode.toLowerCase().includes(q)) ||
      (doc.associatedName && doc.associatedName.toLowerCase().includes(q)) ||
      doc.content.toLowerCase().includes(q);
    return matchesCategory && matchesSector && matchesSearch;
  });

  const getFileIcon = (type: DocumentFileType) => {
    switch (type) {
      case 'pdf':
        return <FileText className="w-5 h-5 text-rose-500" />;
      case 'docx':
      case 'doc':
        return <FileCode className="w-5 h-5 text-blue-500" />;
      case 'txt':
        return <File className="w-5 h-5 text-slate-400" />;
      default:
        return <Paperclip className="w-5 h-5 text-slate-400" />;
    }
  };

  const getCategoryLabel = (cat: DocumentCategory) => {
    switch (cat) {
      case 'certificate':
        return 'Certificado NR';
      case 'procedure_pop':
        return 'POP Oficial';
      case 'norm_reference':
        return 'Norma / NR';
      case 'attendance_sheet':
        return 'Lista de Presença';
      case 'medical_aso':
        return 'ASO Médico';
    }
  };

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
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold border ${
                tintedGlass
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-amber-100 text-amber-800 border-amber-200'
              }`}
            >
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${tintedGlass ? 'text-white' : 'text-slate-900'}`}>
                Biblioteca de POPs &amp; Acervo Documental Indexado
              </h2>
              <p className={`text-xs ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                Suba todos os POPs em PDF, Word (.docx) ou TXT da área com extração automática de páginas e tópicos para busca instantânea.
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

        {/* Navigation Tabs */}
        <div
          className={`flex flex-wrap items-center gap-2 pt-4 pb-2 border-b ${
            tintedGlass ? 'border-white/10' : 'border-slate-100'
          }`}
        >
          <button
            onClick={() => setActiveTab('list')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              activeTab === 'list'
                ? tintedGlass
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-amber-100 text-amber-900 border border-amber-200'
                : tintedGlass
                  ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Documentos Indexados ({documents.length})
          </button>
          <button
            onClick={() => setActiveTab('upload')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'upload'
                ? tintedGlass
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-amber-100 text-amber-900 border border-amber-200'
                : tintedGlass
                  ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Subir POPs / Documentos (PDF, Word, TXT em Lote)
          </button>
        </div>

        {activeTab === 'list' ? (
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="relative sm:col-span-6">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filtrar por código do POP, nome, setor ou termo interno..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    tintedGlass
                      ? 'aptis-glass-input text-white placeholder:text-slate-400'
                      : 'bg-slate-50 border border-slate-200 text-slate-900 focus:bg-white'
                  }`}
                />
              </div>
              <select
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                className={`sm:col-span-3 text-xs rounded-xl py-2 px-3 focus:outline-none ${
                  tintedGlass
                    ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                    : 'border border-slate-200 bg-slate-50 text-slate-900'
                }`}
              >
                <option value="all">Todas as Categorias</option>
                <option value="procedure_pop">Procedimentos POPs</option>
                <option value="certificate">Certificados de NRs</option>
                <option value="norm_reference">Normas de Referência</option>
                <option value="attendance_sheet">Listas de Presença</option>
                <option value="medical_aso">ASO / Médico</option>
              </select>

              <select
                value={selectedSectorFilter}
                onChange={e => setSelectedSectorFilter(e.target.value)}
                className={`sm:col-span-3 text-xs rounded-xl py-2 px-3 focus:outline-none ${
                  tintedGlass
                    ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                    : 'border border-slate-200 bg-slate-50 text-slate-900'
                }`}
              >
                <option value="all">Todas as Áreas</option>
                {sectors.map(sec => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[50vh] overflow-y-auto space-y-2 pr-1">
              {filteredDocs.length === 0 ? (
                <div
                  className={`py-12 text-center text-xs text-slate-400 italic rounded-xl border border-dashed ${
                    tintedGlass ? 'bg-white/5 border-white/15' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  Nenhum POP ou documento encontrado neste filtro.
                </div>
              ) : (
                filteredDocs.map(doc => {
                  const topicsCount = getEffectiveDocumentSections(doc).length;
                  return (
                    <div
                      key={doc.id}
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        tintedGlass
                          ? 'aptis-glass-subcard border-white/10 hover:border-white/20'
                          : 'bg-white hover:bg-slate-50/80 border-slate-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`p-2.5 rounded-xl shrink-0 ${
                            tintedGlass ? 'bg-white/10' : 'bg-slate-100'
                          }`}
                        >
                          {getFileIcon(doc.fileType)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {doc.popCode && (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                {doc.popCode}
                              </span>
                            )}
                            <h4
                              className={`text-xs font-bold truncate ${
                                tintedGlass ? 'text-white' : 'text-slate-900'
                              }`}
                            >
                              {doc.fileName}
                            </h4>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                                tintedGlass
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {getCategoryLabel(doc.category)}
                            </span>
                          </div>
                          <p
                            className={`text-[11px] mt-0.5 truncate ${
                              tintedGlass ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {doc.sector ? `${doc.sector} • ` : ''}
                            <strong className={tintedGlass ? 'text-slate-200' : 'text-slate-700'}>
                              {doc.associatedName}
                            </strong>{' '}
                            • {topicsCount} tópico(s){' '}
                            {doc.pageCount ? `• ${doc.pageCount} pág(s) ` : ''}• {doc.fileSize} •{' '}
                            {formatDate(doc.uploadDate)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 justify-end">
                        <button
                          onClick={() => {
                            setViewingDoc(doc);
                            setViewMode('topics');
                          }}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 cursor-pointer ${
                            tintedGlass
                              ? 'bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 border border-cyan-500/30'
                              : 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                          }`}
                          title="Ler tópicos e texto indexado"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Ler Tópicos
                        </button>
                        <button
                          onClick={() => triggerDocumentDownload(doc)}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            tintedGlass
                              ? 'text-slate-300 hover:text-white hover:bg-white/10'
                              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                          }`}
                          title="Baixar arquivo"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Deseja remover o documento ${doc.fileName}?`)) {
                              onDeleteDocument(doc.id);
                            }
                          }}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            tintedGlass
                              ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/15'
                              : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                          }`}
                          title="Excluir documento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* Upload Tab (individual ou em lote) */
          <form
            onSubmit={handleSaveUpload}
            className="space-y-4 py-4 max-h-[62vh] overflow-y-auto pr-1"
          >
            <div
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
                tintedGlass
                  ? 'border-amber-500/40 hover:border-amber-400 bg-amber-500/10'
                  : 'border-amber-300 hover:border-amber-500 bg-amber-50/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.doc,.txt,image/*"
                onChange={handleFilesSelected}
                className="hidden"
              />
              {isExtracting ? (
                <Loader2 className="w-8 h-8 mx-auto mb-2 text-amber-400 animate-spin" />
              ) : (
                <Upload
                  className={`w-8 h-8 mx-auto mb-2 ${
                    tintedGlass ? 'text-amber-400' : 'text-amber-600'
                  }`}
                />
              )}
              <p className={`text-xs font-bold ${tintedGlass ? 'text-white' : 'text-slate-800'}`}>
                {extractedBatch.length > 1
                  ? `${extractedBatch.length} arquivos carregados e lidos em lote!`
                  : fileName
                    ? `Arquivo lido: ${fileName}`
                    : 'Clique aqui para selecionar 1 ou vários POPs em PDF, Word (.docx) ou TXT'}
              </p>
              <p className={`text-[11px] mt-1 ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
                O leitor automático extrai todas as páginas, códigos de POP, seções numeradas e parágrafos para a Busca Inteligente.
              </p>
            </div>

            {extractionStatus && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                  tintedGlass
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{extractionStatus}</span>
              </div>
            )}

            {extractedBatch.length > 1 ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1 ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Setor / Área Destino do Lote
                    </label>
                    <select
                      value={sector}
                      onChange={e => setSector(e.target.value)}
                      className={`w-full text-xs rounded-xl p-2.5 ${
                        tintedGlass
                          ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    >
                      <option value="Geral">Geral / Toda a Planta</option>
                      {sectors.map(sec => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1 ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Categoria Padrão
                    </label>
                    <select
                      value={category}
                      onChange={e => setCategory(e.target.value as DocumentCategory)}
                      className={`w-full text-xs rounded-xl p-2.5 ${
                        tintedGlass
                          ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    >
                      <option value="procedure_pop">Procedimento Operacional Padrão (POP)</option>
                      <option value="norm_reference">Norma Técnica / NR</option>
                      <option value="certificate">Certificado de Conclusão</option>
                      <option value="attendance_sheet">Lista de Presença</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {extractedBatch.map((b, idx) => (
                    <div
                      key={`${b.fileName}-${idx}`}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                        tintedGlass
                          ? 'aptis-glass-subcard border-white/10'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <strong>{b.detectedCode ? `[${b.detectedCode}] ` : ''}{b.fileName}</strong>
                        <span className="text-[11px] text-slate-400 ml-2">
                          ({b.sections.length} tópicos{b.pageCount ? `, ${b.pageCount} págs` : ''})
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                        Indexado ✓
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1 ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Código do POP / Norma
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: POP-025, POP.PRB.010"
                      value={popCode}
                      onChange={e => setPopCode(e.target.value)}
                      className={`w-full text-xs rounded-xl p-2.5 font-mono ${
                        tintedGlass
                          ? 'aptis-glass-input text-white placeholder:text-slate-500'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1 ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Setor / Área da Planta
                    </label>
                    <select
                      value={sector}
                      onChange={e => setSector(e.target.value)}
                      className={`w-full text-xs rounded-xl p-2.5 ${
                        tintedGlass
                          ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    >
                      <option value="Geral">Geral / Toda a Planta</option>
                      {sectors.map(sec => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1 ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Categoria do Documento
                    </label>
                    <select
                      value={category}
                      onChange={e => setCategory(e.target.value as DocumentCategory)}
                      className={`w-full text-xs rounded-xl p-2.5 ${
                        tintedGlass
                          ? 'aptis-glass-input text-white [&>option]:bg-slate-900'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    >
                      <option value="procedure_pop">Procedimento Operacional Padrão (POP)</option>
                      <option value="certificate">Certificado de Conclusão</option>
                      <option value="norm_reference">Norma Técnica de Referência</option>
                      <option value="attendance_sheet">Lista de Presença Assinada</option>
                      <option value="medical_aso">ASO / Atestado de Saúde</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1 ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Nome do Arquivo *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: POP-025_Bloqueio_LOTO.pdf"
                      value={fileName}
                      onChange={e => setFileName(e.target.value)}
                      className={`w-full text-xs rounded-xl p-2.5 ${
                        tintedGlass
                          ? 'aptis-glass-input text-white placeholder:text-slate-500'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1 ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Título / Procedimento Associado
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: POP-025 Bloqueio LOTO e Desenergização"
                      value={associatedName}
                      onChange={e => setAssociatedName(e.target.value)}
                      className={`w-full text-xs rounded-xl p-2.5 ${
                        tintedGlass
                          ? 'aptis-glass-input text-white placeholder:text-slate-500'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-xs font-semibold mb-1 ${
                      tintedGlass ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Conteúdo Extraído Automaticamente do Documento (Editável)
                  </label>
                  <textarea
                    rows={6}
                    placeholder="Ao selecionar um PDF, Word (.docx) ou TXT acima, todo o texto e tópicos de cada página aparecerão automaticamente aqui..."
                    value={textContent}
                    onChange={e => setTextContent(e.target.value)}
                    className={`w-full text-xs font-mono rounded-xl p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      tintedGlass
                        ? 'aptis-glass-input text-white placeholder:text-slate-500'
                        : 'bg-slate-50 border border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
              </>
            )}

            <div
              className={`flex items-center justify-end gap-2 pt-3 border-t ${
                tintedGlass ? 'border-white/10' : 'border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setExtractedBatch([]);
                  setActiveTab('list');
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                  tintedGlass ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isExtracting}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {uploadSuccess ? (
                  <>
                    <Check className="w-4 h-4" />
                    Indexado com Sucesso!
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    {extractedBatch.length > 1
                      ? `Salvar e Indexar ${extractedBatch.length} POPs`
                      : 'Salvar e Indexar POP'}
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Modal Leitor Estruturado por Tópicos & Páginas */}
      {viewingDoc && (
        <div className="fixed inset-0 z-[110] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div
            className={`rounded-3xl shadow-2xl max-w-3xl w-full p-6 border flex flex-col max-h-[88vh] ${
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
                  <h3 className="text-sm font-bold leading-tight truncate">
                    {viewingDoc.popCode ? `[${viewingDoc.popCode}] ` : ''}
                    {viewingDoc.fileName}
                  </h3>
                  <span className={`text-[11px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                    {getCategoryLabel(viewingDoc.category)}
                    {viewingDoc.sector ? ` • ${viewingDoc.sector}` : ''} • {viewingSections.length}{' '}
                    tópico(s)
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

            <div className="flex items-center justify-between pt-3 pb-2 gap-2">
              <div className="inline-flex rounded-xl p-0.5 border border-white/10 bg-slate-950/50 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setViewMode('topics')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                    viewMode === 'topics' ? 'bg-cyan-600 text-white' : 'text-slate-400'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 inline mr-1" />
                  Por Tópicos ({viewingSections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('raw')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                    viewMode === 'raw' ? 'bg-cyan-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Texto Contínuo
                </button>
              </div>

              {viewingDoc.fileDataUrl && viewingDoc.fileType === 'pdf' && (
                <a
                  href={viewingDoc.fileDataUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir PDF Original
                </a>
              )}
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5 pr-1">
              {viewMode === 'topics' ? (
                viewingSections.map((sec, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      tintedGlass
                        ? 'aptis-glass-subcard border-white/10'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-cyan-400 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 opacity-70" />
                        {sec.topicTitle}
                      </span>
                      {sec.pageNumber && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300">
                          Página {sec.pageNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-xs whitespace-pre-wrap leading-relaxed opacity-90">
                      {sec.text}
                    </p>
                  </div>
                ))
              ) : (
                <div className="p-4 bg-slate-950/80 border border-white/10 text-slate-100 rounded-2xl text-xs font-mono whitespace-pre-wrap leading-relaxed">
                  {viewingDoc.content}
                </div>
              )}
            </div>

            <div
              className={`pt-3 border-t flex items-center justify-between ${
                tintedGlass ? 'border-white/10' : 'border-slate-200'
              }`}
            >
              <button
                onClick={() => triggerDocumentDownload(viewingDoc)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer ${
                  tintedGlass
                    ? 'aptis-glass-subcard text-slate-200 hover:text-white'
                    : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                Baixar Documento
              </button>
              <button
                onClick={() => setViewingDoc(null)}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
