'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Mail,
  MessageCircle,
  MessageSquare,
  Volume2
} from 'lucide-react';
import {
  AssistIncident,
  AssistKnowledgeEntry,
  IncidentStatus
} from '../types';
import {
  buildEscalationReport,
  buildMailtoUrl,
  buildWhatsAppUrl,
  formatDateTimeShort,
  formatDuration
} from '../assist-media';

type FilterKey = 'all' | 'pending' | 'escalated' | 'learned';

const STATUS_LABELS: Record<IncidentStatus, string> = {
  pending: 'Aguardando solução',
  escalated: 'Escalonado ao gestor',
  resolved: 'Resolvido no chat',
  learned: 'Aprendido pelo sistema'
};

const PRIORITY_LABELS = {
  critica: 'Crítica (Linha parada)',
  alta: 'Alta',
  media: 'Média'
};

interface AssistPendenciesPanelProps {
  incidents: AssistIncident[];
  knowledgeBase: AssistKnowledgeEntry[];
  canTeach: boolean;
  onTeachIncident: (incident: AssistIncident) => void;
  onEscalateIncident: (incident: AssistIncident) => void;
  onOpenPhoto: (src: string) => void;
  onGoToChat: () => void;
  tintedGlass?: boolean;
}

export function AssistPendenciesPanel({
  incidents,
  knowledgeBase,
  canTeach,
  onTeachIncident,
  onEscalateIncident,
  onOpenPhoto,
  onGoToChat,
  tintedGlass = false
}: AssistPendenciesPanelProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const relevant = incidents.filter(i => i.status !== 'resolved');
    return {
      all: relevant.length,
      pending: relevant.filter(i => i.status === 'pending').length,
      escalated: relevant.filter(i => i.status === 'escalated').length,
      learned: relevant.filter(i => i.status === 'learned').length
    };
  }, [incidents]);

  const visibleIncidents = useMemo(() => {
    const relevant = incidents.filter(i => i.status !== 'resolved');
    if (filter === 'all') return relevant;
    return relevant.filter(i => i.status === filter);
  }, [incidents, filter]);

  const handleCopySummary = async (inc: AssistIncident) => {
    const lines = [
      `[${inc.id}] ${STATUS_LABELS[inc.status]}`,
      `Equipamento: ${inc.equipment}`,
      `Setor: ${inc.sectorName}`,
      `Operador: ${inc.operatorName} (${inc.shift})`,
      `Relato: ${inc.reportedText || 'Registro por áudio/foto'}`
    ];
    if (inc.escalatedManagerName) {
      lines.push(
        `Gestor acionado: ${inc.escalatedManagerName} · Urgência: ${PRIORITY_LABELS[inc.priority]}`
      );
    }
    if (inc.escalationNote) {
      lines.push(`Observação: ${inc.escalationNote}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedId(inc.id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // ignore
    }
  };

  const cardClass = tintedGlass
    ? 'aptis-glass-dark rounded-3xl p-5 border border-white/10 text-white'
    : 'aptis-glass-light bg-white rounded-3xl p-5 border border-slate-200 text-slate-900 shadow-2xs';

  return (
    <div className="space-y-5 w-full">
      {/* Barra de Filtro */}
      <div
        className={`rounded-2xl p-3.5 border flex flex-wrap items-center justify-between gap-3 ${
          tintedGlass
            ? 'aptis-glass-dark border-white/10 text-white'
            : 'aptis-glass-light bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Todas (${counts.all})` },
              { id: 'pending', label: `Pendentes (${counts.pending})` },
              { id: 'escalated', label: `Escalonadas (${counts.escalated})` },
              { id: 'learned', label: `Aprendidas (${counts.learned})` }
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                filter === tab.id
                  ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-xs'
                  : tintedGlass
                    ? 'bg-white/5 text-slate-300 hover:bg-white/10'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className={`text-xs ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
          Ao clicar em <strong>Registrar solução e ensinar</strong>, toda a área aprende a resposta permanentemente.
        </span>
      </div>

      {/* Lista de Ocorrências */}
      {visibleIncidents.length === 0 ? (
        <div className={`${cardClass} py-12 text-center space-y-3`}>
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
          <h3 className="text-base font-black">Nenhuma pendência neste filtro</h3>
          <p className={`text-xs max-w-md mx-auto ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            Sempre que um operador relatar uma falha inédita no turno ou escalonar um chamado com áudio/foto, ela aparecerá aqui para tratativa e aprendizado contínuo.
          </p>
          <button
            type="button"
            onClick={onGoToChat}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Ir para o Assistente de Campo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleIncidents.map(inc => {
            const learnedKb = knowledgeBase.find(k => k.id === inc.learnedKnowledgeId);
            const photos = (inc.attachments || []).filter(a => a.type === 'photo');
            const audios = (inc.attachments || []).filter(a => a.type === 'audio');

            const report = buildEscalationReport({
              incidentId: inc.id,
              sectorName: inc.sectorName,
              managerName: inc.escalatedManagerName || 'Gestor da Área',
              equipment: inc.equipment,
              priority: inc.priority,
              operatorName: inc.operatorName,
              shift: inc.shift,
              summaryText: inc.reportedText,
              note: inc.escalationNote,
              attachmentsCount: (inc.attachments || []).length
            });
            const waHref = inc.escalatedWhatsapp
              ? buildWhatsAppUrl(inc.escalatedWhatsapp, report.body)
              : '';
            const mailHref = inc.escalatedEmail
              ? buildMailtoUrl(inc.escalatedEmail, report.subject, report.body)
              : '';

            return (
              <article key={inc.id} className={`${cardClass} space-y-3.5`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold px-2.5 py-0.5 rounded-lg bg-white/10">
                      {inc.id}
                    </span>
                    <span className="font-semibold text-cyan-400">{inc.equipment}</span>
                    <span className="text-slate-400">• {inc.sectorName}</span>
                    <span className="text-slate-400 font-mono">
                      • {formatDateTimeShort(inc.createdAt)}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      inc.status === 'learned'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                        : inc.status === 'escalated'
                          ? 'bg-orange-500/20 text-orange-300 border-orange-500/35'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                    }`}
                  >
                    {inc.status === 'learned' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : inc.status === 'escalated' ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    {STATUS_LABELS[inc.status]}
                  </span>
                </div>

                <div>
                  <p className="text-sm font-bold leading-relaxed">
                    {inc.reportedText || 'Ocorrência registrada com mídia de campo (áudio/foto).'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Reportado por <strong>{inc.operatorName}</strong> • {inc.shift} • Prioridade{' '}
                    <strong>{PRIORITY_LABELS[inc.priority]}</strong>
                  </p>
                </div>

                {(inc.escalatedManagerName || inc.escalatedWhatsapp || inc.escalatedEmail) && (
                  <div
                    className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                      tintedGlass
                        ? 'bg-orange-500/10 border-orange-500/25 text-orange-100'
                        : 'bg-orange-50 border-orange-200 text-orange-900'
                    }`}
                  >
                    <div>
                      <strong>Escalonado para:</strong> {inc.escalatedManagerName || 'Gestor'}
                      {inc.escalatedWhatsapp ? ` • WhatsApp: ${inc.escalatedWhatsapp}` : ''}
                      {inc.escalatedEmail ? ` • E-mail: ${inc.escalatedEmail}` : ''}
                    </div>
                    {inc.escalationNote && <div>Obs.: {inc.escalationNote}</div>}

                    {(waHref || mailHref) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Disparar no WhatsApp
                          </a>
                        )}
                        {mailHref && (
                          <a
                            href={mailHref}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold inline-flex items-center gap-1.5"
                          >
                            <Mail className="w-3.5 h-3.5 text-amber-400" />
                            Enviar E-mail
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Evidências de Foto e Áudio */}
                {(photos.length > 0 || audios.length > 0) && (
                  <div className="space-y-2">
                    {photos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {photos.map(p => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onOpenPhoto(p.dataUrl)}
                            className="rounded-xl overflow-hidden border border-white/15 cursor-pointer"
                          >
                            <img src={p.dataUrl} alt="Evidência" className="w-24 h-20 object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                    {audios.map(aud => (
                      <div
                        key={aud.id}
                        className={`p-2.5 rounded-xl border space-y-1 ${
                          tintedGlass ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <span className="text-[11px] font-semibold flex items-center gap-1.5">
                          <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                          Áudio de campo ({formatDuration(aud.durationSec || 1)})
                        </span>
                        <audio controls src={aud.dataUrl} className="w-full max-w-md h-8" />
                      </div>
                    ))}
                  </div>
                )}

                {inc.status === 'learned' && learnedKb ? (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs">
                    <strong>Incorporado à Base Técnica:</strong> [{learnedKb.code}] {learnedKb.title}
                  </div>
                ) : (
                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
                    {canTeach && (
                      <button
                        type="button"
                        onClick={() => onTeachIncident(inc)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Registrar Solução e Ensinar Sistema
                      </button>
                    )}

                    {inc.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => onEscalateIncident(inc)}
                        className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/35 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        Escalonar ao Gestor
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopySummary(inc)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        tintedGlass
                          ? 'aptis-glass-subcard border-white/10 text-slate-200'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {copiedId === inc.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copiar Resumo
                        </>
                      )}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
