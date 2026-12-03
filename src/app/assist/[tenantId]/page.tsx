'use client';

import React, { use, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DEFAULT_PLANT_SECTORS, PlantSector } from '@/types/sectors';
import {
  AssistChatMessage,
  AssistConfig,
  AssistIncident,
  AssistKnowledgeEntry,
  EscalationConfirmationResult,
  IncidentPriority,
  MediaAttachment
} from '@/modules/aptis-assist/types';
import {
  DEFAULT_ASSIST_CONFIG,
  INITIAL_ASSIST_KNOWLEDGE_BASE,
  createInitialWelcomeMessage
} from '@/modules/aptis-assist/mock-data';
import { matchAssistKnowledgeBase } from '@/modules/aptis-assist/assist-matcher';
import { generateIncidentCode } from '@/modules/aptis-assist/assist-media';
import { AssistChatPanel } from '@/modules/aptis-assist/components/AssistChatPanel';
import {
  AssistEscalateModal,
  AssistPhotoLightbox
} from '@/modules/aptis-assist/components/AssistModals';
import { Bot, KeyRound, ShieldCheck, Wifi, WifiOff } from 'lucide-react';

export default function PublicFieldAssistPage({
  params,
  searchParams
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ sector?: string }>;
}) {
  const { tenantId } = use(params);
  const { sector: initialSectorParam } = use(searchParams);

  const [isOnline, setIsOnline] = useState(true);
  const [sectors, setSectors] = useState<PlantSector[]>(DEFAULT_PLANT_SECTORS);
  const [knowledgeBase, setKnowledgeBase] = useState<AssistKnowledgeEntry[]>(
    INITIAL_ASSIST_KNOWLEDGE_BASE
  );
  const [incidents, setIncidents] = useState<AssistIncident[]>([]);
  const [config, setConfig] = useState<AssistConfig>(DEFAULT_ASSIST_CONFIG);
  const [messages, setMessages] = useState<AssistChatMessage[]>([
    createInitialWelcomeMessage()
  ]);

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlocked, setUnlocked] = useState(false);

  const [operatorName, setOperatorName] = useState('Operador de Turno');
  const [shift, setShift] = useState('Turno A (06h–14h)');
  const [selectedEquipment, setSelectedEquipment] = useState(
    DEFAULT_ASSIST_CONFIG.equipments[0]
  );

  const [escalationTarget, setEscalationTarget] = useState<{
    incidentId?: string;
    messageId?: string;
    equipment: string;
    sectorId: string;
    summaryText: string;
    attachments: MediaAttachment[];
    matchedKnowledgeId?: string;
  } | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  useEffect(() => {
    const updateNet = () => setIsOnline(navigator.onLine);
    updateNet();
    window.addEventListener('online', updateNet);
    window.addEventListener('offline', updateNet);
    return () => {
      window.removeEventListener('online', updateNet);
      window.removeEventListener('offline', updateNet);
    };
  }, []);

  // Sincronização inicial com Supabase + fallback local offline
  useEffect(() => {
    let active = true;

    async function loadFieldData() {
      // 1. Cache local offline imediato
      try {
        const localKb = localStorage.getItem(`aptis_${tenantId}_aptis-assist_knowledge_base`);
        if (localKb) setKnowledgeBase(JSON.parse(localKb));
        const localInc = localStorage.getItem(`aptis_${tenantId}_aptis-assist_incidents`);
        if (localInc) setIncidents(JSON.parse(localInc));
        const localCfg = localStorage.getItem(`aptis_${tenantId}_aptis-assist_config`);
        if (localCfg) {
          const parsedCfg: AssistConfig = JSON.parse(localCfg);
          setConfig(parsedCfg);
          if (!parsedCfg.requirePinOnMobile) setUnlocked(true);
        }
        const savedUnlock = sessionStorage.getItem(`aptis_assist_pin_ok_${tenantId}`);
        if (savedUnlock === 'true') setUnlocked(true);
      } catch {
        // ignore
      }

      // 2. Nuvem Supabase (`tenant_tool_data`)
      try {
        const ids = [
          `${tenantId}:aptis-assist:knowledge_base`,
          `${tenantId}:aptis-assist:incidents`,
          `${tenantId}:aptis-assist:config`,
          `${tenantId}:plant-core:sectors`
        ];
        const { data, error } = await supabase
          .from('tenant_tool_data')
          .select('id, data')
          .in('id', ids);

        if (!active || error || !data) return;

        for (const row of data) {
          if (row.id.endsWith(':knowledge_base') && Array.isArray(row.data)) {
            setKnowledgeBase(row.data as AssistKnowledgeEntry[]);
            localStorage.setItem(
              `aptis_${tenantId}_aptis-assist_knowledge_base`,
              JSON.stringify(row.data)
            );
          } else if (row.id.endsWith(':incidents') && Array.isArray(row.data)) {
            setIncidents(row.data as AssistIncident[]);
            localStorage.setItem(
              `aptis_${tenantId}_aptis-assist_incidents`,
              JSON.stringify(row.data)
            );
          } else if (row.id.endsWith(':config') && row.data && typeof row.data === 'object') {
            const cfg = { ...DEFAULT_ASSIST_CONFIG, ...(row.data as AssistConfig) };
            setConfig(cfg);
            if (!cfg.requirePinOnMobile) setUnlocked(true);
            localStorage.setItem(`aptis_${tenantId}_aptis-assist_config`, JSON.stringify(cfg));
          } else if (row.id.endsWith(':sectors') && Array.isArray(row.data) && row.data.length > 0) {
            setSectors(row.data as PlantSector[]);
          }
        }
      } catch {
        // Operação segue 100% funcional via cache offline!
      }
    }

    loadFieldData();
    return () => {
      active = false;
    };
  }, [tenantId]);

  const persistIncidentsToCloud = async (nextIncidents: AssistIncident[]) => {
    setIncidents(nextIncidents);
    try {
      localStorage.setItem(
        `aptis_${tenantId}_aptis-assist_incidents`,
        JSON.stringify(nextIncidents)
      );
      await supabase.from('tenant_tool_data').upsert({
        id: `${tenantId}:aptis-assist:incidents`,
        tenant_id: tenantId,
        tool_id: 'aptis-assist',
        data_key: 'incidents',
        data: nextIncidents,
        updated_at: new Date().toISOString()
      });
    } catch {
      // Mantém salvo localmente se sem sinal no galpão
    }
  };

  const handleUnlockPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === (config.fieldPin || '2026')) {
      setUnlocked(true);
      setPinError('');
      try {
        sessionStorage.setItem(`aptis_assist_pin_ok_${tenantId}`, 'true');
      } catch {}
    } else {
      setPinError('PIN operacional incorreto. Consulte a placa afixada no posto.');
    }
  };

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
      ? matchAssistKnowledgeBase(searchableText, knowledgeBase, equipment)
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
      setMessages(prev => [...prev, operatorMsg, botMsg]);
    } else {
      const targetSector =
        sectors.find(s => s.id === initialSectorParam) || sectors[0];
      const incidentId = generateIncidentCode(incidents.length);
      const newInc: AssistIncident = {
        id: incidentId,
        reportedText:
          searchableText || 'Ocorrência registrada com mídia de campo (áudio/foto).',
        attachments,
        equipment,
        sectorId: targetSector?.id,
        sectorName: targetSector?.name || 'Chão de Fábrica',
        operatorName,
        shift,
        status: 'pending',
        priority: 'alta',
        createdAt: now,
        updatedAt: now
      };
      void persistIncidentsToCloud([newInc, ...incidents]);

      const botPending: AssistChatMessage = {
        id: `msg-bot-${Date.now() + 1}`,
        sender: 'bot',
        kind: 'bot_pending',
        text: 'Procedimento ainda não cadastrado na base local. O chamado já foi enviado para a fila do seu gestor! Toque abaixo se desejar disparar também no WhatsApp agora.',
        equipment,
        sectorId: newInc.sectorId,
        sectorName: newInc.sectorName,
        incidentId,
        timestamp: new Date(Date.now() + 100).toISOString()
      };
      setMessages(prev => [...prev, operatorMsg, botPending]);
    }
  };

  if (config.requirePinOnMobile && !unlocked) {
    return (
      <div className="min-h-screen bg-[#060913] text-white flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-3xl aptis-glass-dark border border-white/10 p-6 space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl mx-auto bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 flex items-center justify-center">
            <Bot className="w-7 h-7" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
              Terminal Operacional de Linha
            </span>
            <h1 className="text-xl font-black mt-1">Aptis Assist</h1>
            <p className="text-xs text-slate-400 mt-1">
              Digite o PIN da operação informado na placa da máquina para abrir o assistente técnico.
            </p>
          </div>

          <form onSubmit={handleUnlockPin} className="space-y-3 text-left">
            <div>
              <label className="block text-xs font-bold mb-1 text-slate-300">Seu Nome / Crachá</label>
              <input
                type="text"
                value={operatorName}
                onChange={e => setOperatorName(e.target.value)}
                className="w-full aptis-glass-input rounded-xl px-3.5 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-slate-300">Turno</label>
              <select
                value={shift}
                onChange={e => setShift(e.target.value)}
                className="w-full aptis-glass-input rounded-xl px-3.5 py-2.5 text-xs text-white [&>option]:bg-slate-900"
              >
                <option value="Turno A (06h–14h)">Turno A (06h–14h)</option>
                <option value="Turno B (14h–22h)">Turno B (14h–22h)</option>
                <option value="Turno C (22h–06h)">Turno C (22h–06h)</option>
                <option value="Administrativo">Administrativo</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-slate-300">PIN da Área *</label>
              <input
                type="password"
                inputMode="numeric"
                required
                placeholder="••••"
                value={pinInput}
                onChange={e => setPinInput(e.target.value)}
                className="w-full aptis-glass-input rounded-xl px-3.5 py-2.5 text-center text-base font-mono tracking-widest text-white"
              />
            </div>

            {pinError && <p className="text-xs text-rose-400 font-semibold">{pinError}</p>}

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              Liberar Assistente de Turno
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060913] text-white p-3 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <header className="rounded-2xl aptis-glass-dark border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm font-black leading-tight">Aptis Assist • Chão de Fábrica</h1>
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                Procedimentos Homologados
              </span>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 border ${
              isOnline
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {isOnline ? 'Sincronizado' : 'Modo Offline'}
          </span>
        </header>

        <AssistChatPanel
          messages={messages}
          incidents={incidents}
          equipments={config.equipments}
          selectedEquipment={selectedEquipment}
          onSelectEquipment={setSelectedEquipment}
          operatorName={operatorName}
          shiftLabel={shift}
          onSendReport={handleSendReport}
          onMarkResolved={messageId => {
            setMessages(prev =>
              prev.map(m => (m.id === messageId ? { ...m, resolvedViaBot: true } : m))
            );
          }}
          onToggleStepCheck={(messageId, stepIndex) => {
            setMessages(prev =>
              prev.map(m => {
                if (m.id !== messageId) return m;
                const cur = m.checkedSteps || [];
                return {
                  ...m,
                  checkedSteps: cur.includes(stepIndex)
                    ? cur.filter(i => i !== stepIndex)
                    : [...cur, stepIndex]
                };
              })
            );
          }}
          onPromoteSolution={(messageId, matchIndex) => {
            setMessages(prev =>
              prev.map(m => {
                if (m.id !== messageId || !m.matches) return m;
                const chosen = m.matches[matchIndex];
                if (!chosen) return m;
                return {
                  ...m,
                  matches: [chosen, ...m.matches.filter((_, idx) => idx !== matchIndex)],
                  checkedSteps: []
                };
              })
            );
          }}
          onOpenEscalateFromMessage={botMsg => {
            const idx = messages.findIndex(m => m.id === botMsg.id);
            const prevOp =
              idx > 0 && messages[idx - 1].sender === 'operator'
                ? messages[idx - 1]
                : undefined;
            setEscalationTarget({
              incidentId: botMsg.incidentId,
              messageId: botMsg.id,
              equipment: botMsg.equipment || selectedEquipment,
              sectorId:
                botMsg.sectorId || initialSectorParam || sectors[0]?.id || '',
              summaryText: prevOp?.text || botMsg.text,
              attachments: prevOp?.attachments || [],
              matchedKnowledgeId: botMsg.matches?.[0]?.entry.id
            });
          }}
          onOpenPhoto={src => setLightboxSrc(src)}
          onClearChat={() => setMessages([createInitialWelcomeMessage()])}
          knowledgeCount={knowledgeBase.length}
          tintedGlass={true}
        />
      </div>

      {escalationTarget && (
        <AssistEscalateModal
          open={true}
          onClose={() => setEscalationTarget(null)}
          sectors={sectors}
          sectorContacts={config.sectorContacts}
          savedEmails={config.savedEmails}
          savedWhatsapps={config.savedWhatsapps}
          defaultSectorId={escalationTarget.sectorId}
          equipment={escalationTarget.equipment}
          summaryText={escalationTarget.summaryText}
          onConfirm={({
            sectorId,
            sectorName,
            managerName,
            priority,
            note,
            email,
            whatsapp
          }): EscalationConfirmationResult => {
            const now = new Date().toISOString();
            const finalId =
              escalationTarget.incidentId || generateIncidentCode(incidents.length);
            const exists = incidents.some(i => i.id === finalId);
            const nextList: AssistIncident[] = exists
              ? incidents.map(i =>
                  i.id === finalId
                    ? {
                        ...i,
                        sectorId,
                        sectorName,
                        priority,
                        status: 'escalated',
                        escalatedManagerName: managerName,
                        escalatedEmail: email,
                        escalatedWhatsapp: whatsapp,
                        escalationNote: note,
                        escalatedAt: now,
                        updatedAt: now
                      }
                    : i
                )
              : [
                  {
                    id: finalId,
                    reportedText: escalationTarget.summaryText,
                    attachments: escalationTarget.attachments,
                    equipment: escalationTarget.equipment,
                    sectorId,
                    sectorName,
                    operatorName,
                    shift,
                    status: 'escalated',
                    priority: priority as IncidentPriority,
                    escalatedManagerName: managerName,
                    escalatedEmail: email,
                    escalatedWhatsapp: whatsapp,
                    escalationNote: note,
                    escalatedAt: now,
                    createdAt: now,
                    updatedAt: now
                  },
                  ...incidents
                ];

            void persistIncidentsToCloud(nextList);

            return {
              incidentId: finalId,
              sectorName,
              managerName,
              equipment: escalationTarget.equipment,
              priority,
              operatorName,
              shift,
              summaryText: escalationTarget.summaryText,
              note,
              email,
              whatsapp,
              attachmentsCount: escalationTarget.attachments.length
            };
          }}
          tintedGlass={true}
        />
      )}

      <AssistPhotoLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
}
