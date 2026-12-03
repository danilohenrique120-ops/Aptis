'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import type { PlantSector } from '@/types/sectors';
import {
  AssistIncident,
  AssistKnowledgeEntry,
  AssistSectorContact,
  EscalationConfirmationResult,
  IncidentPriority
} from '../types';
import { extractSuggestedKeywords } from '../assist-matcher';
import {
  buildEscalationReport,
  buildGmailUrl,
  buildMailtoUrl,
  buildOutlookWebUrl,
  buildWhatsAppUrl,
  compressImageFile,
  formatBrazilianPhone,
  isValidEmailAddress,
  normalizeWhatsAppDigits
} from '../assist-media';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MessageCircle,
  Plus,
  Trash2,
  X
} from 'lucide-react';

/* ============================================================================
   1. MODAL DE ESCALONAMENTO (WHATSAPP + E-MAIL + OUTLOOK + GMAIL)
   ============================================================================ */

const CUSTOM_OPTION = '__custom__';
const NONE_OPTION = '__none__';

export function AssistEscalateModal({
  open,
  onClose,
  sectors,
  sectorContacts,
  savedEmails,
  savedWhatsapps,
  defaultSectorId,
  equipment,
  summaryText,
  onConfirm,
  tintedGlass = false
}: {
  open: boolean;
  onClose: () => void;
  sectors: PlantSector[];
  sectorContacts: AssistSectorContact[];
  savedEmails: string[];
  savedWhatsapps: string[];
  defaultSectorId: string;
  equipment: string;
  summaryText: string;
  onConfirm: (payload: {
    sectorId: string;
    sectorName: string;
    managerName: string;
    priority: IncidentPriority;
    note: string;
    email?: string;
    whatsapp?: string;
  }) => EscalationConfirmationResult | null;
  tintedGlass?: boolean;
}) {
  const [sectorId, setSectorId] = useState(defaultSectorId || sectors[0]?.id || '');
  const [priority, setPriority] = useState<IncidentPriority>('alta');
  const [note, setNote] = useState('');

  const matchingContact = sectorContacts.find(c => c.sectorId === sectorId);
  const emailOptions = Array.from(
    new Set(
      [matchingContact?.email, ...savedEmails].filter((v): v is string => Boolean(v && v.trim()))
    )
  );
  const whatsappOptions = Array.from(
    new Set(
      [matchingContact?.whatsapp, ...savedWhatsapps].filter((v): v is string =>
        Boolean(v && v.trim())
      )
    )
  );

  const [emailChoice, setEmailChoice] = useState<string>(emailOptions[0] || CUSTOM_OPTION);
  const [customEmail, setCustomEmail] = useState('');
  const [whatsappChoice, setWhatsappChoice] = useState<string>(
    whatsappOptions[0] || CUSTOM_OPTION
  );
  const [customWhatsapp, setCustomWhatsapp] = useState('');

  const [formError, setFormError] = useState('');
  const [confirmed, setConfirmed] = useState<EscalationConfirmationResult | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  if (!open || typeof document === 'undefined') return null;

  const selectedSector = sectors.find(s => s.id === sectorId) || sectors[0];
  const managerName =
    matchingContact?.managerName || selectedSector?.managerName || 'Gestor da Área';

  const resolvedEmail =
    emailChoice === NONE_OPTION
      ? ''
      : emailChoice === CUSTOM_OPTION
        ? customEmail.trim()
        : emailChoice.trim();

  const resolvedWhatsapp =
    whatsappChoice === NONE_OPTION
      ? ''
      : whatsappChoice === CUSTOM_OPTION
        ? customWhatsapp.trim()
        : whatsappChoice.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (
      emailChoice === CUSTOM_OPTION &&
      resolvedEmail &&
      !isValidEmailAddress(resolvedEmail)
    ) {
      setFormError('Digite um endereço de e-mail válido.');
      return;
    }

    if (
      whatsappChoice === CUSTOM_OPTION &&
      resolvedWhatsapp &&
      normalizeWhatsAppDigits(resolvedWhatsapp).length < 10
    ) {
      setFormError('Digite um número de WhatsApp válido com DDD.');
      return;
    }

    const res = onConfirm({
      sectorId: selectedSector?.id || sectorId,
      sectorName: selectedSector?.name || 'Operações Fabris',
      managerName,
      priority,
      note: note.trim(),
      email: resolvedEmail || undefined,
      whatsapp: resolvedWhatsapp || undefined
    });
    if (res) {
      setConfirmed(res);
    }
  };

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none';

  if (confirmed) {
    const report = buildEscalationReport(confirmed);
    const waUrl = confirmed.whatsapp ? buildWhatsAppUrl(confirmed.whatsapp, report.body) : '';
    const mailUrl = confirmed.email
      ? buildMailtoUrl(confirmed.email, report.subject, report.body)
      : '';
    const outlookUrl = confirmed.email
      ? buildOutlookWebUrl(confirmed.email, report.subject, report.body)
      : '';
    const gmailUrl = confirmed.email
      ? buildGmailUrl(confirmed.email, report.subject, report.body)
      : '';

    return createPortal(
      <div className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
        <div
          className={`rounded-3xl shadow-2xl max-w-lg w-full p-6 border space-y-4 ${
            tintedGlass
              ? 'aptis-glass-modal text-white border-white/10'
              : 'bg-white text-slate-900 border-slate-200'
          }`}
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Chamado {confirmed.incidentId} registrado em Pendências
              </span>
              <h3 className="text-base font-black mt-1">Disparar Escalonamento ao Gestor</h3>
            </div>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" />
                  Enviar no WhatsApp ({confirmed.whatsapp})
                </span>
                <span>Abrir →</span>
              </a>
            )}

            {mailUrl && (
              <div className="space-y-1.5">
                <a
                  href={mailUrl}
                  className="w-full px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-amber-400" />
                    Enviar por E-mail ({confirmed.email})
                  </span>
                  <span>Abrir →</span>
                </a>
                <div className="flex items-center justify-end gap-3 text-[11px]">
                  <a
                    href={outlookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 hover:underline font-bold"
                  >
                    Outlook Web
                  </a>
                  <a
                    href={gmailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 hover:underline font-bold"
                  >
                    Gmail
                  </a>
                </div>
              </div>
            )}
          </div>

          <div
            className={`p-3.5 rounded-2xl border space-y-2 text-xs ${
              tintedGlass ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold">Resumo formatado</span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(report.body);
                    setCopiedMsg(true);
                    setTimeout(() => setCopiedMsg(false), 2000);
                  } catch {}
                }}
                className="text-cyan-400 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedMsg ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedMsg ? 'Copiado' : 'Copiar texto'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-[11px] opacity-85 max-h-36 overflow-y-auto">
              {report.body}
            </pre>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div
        className={`rounded-3xl shadow-2xl max-w-lg w-full p-6 border space-y-4 my-8 ${
          tintedGlass
            ? 'aptis-glass-modal text-white border-white/10'
            : 'bg-white text-slate-900 border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
              Escalonamento Rápido de Turno
            </span>
            <h3 className="text-base font-black">Acionar Gestor da Área ({equipment})</h3>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Área / Setor Responsável</label>
              <select
                value={sectorId}
                onChange={e => setSectorId(e.target.value)}
                className={`${inputClass} font-bold [&>option]:bg-slate-900`}
              >
                {sectors.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.managerName || 'Gestor'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Nível de Urgência</label>
              <select
                value={priority}
                onChange={e => setPriority(e.target.value as IncidentPriority)}
                className={`${inputClass} font-bold [&>option]:bg-slate-900`}
              >
                <option value="critica">🔴 Crítica (Linha parada)</option>
                <option value="alta">🟠 Alta (Risco ao lote / ritmo)</option>
                <option value="media">🟡 Média (Atenção no turno)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">WhatsApp do Gestor</label>
              <select
                value={whatsappChoice}
                onChange={e => setWhatsappChoice(e.target.value)}
                className={`${inputClass} [&>option]:bg-slate-900`}
              >
                {whatsappOptions.map(w => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
                <option value={CUSTOM_OPTION}>Digitar número...</option>
                <option value={NONE_OPTION}>Não enviar WhatsApp</option>
              </select>
              {whatsappChoice === CUSTOM_OPTION && (
                <input
                  type="text"
                  value={customWhatsapp}
                  onChange={e => setCustomWhatsapp(formatBrazilianPhone(e.target.value))}
                  placeholder="(19) 99999-0000"
                  className={`${inputClass} mt-2`}
                />
              )}
            </div>

            <div>
              <label className="block font-bold mb-1">E-mail do Gestor</label>
              <select
                value={emailChoice}
                onChange={e => setEmailChoice(e.target.value)}
                className={`${inputClass} [&>option]:bg-slate-900`}
              >
                {emailOptions.map(em => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
                <option value={CUSTOM_OPTION}>Digitar e-mail...</option>
                <option value={NONE_OPTION}>Não enviar e-mail</option>
              </select>
              {emailChoice === CUSTOM_OPTION && (
                <input
                  type="email"
                  value={customEmail}
                  onChange={e => setCustomEmail(e.target.value)}
                  placeholder="gestor@empresa.com.br"
                  className={`${inputClass} mt-2`}
                />
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Observação Adicional para a Liderança</label>
            <textarea
              rows={2}
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder={`Resumo capturado: "${summaryText.slice(0, 90)}..."`}
              className={inputClass}
            />
          </div>

          {formError && <p className="text-rose-400 font-semibold">{formError}</p>}

          <div className="pt-2 border-t border-white/10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-400 hover:text-white font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer"
            >
              Confirmar Escalonamento
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

/* ============================================================================
   2. MODAL DE CRIAÇÃO / EDIÇÃO / APRENDIZADO / CONVERSÃO DE POP
   ============================================================================ */

export interface PopDraftInit {
  code: string;
  title: string;
  sectorName?: string;
  symptoms: string[];
  steps: string[];
  safetyNote: string;
  sourcePopCode?: string;
}

export function AssistKnowledgeFormModal({
  open,
  onClose,
  sectors,
  equipments,
  editingEntry,
  teachingIncident,
  popDraft,
  onSave,
  tintedGlass = false
}: {
  open: boolean;
  onClose: () => void;
  sectors: PlantSector[];
  equipments: string[];
  editingEntry: AssistKnowledgeEntry | null;
  teachingIncident: AssistIncident | null;
  popDraft: PopDraftInit | null;
  onSave: (
    data: Omit<AssistKnowledgeEntry, 'id' | 'usageCount' | 'createdAt' | 'updatedAt'>,
    editingId?: string,
    linkedIncidentId?: string
  ) => void;
  tintedGlass?: boolean;
}) {
  const initialSector =
    sectors.find(
      s =>
        s.id === editingEntry?.sectorId ||
        s.name === editingEntry?.sectorName ||
        s.name === teachingIncident?.sectorName ||
        s.name === popDraft?.sectorName
    ) || sectors[0];

  const [code, setCode] = useState(
    editingEntry?.code ||
      popDraft?.code ||
      (teachingIncident ? `APR-${teachingIncident.id.slice(-3).toUpperCase()}` : 'OP-101')
  );
  const [title, setTitle] = useState(
    editingEntry?.title || popDraft?.title || teachingIncident?.reportedText || ''
  );
  const [sectorId, setSectorId] = useState(initialSector?.id || '');
  const [equipment, setEquipment] = useState(
    editingEntry?.equipment || teachingIncident?.equipment || equipments[0] || 'Equipamento geral'
  );
  const [symptomsText, setSymptomsText] = useState(
    editingEntry
      ? editingEntry.symptoms.join(', ')
      : popDraft
        ? popDraft.symptoms.join(', ')
        : teachingIncident
          ? extractSuggestedKeywords(teachingIncident.reportedText).join(', ')
          : ''
  );
  const [steps, setSteps] = useState<string[]>(
    editingEntry?.steps?.length
      ? editingEntry.steps
      : popDraft?.steps?.length
        ? popDraft.steps
        : ['', '']
  );
  const [safetyNote, setSafetyNote] = useState(
    editingEntry?.safetyNote || popDraft?.safetyNote || ''
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    String(editingEntry?.estimatedMinutes || 10)
  );
  const [referencePhoto, setReferencePhoto] = useState<string | undefined>(
    editingEntry?.referencePhoto ||
      teachingIncident?.attachments.find(a => a.type === 'photo')?.dataUrl
  );

  if (!open || typeof document === 'undefined') return null;

  const chosenSector = sectors.find(s => s.id === sectorId) || sectors[0];

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setReferencePhoto(compressed);
    } catch {}
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSteps = steps.map(s => s.trim()).filter(Boolean);
    if (!title.trim() || cleanSteps.length === 0) return;

    const symptoms = symptomsText
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    onSave(
      {
        code: code.trim().toUpperCase() || 'OP-01',
        title: title.trim(),
        sectorId: chosenSector?.id,
        sectorName: chosenSector?.name || 'Operações',
        equipment: equipment.trim(),
        symptoms: symptoms.length > 0 ? symptoms : [title.trim()],
        steps: cleanSteps,
        safetyNote: safetyNote.trim() || undefined,
        estimatedMinutes: Math.max(1, Number(estimatedMinutes) || 10),
        source: teachingIncident
          ? 'learned'
          : popDraft
            ? 'pop_converted'
            : editingEntry?.source || 'preconfigured',
        sourcePopCode: popDraft?.sourcePopCode || editingEntry?.sourcePopCode,
        referencePhoto
      },
      editingEntry?.id,
      teachingIncident?.id
    );
  };

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none';

  return createPortal(
    <div className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div
        className={`rounded-3xl shadow-2xl max-w-2xl w-full p-6 border space-y-4 my-8 ${
          tintedGlass
            ? 'aptis-glass-modal text-white border-white/10'
            : 'bg-white text-slate-900 border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
              {teachingIncident
                ? `Ensinar Solução a partir do Chamado ${teachingIncident.id}`
                : popDraft
                  ? 'Revisar Guia Gerado Automaticamente do POP'
                  : editingEntry
                    ? 'Editar Guia Operacional'
                    : 'Novo Guia de Resposta Rápida'}
            </span>
            <h3 className="text-base font-black mt-0.5">
              Homologar Procedimento na Base Técnica da Área
            </h3>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs max-h-[70vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1">Código *</label>
              <input
                type="text"
                required
                value={code}
                onChange={e => setCode(e.target.value)}
                className={`${inputClass} font-mono font-bold`}
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Setor / Área *</label>
              <select
                value={sectorId}
                onChange={e => setSectorId(e.target.value)}
                className={`${inputClass} font-bold [&>option]:bg-slate-900`}
              >
                {sectors.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Equipamento</label>
              <input
                type="text"
                list="assist-eq-list"
                value={equipment}
                onChange={e => setEquipment(e.target.value)}
                className={inputClass}
              />
              <datalist id="assist-eq-list">
                {equipments.map(eq => (
                  <option key={eq} value={eq} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Título da Ocorrência / Procedimento *</label>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Ex: Vazamento de CIP nos bicos da envasadora"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block font-bold mb-1">
              Termos &amp; Sintomas de Reconhecimento (separados por vírgula)
            </label>
            <input
              type="text"
              value={symptomsText}
              onChange={e => setSymptomsText(e.target.value)}
              placeholder="Ex: vazamento cip, bicos, vedação cachimbo, SEG-02"
              className={inputClass}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-bold">Passos da Solução Homologada *</label>
              <button
                type="button"
                onClick={() => setSteps(prev => [...prev, ''])}
                className="text-cyan-400 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar Passo
              </button>
            </div>
            <div className="space-y-2">
              {steps.map((st, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-400 w-5">{idx + 1}.</span>
                  <input
                    type="text"
                    value={st}
                    onChange={e =>
                      setSteps(prev => prev.map((val, i) => (i === idx ? e.target.value : val)))
                    }
                    placeholder={`Descreva o passo ${idx + 1}...`}
                    className={inputClass}
                  />
                  {steps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSteps(prev => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Regra Crítica de Segurança / EPI</label>
              <input
                type="text"
                value={safetyNote}
                onChange={e => setSafetyNote(e.target.value)}
                placeholder="Ex: Sempre despressurizar a linha antes de abrir..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Tempo Est. (min)</label>
              <input
                type="number"
                min={1}
                value={estimatedMinutes}
                onChange={e => setEstimatedMinutes(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/15 cursor-pointer text-slate-300 hover:text-white">
              <Camera className="w-4 h-4 text-cyan-400" />
              <span>{referencePhoto ? 'Trocar foto de referência' : 'Anexar foto de referência'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
            </label>
            {referencePhoto && (
              <img src={referencePhoto} alt="Ref" className="h-12 w-16 object-cover rounded-lg" />
            )}
          </div>

          <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-400 hover:text-white font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow-sm"
            >
              {teachingIncident ? 'Salvar & Ensinar Sistema' : 'Homologar na Base Técnica'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

/* ============================================================================
   3. LIGHTBOX DE FOTO DE CAMPO
   ============================================================================ */

export function AssistPhotoLightbox({
  src,
  onClose
}: {
  src: string | null;
  onClose: () => void;
}) {
  if (!src || typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 cursor-zoom-out"
    >
      <img
        src={src}
        alt="Visualização ampliada"
        className="max-w-full max-h-[88vh] rounded-2xl border border-white/15 shadow-2xl"
      />
    </div>,
    document.body
  );
}
