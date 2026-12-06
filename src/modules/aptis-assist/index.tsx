'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { useTenant } from '@/context/tenant-context';
import { useTenantStorage } from '@/hooks/use-tenant-storage';
import { usePlantSectors } from '@/hooks/use-plant-sectors';
import { DEFAULT_PLANT_SECTORS, PlantSector } from '@/types/sectors';
import { getAccessibleSectors, isPlantAdminUser } from '@/lib/sector-access';
import type { DocumentAttachment } from '@/modules/training-matrix/types';
import { INITIAL_DOCUMENTS as INITIAL_COMPLIANCE_DOCS } from '@/modules/training-matrix';
import {
  AssistChatMessage,
  AssistConfig,
  AssistIncident,
  AssistKnowledgeEntry,
  AssistTab,
  EscalationConfirmationResult,
  IncidentPriority,
  MediaAttachment
} from './types';
import {
  DEFAULT_ASSIST_CONFIG,
  INITIAL_ASSIST_INCIDENTS,
  INITIAL_ASSIST_KNOWLEDGE_BASE,
  createInitialWelcomeMessage
} from './mock-data';
import { matchAssistKnowledgeBase } from './assist-matcher';
import { generateIncidentCode } from './assist-media';
import { AssistChatPanel } from './components/AssistChatPanel';
import { AssistPendenciesPanel } from './components/AssistPendenciesPanel';
import { AssistKnowledgePanel } from './components/AssistKnowledgePanel';
import { AssistFieldAccessPanel } from './components/AssistFieldAccessPanel';
import {
  AssistEscalateModal,
  AssistKnowledgeFormModal,
  AssistPhotoLightbox,
  PopDraftInit
} from './components/AssistModals';
import { PlantSectorsManagerModal } from '@/components/modals/PlantSectorsManagerModal';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  MessageSquare,
  Plus,
  PlusCircle,
  Smartphone,
  Sparkles
} from 'lucide-react';

const subscribeTintedGlass = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('aptis-glass-mode-change', callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener('aptis-glass-mode-change', callback);
    window.removeEventListener('storage', callback);
  };
};

const getTintedGlassSnapshot = () => {
  if (typeof window === 'undefined') return true;
  const saved = localStorage.getItem('aptis_tinted_glass_mode');
  return saved !== null ? saved === 'true' : true;
};

const getTintedGlassServerSnapshot = () => true;

interface EscalationTarget {
  incidentId?: string;
  messageId?: string;
  equipment: string;
  sectorId: string;
  summaryText: string;
  attachments: MediaAttachment[];
  matchedKnowledgeId?: string;
}

export default function AptisAssistModule() {
  const { currentTenant, effectiveUser } = useTenant();
  const isPlantAdmin = isPlantAdminUser(effectiveUser);

  const { sectors: plantSectors } = usePlantSectors();
  const safePlantSectors: PlantSector[] = useMemo(
    () =>
      Array.isArray(plantSectors) && plantSectors.length > 0
        ? plantSectors
        : DEFAULT_PLANT_SECTORS,
    [plantSectors]
  );

  const accessibleSectors = useMemo(
    () => getAccessibleSectors(safePlantSectors, effectiveUser),
    [safePlantSectors, effectiveUser]
  );
  const canManage = isPlantAdmin || accessibleSectors.length > 0;
  const activeSectorPool = canManage ? accessibleSectors : safePlantSectors;

  // Dados persistidos no Supabase (`tenant_tool_data`) + cache local
  const [knowledgeBase, setKnowledgeBase] = useTenantStorage<AssistKnowledgeEntry[]>(
    'aptis-assist',
    'knowledge_base',
    INITIAL_ASSIST_KNOWLEDGE_BASE
  );
  const [incidents, setIncidents] = useTenantStorage<AssistIncident[]>(
    'aptis-assist',
    'incidents',
    () => (currentTenant?.id === 'tenant-demo' ? INITIAL_ASSIST_INCIDENTS : [])
  );
  const [config, setConfig] = useTenantStorage<AssistConfig>(
    'aptis-assist',
    'config',
    DEFAULT_ASSIST_CONFIG
  );
  const [messages, setMessages] = useTenantStorage<AssistChatMessage[]>(
    'aptis-assist',
    'messages',
    [createInitialWelcomeMessage()]
  );

  // Ponte direta de leitura dos POPs já cadastrados no Aptis Compliance!
  const [complianceDocs] = useTenantStorage<DocumentAttachment[]>(
    'training-matrix',
    'documents',
    INITIAL_COMPLIANCE_DOCS
  );

  const safeKb = useMemo(
    () => (Array.isArray(knowledgeBase) ? knowledgeBase : []),
    [knowledgeBase]
  );
  const safeIncidents = useMemo(
    () => (Array.isArray(incidents) ? incidents : []),
    [incidents]
  );
  const safeMessages = useMemo(
    () =>
      Array.isArray(messages) && messages.length > 0
        ? messages
        : [createInitialWelcomeMessage()],
    [messages]
  );
  const safeConfig: AssistConfig = useMemo(
    () => ({
      ...DEFAULT_ASSIST_CONFIG,
      ...(config || {}),
      equipments:
        Array.isArray(config?.equipments) && config.equipments.length > 0
          ? config.equipments
          : DEFAULT_ASSIST_CONFIG.equipments,
      sectorContacts: Array.isArray(config?.sectorContacts) ? config.sectorContacts : [],
      savedEmails: Array.isArray(config?.savedEmails) ? config.savedEmails : [],
      savedWhatsapps: Array.isArray(config?.savedWhatsapps) ? config.savedWhatsapps : []
    }),
    [config]
  );

  const [activeTab, setActiveTab] = useState<AssistTab>('chat');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [selectedEquipment, setSelectedEquipment] = useState<string>(
    safeConfig.equipments[0] || 'Biorreator 100L/500L'
  );
  const [toast, setToast] = useState<string | null>(null);

  // Modais
  const [isSectorModalOpen, setIsSectorModalOpen] = useState(false);
  const [escalationTarget, setEscalationTarget] = useState<EscalationTarget | null>(null);
  const [kbFormState, setKbFormState] = useState<{
    open: boolean;
    editing: AssistKnowledgeEntry | null;
    teaching: AssistIncident | null;
    popDraft: PopDraftInit | null;
  }>({ open: false, editing: null, teaching: null, popDraft: null });
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const tintedGlass = useSyncExternalStore(
    subscribeTintedGlass,
    getTintedGlassSnapshot,
    getTintedGlassServerSnapshot
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4200);
  };

  // Escopo de setor selecionado
  const selectedSectorObj = useMemo(
    () =>
      sectorFilter !== 'all'
        ? activeSectorPool.find(s => s.id === sectorFilter) || null
        : null,
    [sectorFilter, activeSectorPool]
  );

  const scopedKb = useMemo(() => {
    if (!selectedSectorObj) return safeKb;
    return safeKb.filter(
      k =>
        k.sectorId === selectedSectorObj.id ||
        k.sectorName.toLowerCase() === selectedSectorObj.name.toLowerCase()
    );
  }, [safeKb, selectedSectorObj]);

  const scopedIncidents = useMemo(() => {
    if (!selectedSectorObj) return safeIncidents;
    return safeIncidents.filter(
      i =>
        i.sectorId === selectedSectorObj.id ||
        i.sectorName.toLowerCase() === selectedSectorObj.name.toLowerCase()
    );
  }, [safeIncidents, selectedSectorObj]);

  const openPendenciesCount = useMemo(
    () =>
      scopedIncidents.filter(i => i.status === 'pending' || i.status === 'escalated').length,
    [scopedIncidents]
  );
  const learnedCount = useMemo(
    () => scopedKb.filter(k => k.source === 'learned').length,
    [scopedKb]
  );
  const totalConsultations = useMemo(
    () => scopedKb.reduce((acc, k) => acc + (k.usageCount || 0), 0),
    [scopedKb]
  );

  /* =========================================================================
     FLUXO DO ASSISTENTE DE CAMPO (CHAT + DIAGNÓSTICO + PENDÊNCIAS)
     ========================================================================= */
  const handleSendReport = ({
    text,
    equipment,
    attachments
  }: {
    text: string;
    equipment: string;
    attachments: MediaAttachment[];
  }) => {
    const now = new Date().toISOString();
    const transcripts = attachments
      .map(a => a.transcript)
      .filter(Boolean)
      .join(' ');
    const searchableText = [text, transcripts].filter(Boolean).join(' ').trim();

    const operatorMsg: AssistChatMessage = {
      id: `msg-op-${Date.now()}`,
      sender: 'operator',
      kind: 'operator_report',
      text,
      equipment,
      attachments,
      timestamp: now
    };

    const matches = searchableText
      ? matchAssistKnowledgeBase(searchableText, safeKb, equipment)
      : [];

    if (matches.length > 0) {
      const primary = matches[0].entry;
      const botMsg: AssistChatMessage = {
        id: `msg-bot-${Date.now() + 1}`,
        sender: 'bot',
        kind: 'bot_solution',
        text: primary.title,
        equipment,
        sectorId: primary.sectorId,
        sectorName: primary.sectorName,
        matches,
        checkedSteps: [],
        timestamp: new Date(Date.now() + 100).toISOString()
      };

      setKnowledgeBase(prev =>
        (Array.isArray(prev) ? prev : []).map(entry =>
          entry.id === primary.id
            ? { ...entry, usageCount: (entry.usageCount || 0) + 1 }
            : entry
        )
      );
      setMessages([...safeMessages, operatorMsg, botMsg]);
    } else {
      const fallbackSec = selectedSectorObj || activeSectorPool[0] || safePlantSectors[0];
      const incidentId = generateIncidentCode(safeIncidents.length);
      const newIncident: AssistIncident = {
        id: incidentId,
        reportedText:
          searchableText ||
          (attachments.some(a => a.type === 'audio')
            ? 'Relato em áudio sem transcrição automática'
            : 'Relato fotográfico sem descrição textual'),
        attachments,
        equipment,
        sectorId: fallbackSec?.id,
        sectorName: fallbackSec?.name || 'Operações Fabris',
        operatorName: effectiveUser.name,
        shift: 'Turno Ativo',
        status: 'pending',
        priority: 'alta',
        createdAt: now,
        updatedAt: now
      };

      const botPendingMsg: AssistChatMessage = {
        id: `msg-bot-${Date.now() + 1}`,
        sender: 'bot',
        kind: 'bot_pending',
        text: 'Nenhuma solução exata cadastrada na Base Técnica para esta ocorrência. Registrei o chamado em Pendências para você escalonar ao gestor no WhatsApp/E-mail ou ensinar a solução aplicada.',
        equipment,
        sectorId: newIncident.sectorId,
        sectorName: newIncident.sectorName,
        incidentId,
        timestamp: new Date(Date.now() + 100).toISOString()
      };

      setIncidents([newIncident, ...safeIncidents]);
      setMessages([...safeMessages, operatorMsg, botPendingMsg]);
    }
  };

  const handleToggleStepCheck = (messageId: string, stepIndex: number) => {
    setMessages(
      safeMessages.map(m => {
        if (m.id !== messageId) return m;
        const activeEntryId = m.matches?.[0]?.entry.id;
        if (activeEntryId) {
          const map = { ...(m.checkedStepsByEntryId ?? {}) };
          const current = map[activeEntryId] ?? m.checkedSteps ?? [];
          map[activeEntryId] = current.includes(stepIndex)
            ? current.filter(i => i !== stepIndex)
            : [...current, stepIndex];
          return {
            ...m,
            checkedSteps: map[activeEntryId],
            checkedStepsByEntryId: map
          };
        }
        const current = m.checkedSteps ?? [];
        return {
          ...m,
          checkedSteps: current.includes(stepIndex)
            ? current.filter(i => i !== stepIndex)
            : [...current, stepIndex]
        };
      })
    );
  };

  const handlePromoteSolution = (messageId: string, matchIndex: number) => {
    let promotedId = '';
    let promotedTitle = '';
    const nextMessages = safeMessages.map(m => {
      if (m.id !== messageId || !m.matches || matchIndex <= 0 || matchIndex >= m.matches.length) {
        return m;
      }
      const chosen = m.matches[matchIndex];
      const reordered = [chosen, ...m.matches.filter((_, idx) => idx !== matchIndex)];
      promotedId = chosen.entry.id;
      promotedTitle = chosen.entry.title;
      return {
        ...m,
        matches: reordered,
        text: chosen.entry.title,
        sectorId: chosen.entry.sectorId,
        sectorName: chosen.entry.sectorName,
        checkedSteps: m.checkedStepsByEntryId?.[chosen.entry.id] ?? []
      };
    });

    if (promotedId) {
      setKnowledgeBase(prev =>
        (Array.isArray(prev) ? prev : []).map(k =>
          k.id === promotedId ? { ...k, usageCount: (k.usageCount || 0) + 1 } : k
        )
      );
      setMessages(nextMessages);
      showToast(`Procedimento selecionado: ${promotedTitle}`);
    }
  };

  const handleMarkResolved = (messageId: string, knowledgeId: string) => {
    const nextMessages = safeMessages.map(m =>
      m.id === messageId ? { ...m, resolvedViaBot: true } : m
    );
    const sysMsg: AssistChatMessage = {
      id: `msg-sys-${Date.now()}`,
      sender: 'bot',
      kind: 'bot_system',
      text: 'Resolução registrada! Se surgir outro alarme ou desvio no turno, basta relatar abaixo.',
      timestamp: new Date().toISOString()
    };
    setMessages([...nextMessages, sysMsg]);
    setKnowledgeBase(prev =>
      (Array.isArray(prev) ? prev : []).map(k =>
        k.id === knowledgeId ? { ...k, updatedAt: new Date().toISOString() } : k
      )
    );
    showToast('Ocorrência marcada como resolvida na linha!');
  };

  const handleOpenEscalateFromMessage = (botMsg: AssistChatMessage) => {
    const idx = safeMessages.findIndex(m => m.id === botMsg.id);
    const prevOpMsg =
      idx > 0 && safeMessages[idx - 1].sender === 'operator'
        ? safeMessages[idx - 1]
        : undefined;
    const existingInc = botMsg.incidentId
      ? safeIncidents.find(i => i.id === botMsg.incidentId)
      : undefined;

    setEscalationTarget({
      incidentId: existingInc?.id,
      messageId: botMsg.id,
      equipment: existingInc?.equipment || botMsg.equipment || selectedEquipment,
      sectorId:
        existingInc?.sectorId ||
        botMsg.sectorId ||
        selectedSectorObj?.id ||
        activeSectorPool[0]?.id ||
        safePlantSectors[0]?.id ||
        '',
      summaryText: existingInc?.reportedText || prevOpMsg?.text || botMsg.text,
      attachments: existingInc?.attachments || prevOpMsg?.attachments || [],
      matchedKnowledgeId: botMsg.matches?.[0]?.entry.id
    });
  };

  const handleConfirmEscalation = ({
    sectorId,
    sectorName,
    managerName,
    priority,
    note,
    email,
    whatsapp
  }: {
    sectorId: string;
    sectorName: string;
    managerName: string;
    priority: IncidentPriority;
    note: string;
    email?: string;
    whatsapp?: string;
  }): EscalationConfirmationResult | null => {
    if (!escalationTarget) return null;
    const now = new Date().toISOString();

    if (email || whatsapp) {
      setConfig({
        ...safeConfig,
        savedEmails: email
          ? Array.from(new Set([...safeConfig.savedEmails, email]))
          : safeConfig.savedEmails,
        savedWhatsapps: whatsapp
          ? Array.from(new Set([...safeConfig.savedWhatsapps, whatsapp]))
          : safeConfig.savedWhatsapps
      });
    }

    let finalIncidentId = escalationTarget.incidentId;

    if (finalIncidentId) {
      setIncidents(
        safeIncidents.map(inc =>
          inc.id === finalIncidentId
            ? {
                ...inc,
                sectorId,
                sectorName,
                priority,
                status: 'escalated',
                escalatedManagerName: managerName,
                escalatedEmail: email || inc.escalatedEmail,
                escalatedWhatsapp: whatsapp || inc.escalatedWhatsapp,
                escalationNote: note || inc.escalationNote,
                escalatedAt: now,
                updatedAt: now
              }
            : inc
        )
      );
    } else {
      finalIncidentId = generateIncidentCode(safeIncidents.length);
      const created: AssistIncident = {
        id: finalIncidentId,
        reportedText: escalationTarget.summaryText,
        attachments: escalationTarget.attachments,
        equipment: escalationTarget.equipment,
        sectorId,
        sectorName,
        operatorName: effectiveUser.name,
        shift: 'Turno Ativo',
        status: 'escalated',
        priority,
        matchedKnowledgeId: escalationTarget.matchedKnowledgeId,
        escalatedManagerName: managerName,
        escalatedEmail: email,
        escalatedWhatsapp: whatsapp,
        escalationNote: note || undefined,
        escalatedAt: now,
        createdAt: now,
        updatedAt: now
      };
      setIncidents([created, ...safeIncidents]);
    }

    if (escalationTarget.messageId) {
      const confirmMsg: AssistChatMessage = {
        id: `msg-esc-${Date.now()}`,
        sender: 'bot',
        kind: 'bot_system',
        text: `Chamado ${finalIncidentId} escalonado para ${managerName} (${sectorName}). Assim que solucionado, clique em "Registrar Solução e Ensinar" na aba Pendências para atualizar toda a fábrica.`,
        timestamp: now
      };
      setMessages([...safeMessages, confirmMsg]);
    }

    showToast(`Chamado ${finalIncidentId} escalonado para ${managerName}!`);

    return {
      incidentId: finalIncidentId,
      sectorName,
      managerName,
      equipment: escalationTarget.equipment,
      priority,
      operatorName: effectiveUser.name,
      shift: 'Turno Ativo',
      summaryText: escalationTarget.summaryText,
      note: note || undefined,
      email,
      whatsapp,
      attachmentsCount: escalationTarget.attachments.length
    };
  };

  /* =========================================================================
     SALVAR / ENSINAR NOVA SOLUÇÃO NA BASE TÉCNICA
     ========================================================================= */
  const handleSaveKnowledge = (
    data: Omit<AssistKnowledgeEntry, 'id' | 'usageCount' | 'createdAt' | 'updatedAt'>,
    editingId?: string,
    linkedIncidentId?: string
  ) => {
    const now = new Date().toISOString();

    if (editingId) {
      setKnowledgeBase(
        safeKb.map(entry =>
          entry.id === editingId ? { ...entry, ...data, updatedAt: now } : entry
        )
      );
      showToast('Procedimento operacional atualizado!');
    } else {
      const newId = `kb-${Date.now()}`;
      const created: AssistKnowledgeEntry = {
        ...data,
        id: newId,
        usageCount: 0,
        createdAt: now,
        updatedAt: now
      };
      setKnowledgeBase([created, ...safeKb]);

      if (linkedIncidentId) {
        setIncidents(
          safeIncidents.map(inc =>
            inc.id === linkedIncidentId
              ? {
                  ...inc,
                  status: 'learned',
                  learnedKnowledgeId: newId,
                  resolvedAt: now,
                  updatedAt: now
                }
              : inc
          )
        );
        setMessages([
          ...safeMessages,
          {
            id: `msg-lrn-${Date.now()}`,
            sender: 'bot',
            kind: 'bot_system',
            text: `Aprendizado concluído: a solução "${created.code} — ${created.title}" foi incorporada à Base Técnica e já está disponível em todos os terminais da área.`,
            timestamp: now
          }
        ]);
        showToast('Solução salva! O Aptis Assist aprendeu permanentemente esta ocorrência.');
      } else {
        showToast('Novo guia operacional homologado na Base Técnica!');
      }
    }

    setKbFormState({ open: false, editing: null, teaching: null, popDraft: null });
  };

  const handleExportKnowledgeJson = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), knowledgeBase: safeKb }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aptis-assist-base-tecnica-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportKnowledgeJson = (incoming: AssistKnowledgeEntry[]) => {
    const map = new Map(safeKb.map(k => [k.id, k]));
    let added = 0;
    let updated = 0;
    for (const entry of incoming) {
      if (map.has(entry.id)) updated += 1;
      else added += 1;
      map.set(entry.id, entry);
    }
    setKnowledgeBase(Array.from(map.values()));
    return { added, updated };
  };

  const tabs: Array<{
    id: AssistTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    glowColor: string;
    beadGradient: string;
    badge?: number;
  }> = [
    {
      id: 'chat',
      label: 'Assistente de Campo',
      icon: MessageSquare,
      glowColor: 'rgba(6, 182, 212, 0.58)',
      beadGradient: 'linear-gradient(135deg, #22d3ee 0%, #2563eb 100%)'
    },
    {
      id: 'pendencies',
      label: 'Pendências & Aprendizado',
      icon: ClipboardList,
      glowColor: 'rgba(245, 158, 11, 0.58)',
      beadGradient: 'linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)',
      badge: openPendenciesCount
    },
    {
      id: 'knowledge',
      label: 'Base Técnica & POPs',
      icon: BookOpen,
      glowColor: 'rgba(16, 185, 129, 0.58)',
      beadGradient: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
      badge: scopedKb.length
    },
    {
      id: 'field_access',
      label: 'QR da Linha & Contatos',
      icon: Smartphone,
      glowColor: 'rgba(139, 92, 246, 0.58)',
      beadGradient: 'linear-gradient(135deg, #a78bfa 0%, #6d28d9 100%)'
    }
  ];

  const activeMeniscus = tabs.find(t => t.id === activeTab) || tabs[0];

  return (
    <div className="space-y-6 w-full pb-12">
      {/* 1. CABEÇALHO EXECUTIVO APTIS ASSIST */}
      <div
        className={`rounded-3xl p-6 relative overflow-hidden transition-all duration-500 ${
          tintedGlass ? 'aptis-glass-dark text-white' : 'aptis-glass-light text-slate-900'
        }`}
      >
        <div
          className="absolute -top-16 -right-12 w-72 h-72 rounded-full opacity-30 blur-3xl pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(6, 182, 212, 0.65) 0%, rgba(16, 185, 129, 0.25) 60%, transparent 75%)'
          }}
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                  tintedGlass
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/35'
                    : 'text-cyan-800 bg-cyan-50 border-cyan-200'
                }`}
              >
                <Bot className="w-3 h-3" /> Assistente Técnico de Chão de Fábrica • Zero Alucinação
              </span>
              <span className={`text-xs ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                Unidade: {currentTenant.name}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Aptis Assist • Guia de Resposta Rápida &amp; Sobrevivência Operacional
            </h1>
            <p
              className={`text-xs sm:text-sm mt-1 max-w-3xl ${
                tintedGlass ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              Diagnóstico imediato no posto por texto, voz ou foto, checklist passo a passo homologado, escalonamento em 1 toque no WhatsApp do gestor e aprendizado contínuo a cada ocorrência resolvida.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={`/assist/${currentTenant.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                tintedGlass
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/35'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
              }`}
              title="Abrir a tela mobile enxuta do operador da linha em nova aba"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Modo Celular da Linha
            </a>

            {canManage && (
              <button
                type="button"
                onClick={() =>
                  setKbFormState({
                    open: true,
                    editing: null,
                    teaching: null,
                    popDraft: null
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-white text-xs font-bold rounded-xl cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, #2563eb 0%, #06b6d4 100%)',
                  border: '1px solid rgba(165, 243, 252, 0.45)',
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.35), 0 8px 20px -4px rgba(37, 99, 235, 0.5)'
                }}
              >
                <Plus className="w-4 h-4" />
                Novo Guia Passo a Passo
              </button>
            )}
          </div>
        </div>

        {/* 4 KPIs de Suporte de Turno */}
        <div
          className={`relative z-10 grid grid-cols-2 md:grid-cols-4 gap-3.5 mt-6 pt-5 border-t ${
            tintedGlass ? 'border-white/[0.08]' : 'border-slate-200/80'
          }`}
        >
          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-cyan-400">
              <span>Guias Homologados</span>
              <BookOpen className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1.5">{scopedKb.length}</p>
            <span className="text-[10px] text-slate-400">procedimentos prontos</span>
          </div>

          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-400">
              <span>Aprendidos em Turno</span>
              <Sparkles className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1.5">{learnedCount}</p>
            <span className="text-[10px] text-slate-400">incorporados da operação</span>
          </div>

          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-amber-400">
              <span>Pendências Abertas</span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1.5">{openPendenciesCount}</p>
            <span className="text-[10px] text-slate-400">aguardando solução/ensino</span>
          </div>

          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-purple-400">
              <span>Consultas na Linha</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1.5">{totalConsultations}</p>
            <span className="text-[10px] text-slate-400">atendimentos instantâneos</span>
          </div>
        </div>
      </div>

      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            tintedGlass
              ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* 2. BARRA MENISCUS LIQUID BEAD + FILTRO DE SETOR */}
      <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3">
        <div className="relative inline-flex self-start max-w-full">
          <div
            className="absolute -inset-2 rounded-full blur-2xl opacity-45 pointer-events-none transition-all duration-500"
            style={{
              background: `radial-gradient(circle, ${activeMeniscus.glowColor} 0%, transparent 70%)`
            }}
          />

          <div className="aptis-meniscus-track rounded-3xl sm:rounded-full p-1.5 inline-flex flex-wrap items-center gap-1 relative z-10">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                    selected ? 'text-white scale-[1.02]' : 'text-slate-400 hover:text-slate-200'
                  }`}
                  style={
                    selected
                      ? {
                          background: tab.beadGradient,
                          boxShadow: `0 0 22px ${tab.glowColor}, inset 0 1.5px 1px rgba(255,255,255,0.65)`
                        }
                      : undefined
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                        selected ? 'bg-white/25 text-white' : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Seletor de Setor */}
        <div
          className={`flex items-center gap-2.5 px-3.5 py-2 rounded-2xl shrink-0 self-start 2xl:self-auto ${
            tintedGlass
              ? 'aptis-glass-subcard text-white'
              : 'bg-white border border-slate-200 shadow-2xs text-slate-800'
          }`}
        >
          <Building2 className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-xs font-bold uppercase tracking-wider">Setor:</span>
          <select
            value={sectorFilter}
            onChange={e => setSectorFilter(e.target.value)}
            className={`text-xs font-bold bg-transparent outline-none cursor-pointer ${
              tintedGlass ? 'text-cyan-300 [&>option]:bg-slate-900' : 'text-slate-900'
            }`}
          >
            <option value="all">Todas as Áreas Autorizadas</option>
            {activeSectorPool.map(sec => (
              <option key={sec.id} value={sec.id}>
                {sec.name} ({sec.code})
              </option>
            ))}
          </select>
          {isPlantAdmin && (
            <button
              type="button"
              onClick={() => setIsSectorModalOpen(true)}
              className="p-1 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
              title="Gerenciar Setores & Gestores"
            >
              <PlusCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 3. CONTEÚDO POR ABA */}
      {activeTab === 'chat' && (
        <AssistChatPanel
          messages={safeMessages}
          incidents={safeIncidents}
          equipments={safeConfig.equipments}
          selectedEquipment={selectedEquipment}
          onSelectEquipment={setSelectedEquipment}
          operatorName={effectiveUser.name}
          shiftLabel={selectedSectorObj ? selectedSectorObj.name : 'Planta Ativa'}
          onSendReport={handleSendReport}
          onMarkResolved={handleMarkResolved}
          onToggleStepCheck={handleToggleStepCheck}
          onPromoteSolution={handlePromoteSolution}
          onOpenEscalateFromMessage={handleOpenEscalateFromMessage}
          onOpenTeachFromIncidentId={incId => {
            const found = safeIncidents.find(i => i.id === incId);
            if (found) {
              setKbFormState({
                open: true,
                editing: null,
                teaching: found,
                popDraft: null
              });
            }
          }}
          onOpenPhoto={src => setLightboxSrc(src)}
          onClearChat={() => setMessages([createInitialWelcomeMessage()])}
          knowledgeCount={safeKb.length}
          tintedGlass={tintedGlass}
        />
      )}

      {activeTab === 'pendencies' && (
        <AssistPendenciesPanel
          incidents={scopedIncidents}
          knowledgeBase={safeKb}
          canTeach={canManage}
          onTeachIncident={inc =>
            setKbFormState({
              open: true,
              editing: null,
              teaching: inc,
              popDraft: null
            })
          }
          onEscalateIncident={inc =>
            setEscalationTarget({
              incidentId: inc.id,
              equipment: inc.equipment,
              sectorId: inc.sectorId || activeSectorPool[0]?.id || '',
              summaryText: inc.reportedText,
              attachments: inc.attachments,
              matchedKnowledgeId: inc.matchedKnowledgeId
            })
          }
          onOpenPhoto={src => setLightboxSrc(src)}
          onGoToChat={() => setActiveTab('chat')}
          tintedGlass={tintedGlass}
        />
      )}

      {activeTab === 'knowledge' && (
        <AssistKnowledgePanel
          entries={scopedKb}
          sectors={activeSectorPool}
          complianceDocs={Array.isArray(complianceDocs) ? complianceDocs : []}
          canManage={canManage}
          onCreateNew={() =>
            setKbFormState({
              open: true,
              editing: null,
              teaching: null,
              popDraft: null
            })
          }
          onCreateFromPopDraft={draft =>
            setKbFormState({
              open: true,
              editing: null,
              teaching: null,
              popDraft: draft
            })
          }
          onEdit={entry =>
            setKbFormState({
              open: true,
              editing: entry,
              teaching: null,
              popDraft: null
            })
          }
          onDelete={id => setKnowledgeBase(safeKb.filter(k => k.id !== id))}
          onExportJson={handleExportKnowledgeJson}
          onImportJson={handleImportKnowledgeJson}
          onOpenPhoto={src => setLightboxSrc(src)}
          tintedGlass={tintedGlass}
        />
      )}

      {activeTab === 'field_access' && (
        <AssistFieldAccessPanel
          tenantId={currentTenant.id}
          tenantName={currentTenant.name}
          sectors={activeSectorPool}
          config={safeConfig}
          onUpdateConfig={setConfig}
          onNotify={showToast}
          tintedGlass={tintedGlass}
        />
      )}

      {/* MODAIS */}
      <PlantSectorsManagerModal
        isOpen={isSectorModalOpen}
        onClose={() => setIsSectorModalOpen(false)}
        tenantName={currentTenant.name}
        tintedGlass={tintedGlass}
      />

      {escalationTarget && (
        <AssistEscalateModal
          key={`${escalationTarget.incidentId || escalationTarget.messageId || 'esc'}`}
          open={true}
          onClose={() => setEscalationTarget(null)}
          sectors={safePlantSectors}
          sectorContacts={safeConfig.sectorContacts}
          savedEmails={safeConfig.savedEmails}
          savedWhatsapps={safeConfig.savedWhatsapps}
          defaultSectorId={escalationTarget.sectorId}
          equipment={escalationTarget.equipment}
          summaryText={escalationTarget.summaryText}
          onConfirm={handleConfirmEscalation}
          tintedGlass={tintedGlass}
        />
      )}

      {kbFormState.open && (
        <AssistKnowledgeFormModal
          key={`${kbFormState.editing?.id || kbFormState.teaching?.id || kbFormState.popDraft?.code || 'new'}`}
          open={true}
          onClose={() =>
            setKbFormState({ open: false, editing: null, teaching: null, popDraft: null })
          }
          sectors={activeSectorPool}
          equipments={safeConfig.equipments}
          editingEntry={kbFormState.editing}
          teachingIncident={kbFormState.teaching}
          popDraft={kbFormState.popDraft}
          onSave={handleSaveKnowledge}
          tintedGlass={tintedGlass}
        />
      )}

      <AssistPhotoLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
}
