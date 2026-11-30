'use client';

import React, { useMemo, useState } from 'react';
import type { User } from '@/types';
import type { PlantSector } from '@/types/sectors';
import {
  KaizenAreaWorkspaceTab,
  KaizenCategory,
  KaizenChallenge,
  KaizenLevel,
  KaizenPriority,
  KaizenProject,
  KaizenTimelineUpdate,
  KaizenWorkflowStatus
} from '../types';
import {
  KAIZEN_CATEGORY_META,
  PRIORITY_META,
  WORKFLOW_STATUS_META,
  formatCurrencyBRL,
  formatNowBR,
  getEffectiveProgress,
  getEffectiveRealizedSavings,
  getEffortScore,
  getImpactScore,
  getMySubmittedKaizens,
  isKaizenCompleted,
  mapWorkflowStatusToStage,
  resolveWorkflowStatus
} from '../kaizen-helpers';
import { KaizenLevelBadge } from './KaizenLevelBadge';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Building2,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Edit3,
  FileText,
  Filter,
  Globe,
  Lightbulb,
  Lock,
  MessageSquare,
  PlayCircle,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Target,
  UserCheck
} from 'lucide-react';

const getTodayIso = () => new Date().toISOString().split('T')[0];
const getFutureIso = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
const makeUid = (prefix: string) =>
  `${prefix}-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`;

interface KaizenAreaWorkspaceProps {
  allProjects: KaizenProject[];
  scopedProjects: KaizenProject[];
  plantSectors: PlantSector[];
  allowedSectors: PlantSector[];
  challenges: KaizenChallenge[];
  effectiveUser: User;
  tenantId: string;
  canManageScope: boolean;
  activeSubTab: KaizenAreaWorkspaceTab;
  onChangeSubTab: (tab: KaizenAreaWorkspaceTab) => void;
  selectedProjectId: string | null;
  onSelectProjectId: (id: string | null) => void;
  preselectedChallenge: KaizenChallenge | null;
  onClearPreselectedChallenge: () => void;
  onAddProject: (project: KaizenProject) => void;
  onUpdateProject: (project: KaizenProject) => void;
  onPublishToFeed: (projectId: string) => void;
  onOpenA3: (project: KaizenProject, readOnly: boolean) => void;
  onNotify: (message: string) => void;
  tintedGlass?: boolean;
}

export function KaizenAreaWorkspace({
  allProjects,
  scopedProjects,
  plantSectors,
  allowedSectors,
  challenges,
  effectiveUser,
  tenantId,
  canManageScope,
  activeSubTab,
  onChangeSubTab,
  selectedProjectId,
  onSelectProjectId,
  preselectedChallenge,
  onClearPreselectedChallenge,
  onAddProject,
  onUpdateProject,
  onPublishToFeed,
  onOpenA3,
  onNotify,
  tintedGlass = false
}: KaizenAreaWorkspaceProps) {
  // Controle de edição/reenvio de ideia pelo colaborador
  const [editingRevisionId, setEditingRevisionId] = useState<string | null>(null);
  const [myListMode, setMyListMode] = useState<'mine' | 'scope_feedbacks'>('mine');
  const [showArchivedInTriage, setShowArchivedInTriage] = useState(false);
  const [execFilter, setExecFilter] = useState<'active' | 'all'>('all');

  const editingProject = useMemo(
    () => (editingRevisionId ? allProjects.find(p => p.id === editingRevisionId) || null : null),
    [editingRevisionId, allProjects]
  );

  // Filas operacionais da área selecionada
  const triageQueue = useMemo(
    () =>
      scopedProjects.filter(p => {
        const wf = resolveWorkflowStatus(p);
        if (showArchivedInTriage && wf === 'arquivada') return true;
        return wf === 'nova' || wf === 'em_triagem' || wf === 'revisao_solicitada';
      }),
    [scopedProjects, showArchivedInTriage]
  );

  const approvalQueue = useMemo(
    () => scopedProjects.filter(p => resolveWorkflowStatus(p) === 'aguardando_aprovacao'),
    [scopedProjects]
  );

  const executionQueue = useMemo(
    () =>
      scopedProjects.filter(p => {
        const wf = resolveWorkflowStatus(p);
        if (execFilter === 'active') {
          return wf === 'aprovada_execucao' || wf === 'em_execucao';
        }
        return wf === 'aprovada_execucao' || wf === 'em_execucao' || wf === 'concluida';
      }),
    [scopedProjects, execFilter]
  );

  const mySubmittedIdeas = useMemo(
    () => getMySubmittedKaizens(allProjects, effectiveUser),
    [allProjects, effectiveUser]
  );

  const scopeFeedbackIdeas = useMemo(
    () => scopedProjects.filter(p => Boolean(p.customFeedback) || resolveWorkflowStatus(p) === 'revisao_solicitada'),
    [scopedProjects]
  );

  const displayedAuthorCards =
    myListMode === 'mine' && mySubmittedIdeas.length > 0
      ? mySubmittedIdeas
      : myListMode === 'mine' && mySubmittedIdeas.length === 0
        ? scopeFeedbackIdeas.slice(0, 6)
        : scopeFeedbackIdeas;

  const activeTriageItem = useMemo(
    () => triageQueue.find(p => p.id === selectedProjectId) || triageQueue[0] || null,
    [triageQueue, selectedProjectId]
  );

  const activeApprovalItem = useMemo(
    () => approvalQueue.find(p => p.id === selectedProjectId) || approvalQueue[0] || null,
    [approvalQueue, selectedProjectId]
  );

  const activeExecutionItem = useMemo(
    () => executionQueue.find(p => p.id === selectedProjectId) || executionQueue[0] || null,
    [executionQueue, selectedProjectId]
  );

  const subTabs: Array<{
    id: KaizenAreaWorkspaceTab;
    label: string;
    badge?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'submeter',
      label: '1. Submeter Ideia',
      badge: mySubmittedIdeas.filter(p => resolveWorkflowStatus(p) === 'revisao_solicitada').length || undefined,
      icon: Lightbulb
    },
    {
      id: 'triagem',
      label: '2. Triagem da Área',
      badge: triageQueue.length,
      icon: ClipboardCheck
    },
    {
      id: 'aprovacao',
      label: '3. Área de Aprovação',
      badge: approvalQueue.length,
      icon: ShieldCheck
    },
    {
      id: 'execucao',
      label: '4. Execução, Marcos & A3',
      badge: executionQueue.filter(p => !isKaizenCompleted(p)).length,
      icon: PlayCircle
    }
  ];

  const cardClass = tintedGlass
    ? 'aptis-glass-dark rounded-3xl p-5 border border-white/10 text-white'
    : 'aptis-glass-light bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs text-slate-900';

  const formResetKey = `${editingProject?.id || 'new'}-${preselectedChallenge?.id || 'none'}`;

  return (
    <div className="space-y-5 w-full">
      {/* BARRA INTERNA DE 4 ETAPAS OPERACIONAIS DA ÁREA */}
      <div
        className={`rounded-2xl p-2 border flex flex-wrap items-center justify-between gap-2 ${
          tintedGlass
            ? 'aptis-glass-dark border-white/10 text-white'
            : 'aptis-glass-light bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {subTabs.map(tab => {
            const Icon = tab.icon;
            const isSelected = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-sm'
                    : tintedGlass
                      ? 'text-slate-300 hover:text-white hover:bg-white/5'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      isSelected
                        ? 'bg-white/25 text-white'
                        : tintedGlass
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className={`px-3 py-1 text-[11px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
          Usuário: <strong className={tintedGlass ? 'text-white' : 'text-slate-800'}>{effectiveUser.name}</strong>
        </div>
      </div>

      {/* =====================================================================
          SUB-ABA 1: SUBMETER IDEIA + FEEDBACKS AO COLABORADOR
         ===================================================================== */}
      {activeSubTab === 'submeter' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className={`xl:col-span-7 ${cardClass}`}>
            <IdeaSubmissionForm
              key={formResetKey}
              plantSectors={plantSectors}
              allowedSectors={allowedSectors}
              challenges={challenges}
              effectiveUser={effectiveUser}
              tenantId={tenantId}
              editingProject={editingProject}
              preselectedChallenge={preselectedChallenge}
              onCancelEdit={() => {
                setEditingRevisionId(null);
                onClearPreselectedChallenge();
              }}
              onSubmitNew={proj => {
                onAddProject(proj);
                onClearPreselectedChallenge();
                onNotify(
                  `Ideia "${proj.title}" enviada com sucesso para a fila de Triagem de ${proj.sector}!`
                );
              }}
              onSubmitRevision={updated => {
                onUpdateProject(updated);
                setEditingRevisionId(null);
                onNotify(`Ideia "${updated.title}" ajustada e reenviada para Triagem da área!`);
              }}
              tintedGlass={tintedGlass}
            />
          </div>

          {/* COLUNA DIREITA: MINHAS IDEIAS SUBMETIDAS & FEEDBACKS PERSONALIZADOS */}
          <div className={`xl:col-span-5 ${cardClass} flex flex-col`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-cyan-400" />
                  Acompanhamento &amp; Feedbacks do Gestor
                </h3>
                <p className={`text-xs mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                  Retornos personalizados da liderança sobre suas ideias e solicitações de revisão.
                </p>
              </div>

              <div
                className={`inline-flex rounded-xl p-0.5 border text-[11px] font-bold ${
                  tintedGlass ? 'bg-slate-950/70 border-white/10' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMyListMode('mine')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    myListMode === 'mine'
                      ? 'bg-blue-600 text-white'
                      : tintedGlass
                        ? 'text-slate-300'
                        : 'text-slate-600'
                  }`}
                >
                  Minhas ({mySubmittedIdeas.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMyListMode('scope_feedbacks')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    myListMode === 'scope_feedbacks'
                      ? 'bg-blue-600 text-white'
                      : tintedGlass
                        ? 'text-slate-300'
                        : 'text-slate-600'
                  }`}
                >
                  Pareceres ({scopeFeedbackIdeas.length})
                </button>
              </div>
            </div>

            {myListMode === 'mine' && mySubmittedIdeas.length === 0 && displayedAuthorCards.length > 0 && (
              <div
                className={`mb-3 p-2.5 rounded-xl border text-[11px] ${
                  tintedGlass
                    ? 'bg-cyan-500/10 border-cyan-500/25 text-cyan-200'
                    : 'bg-cyan-50 border-cyan-200 text-cyan-800'
                }`}
              >
                Você ainda não enviou ideias com seu usuário atual. Abaixo estão os pareceres recentes registrados no seu escopo:
              </div>
            )}

            <div className="space-y-3 overflow-y-auto max-h-[640px] pr-1 flex-1">
              {displayedAuthorCards.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 space-y-2">
                  <Sparkles className="w-8 h-8 mx-auto text-cyan-400 opacity-75" />
                  <p>Nenhuma ideia registrada ainda. Preencha o formulário ao lado para iniciar!</p>
                </div>
              ) : (
                displayedAuthorCards.map(idea => {
                  const wf = resolveWorkflowStatus(idea);
                  const wfMeta = WORKFLOW_STATUS_META[wf];
                  const canRevise = wf === 'revisao_solicitada' || wf === 'nova';

                  return (
                    <div
                      key={idea.id}
                      className={`p-4 rounded-2xl border space-y-2.5 transition-all ${
                        tintedGlass
                          ? 'aptis-glass-subcard border-white/10'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            tintedGlass ? wfMeta.darkBadge : wfMeta.lightBadge
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${wfMeta.dot}`} />
                          {wfMeta.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{idea.createdAt}</span>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold leading-snug">{idea.title}</h4>
                        <p className={`text-[11px] mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                          Setor destino: <strong>{idea.sector}</strong> • Autor:{' '}
                          <strong>{idea.authorName || idea.leaderName}</strong>
                        </p>
                      </div>

                      {idea.customFeedback ? (
                        <div
                          className={`p-3 rounded-xl border text-xs space-y-1 ${
                            wf === 'revisao_solicitada'
                              ? tintedGlass
                                ? 'bg-amber-500/15 border-amber-500/35 text-amber-100'
                                : 'bg-amber-50 border-amber-200 text-amber-900'
                              : tintedGlass
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-slate-200'
                                : 'bg-white border-emerald-200 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider opacity-80">
                            <span>Feedback da Liderança ({idea.feedbackAuthorName || 'Gestor'})</span>
                            {idea.feedbackUpdatedAt && <span>{idea.feedbackUpdatedAt}</span>}
                          </div>
                          <p className="leading-relaxed">{idea.customFeedback}</p>
                        </div>
                      ) : (
                        <p className="text-[11px] italic text-slate-400">
                          Aguardando parecer de triagem do gestor responsável pelo setor.
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] font-mono text-slate-400">
                          Avanço: {getEffectiveProgress(idea)}% • {formatCurrencyBRL(idea.estimatedSavingsAnnual)}/ano
                        </span>

                        {canRevise && (
                          <button
                            type="button"
                            onClick={() => setEditingRevisionId(idea.id)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            Editar &amp; Reenviar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* BLOQUEIO DE GOVERNANÇA NAS FILAS DE GESTÃO SE COLABORADOR SEM SETOR */}
      {activeSubTab !== 'submeter' && !canManageScope && (
        <div className={`${cardClass} py-12 text-center space-y-3`}>
          <div className="w-12 h-12 rounded-2xl mx-auto bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-black">Fila Exclusiva da Liderança da Área</h3>
          <p className={`text-xs max-w-lg mx-auto ${tintedGlass ? 'text-slate-300' : 'text-slate-600'}`}>
            As etapas de Triagem Técnica, Aprovação de Orçamento e Gestão de Execução são restritas aos gestores responsáveis pelo setor. Você pode enviar ideias e acompanhar feedbacks na aba <strong>1. Submeter Ideia</strong>.
          </p>
        </div>
      )}

      {/* =====================================================================
          SUB-ABA 2: TRIAGEM DA ÁREA
         ===================================================================== */}
      {activeSubTab === 'triagem' && canManageScope && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Fila à Esquerda */}
          <div className={`xl:col-span-5 ${cardClass} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-blue-400" />
                  Fila de Triagem Técnica ({triageQueue.length})
                </h3>
                <p className={`text-[11px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                  Calibre impacto/esforço e envie feedback personalizado ao autor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowArchivedInTriage(v => !v)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  showArchivedInTriage
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                    : tintedGlass
                      ? 'bg-white/5 text-slate-400 border-white/10'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                <Filter className="w-3 h-3 inline mr-1" />
                {showArchivedInTriage ? 'Ocultar Arquivadas' : 'Ver Arquivadas'}
              </button>
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {triageQueue.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Nenhuma ideia aguardando triagem neste setor.
                </div>
              ) : (
                triageQueue.map(item => {
                  const wf = resolveWorkflowStatus(item);
                  const wfMeta = WORKFLOW_STATUS_META[wf];
                  const isSelected = activeTriageItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectProjectId(item.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all space-y-1.5 cursor-pointer ${
                        isSelected
                          ? tintedGlass
                            ? 'bg-blue-500/15 border-blue-400/60 shadow-md'
                            : 'bg-blue-50/80 border-blue-500 shadow-xs'
                          : tintedGlass
                            ? 'aptis-glass-subcard border-white/10 hover:border-white/25'
                            : 'bg-white border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            tintedGlass ? wfMeta.darkBadge : wfMeta.lightBadge
                          }`}
                        >
                          {wfMeta.shortLabel}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          Imp {getImpactScore(item)} × Esf {getEffortScore(item)}
                        </span>
                      </div>
                      <div className="font-bold text-xs leading-snug">{item.title}</div>
                      <div className={`text-[11px] flex items-center justify-between ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                        <span>{item.authorName || item.leaderName} • {item.sector}</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {formatCurrencyBRL(item.estimatedSavingsAnnual, true)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Painel de Decisão de Triagem à Direita */}
          <div className={`xl:col-span-7 ${cardClass}`}>
            {activeTriageItem ? (
              <TriageDecisionPanel
                key={`${activeTriageItem.id}-${activeTriageItem.updatedAt || activeTriageItem.workflowStatus || ''}`}
                project={activeTriageItem}
                effectiveUser={effectiveUser}
                onSaveDecision={(updated, toastMsg) => {
                  onUpdateProject(updated);
                  onNotify(toastMsg);
                }}
                onOpenA3={() => onOpenA3(activeTriageItem, false)}
                tintedGlass={tintedGlass}
              />
            ) : (
              <div className="py-16 text-center text-xs text-slate-400">
                Selecione uma ideia da fila ao lado para realizar a triagem técnica.
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-ABA 3: ÁREA DE APROVAÇÃO (CAPEX, RESPONSÁVEL & PRAZO)
         ===================================================================== */}
      {activeSubTab === 'aprovacao' && canManageScope && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className={`xl:col-span-5 ${cardClass} space-y-3`}>
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-purple-400" />
                Aguardando Aprovação Gerencial ({approvalQueue.length})
              </h3>
              <p className={`text-[11px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                Valide orçamento, payback, responsável de execução e prazo alvo.
              </p>
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {approvalQueue.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Nenhuma proposta pendente de aprovação no momento.
                </div>
              ) : (
                approvalQueue.map(item => {
                  const isSelected = activeApprovalItem?.id === item.id;
                  const prio = item.priority || 'media';
                  const prioMeta = PRIORITY_META[prio];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectProjectId(item.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all space-y-1.5 cursor-pointer ${
                        isSelected
                          ? tintedGlass
                            ? 'bg-purple-500/15 border-purple-400/60 shadow-md'
                            : 'bg-purple-50/80 border-purple-500 shadow-xs'
                          : tintedGlass
                            ? 'aptis-glass-subcard border-white/10 hover:border-white/25'
                            : 'bg-white border-slate-200 hover:border-purple-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <KaizenLevelBadge level={item.level} tintedGlass={tintedGlass} />
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            tintedGlass ? prioMeta.darkBadge : prioMeta.lightBadge
                          }`}
                        >
                          Prioridade {prioMeta.label}
                        </span>
                      </div>
                      <div className="font-bold text-xs leading-snug">{item.title}</div>
                      <div className={`text-[11px] flex items-center justify-between ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                        <span>Custo Est.: {formatCurrencyBRL(item.estimatedCost || 0)}</span>
                        <span className="font-mono font-bold text-emerald-400">
                          Ganho: {formatCurrencyBRL(item.estimatedSavingsAnnual)}/ano
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className={`xl:col-span-7 ${cardClass}`}>
            {activeApprovalItem ? (
              <ApprovalDecisionPanel
                key={`${activeApprovalItem.id}-${activeApprovalItem.updatedAt || ''}`}
                project={activeApprovalItem}
                effectiveUser={effectiveUser}
                onSaveDecision={(updated, toastMsg) => {
                  onUpdateProject(updated);
                  onNotify(toastMsg);
                }}
                onOpenA3={() => onOpenA3(activeApprovalItem, false)}
                tintedGlass={tintedGlass}
              />
            ) : (
              <div className="py-16 text-center text-xs text-slate-400">
                Selecione uma iniciativa em &quot;Para Aprovação&quot; para deliberar orçamento e liberar execução.
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-ABA 4: EXECUÇÃO, MARCOS & RELATÓRIO A3 PDCA
         ===================================================================== */}
      {activeSubTab === 'execucao' && canManageScope && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className={`xl:col-span-5 ${cardClass} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                  <PlayCircle className="w-4 h-4 text-emerald-400" />
                  Execução &amp; Entregas ({executionQueue.length})
                </h3>
                <p className={`text-[11px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                  Acompanhe avanço %, marcos de campo, economia realizada e A3.
                </p>
              </div>
              <div
                className={`inline-flex rounded-xl p-0.5 border text-[10px] font-bold ${
                  tintedGlass ? 'bg-slate-950/70 border-white/10' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExecFilter('active')}
                  className={`px-2 py-1 rounded-lg cursor-pointer ${
                    execFilter === 'active' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Ativas
                </button>
                <button
                  type="button"
                  onClick={() => setExecFilter('all')}
                  className={`px-2 py-1 rounded-lg cursor-pointer ${
                    execFilter === 'all' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Todas
                </button>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
              {executionQueue.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Nenhum Kaizen em execução para este filtro.
                </div>
              ) : (
                executionQueue.map(item => {
                  const isSelected = activeExecutionItem?.id === item.id;
                  const wf = resolveWorkflowStatus(item);
                  const wfMeta = WORKFLOW_STATUS_META[wf];
                  const prog = getEffectiveProgress(item);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectProjectId(item.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all space-y-2 cursor-pointer ${
                        isSelected
                          ? tintedGlass
                            ? 'bg-emerald-500/15 border-emerald-400/60 shadow-md'
                            : 'bg-emerald-50/80 border-emerald-500 shadow-xs'
                          : tintedGlass
                            ? 'aptis-glass-subcard border-white/10 hover:border-white/25'
                            : 'bg-white border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            tintedGlass ? wfMeta.darkBadge : wfMeta.lightBadge
                          }`}
                        >
                          {wfMeta.shortLabel}
                        </span>
                        <span className="font-mono text-[11px] font-bold">{prog}%</span>
                      </div>
                      <div className="font-bold text-xs leading-snug">{item.title}</div>
                      <div className={`w-full h-1.5 rounded-full overflow-hidden ${tintedGlass ? 'bg-slate-900' : 'bg-slate-200'}`}>
                        <div
                          className={`h-full rounded-full ${prog >= 100 ? 'bg-emerald-500' : 'bg-cyan-500'}`}
                          style={{ width: `${prog}%` }}
                        />
                      </div>
                      <div className={`text-[11px] flex items-center justify-between ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                        <span>Líder: {item.leaderName}</span>
                        <span className="font-mono font-bold text-emerald-400">
                          Real: {formatCurrencyBRL(getEffectiveRealizedSavings(item), true)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className={`xl:col-span-7 ${cardClass}`}>
            {activeExecutionItem ? (
              <ExecutionMilestonesPanel
                key={`${activeExecutionItem.id}-${activeExecutionItem.updatedAt || activeExecutionItem.progressPercent || ''}`}
                project={activeExecutionItem}
                effectiveUser={effectiveUser}
                onSaveExecution={(updated, toastMsg) => {
                  onUpdateProject(updated);
                  onNotify(toastMsg);
                }}
                onPublishToFeed={() => onPublishToFeed(activeExecutionItem.id)}
                onOpenA3={() => onOpenA3(activeExecutionItem, false)}
                tintedGlass={tintedGlass}
              />
            ) : (
              <div className="py-16 text-center text-xs text-slate-400">
                Selecione um projeto aprovado ou em execução para atualizar marcos, ganhos reais e relatório A3.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   SUBCOMPONENTE 1: FORMULÁRIO DE SUBMISSÃO / REENVIO DE IDEIA
   ============================================================================ */
function IdeaSubmissionForm({
  plantSectors,
  allowedSectors,
  challenges,
  effectiveUser,
  tenantId,
  editingProject,
  preselectedChallenge,
  onCancelEdit,
  onSubmitNew,
  onSubmitRevision,
  tintedGlass
}: {
  plantSectors: PlantSector[];
  allowedSectors: PlantSector[];
  challenges: KaizenChallenge[];
  effectiveUser: User;
  tenantId: string;
  editingProject: KaizenProject | null;
  preselectedChallenge: KaizenChallenge | null;
  onCancelEdit: () => void;
  onSubmitNew: (project: KaizenProject) => void;
  onSubmitRevision: (project: KaizenProject) => void;
  tintedGlass: boolean;
}) {
  const defaultSectorId =
    editingProject?.sectorId ||
    preselectedChallenge?.sectorId ||
    allowedSectors[0]?.id ||
    plantSectors[0]?.id ||
    '';

  const [sectorId, setSectorId] = useState(defaultSectorId);
  const [challengeId, setChallengeId] = useState(
    editingProject?.challengeId || preselectedChallenge?.id || ''
  );
  const [category, setCategory] = useState<KaizenCategory>(
    editingProject?.category || 'produtividade'
  );
  const [level, setLevel] = useState<KaizenLevel>(editingProject?.level || 'quick');
  const [area, setArea] = useState(editingProject?.area || '');
  const [title, setTitle] = useState(editingProject?.title || '');
  const [problem, setProblem] = useState(
    editingProject?.problem || editingProject?.a3?.problemStatement || ''
  );
  const [solution, setSolution] = useState(
    editingProject?.solution || editingProject?.a3?.targetCondition || ''
  );
  const [expectedBenefit, setExpectedBenefit] = useState(editingProject?.expectedBenefit || '');
  const [estimatedSavings, setEstimatedSavings] = useState(
    editingProject?.estimatedSavingsAnnual ? String(editingProject.estimatedSavingsAnnual) : ''
  );
  const [estimatedCost, setEstimatedCost] = useState(
    editingProject?.estimatedCost ? String(editingProject.estimatedCost) : ''
  );
  const [hoursSaved, setHoursSaved] = useState(
    editingProject?.hoursSavedMonthly ? String(editingProject.hoursSavedMonthly) : ''
  );
  const [impactScore, setImpactScore] = useState<number>(
    editingProject ? getImpactScore(editingProject) : 4
  );
  const [effortScore, setEffortScore] = useState<number>(
    editingProject ? getEffortScore(editingProject) : 2
  );

  const selectedSector =
    plantSectors.find(s => s.id === sectorId) || plantSectors[0];
  const openSectorChallenges = challenges.filter(
    c => c.status !== 'encerrado' && (!sectorId || c.sectorId === sectorId)
  );
  const linkedChallenge = challenges.find(c => c.id === challengeId);

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500';
  const labelClass = `block text-[11px] font-bold mb-1 ${
    tintedGlass ? 'text-slate-200' : 'text-slate-700'
  }`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !problem.trim() || !solution.trim()) return;

    const today = getTodayIso();
    const nowStr = formatNowBR();
    const savingsVal = Number(estimatedSavings) || 0;
    const costVal = Number(estimatedCost) || 0;
    const hoursVal = Number(hoursSaved) || 0;

    if (editingProject) {
      const revisionUpdate: KaizenTimelineUpdate = {
        id: makeUid('upd'),
        actorId: effectiveUser.id,
        actorName: effectiveUser.name,
        type: 'submissao',
        title: 'Ideia ajustada e reenviada pelo autor',
        message: `Proposta revisada e encaminhada novamente para triagem de ${selectedSector?.name || editingProject.sector}.`,
        createdAt: nowStr
      };

      const updated: KaizenProject = {
        ...editingProject,
        title: title.trim(),
        category,
        level,
        sectorId: selectedSector?.id,
        sector: selectedSector?.name || editingProject.sector,
        area: area.trim() || 'Chão de Fábrica',
        problem: problem.trim(),
        solution: solution.trim(),
        expectedBenefit: expectedBenefit.trim(),
        estimatedSavingsAnnual: savingsVal,
        estimatedCost: costVal,
        hoursSavedMonthly: hoursVal,
        impactScore,
        effortScore,
        challengeId: linkedChallenge?.id,
        challengeTitle: linkedChallenge?.title,
        workflowStatus: 'em_triagem',
        stage: 'ideation',
        updatedAt: today,
        updates: [revisionUpdate, ...(editingProject.updates || [])],
        a3: {
          ...editingProject.a3,
          problemStatement: problem.trim(),
          targetCondition: solution.trim(),
          savingsAnnual: savingsVal,
          hoursSavedMonthly: hoursVal
        }
      };

      onSubmitRevision(updated);
      return;
    }

    const initialUpdate: KaizenTimelineUpdate = {
      id: makeUid('upd'),
      actorId: effectiveUser.id,
      actorName: effectiveUser.name,
      type: 'submissao',
      title: 'Nova ideia submetida para Triagem',
      message: linkedChallenge
        ? `Enviada para o desafio "${linkedChallenge.title}" no setor ${selectedSector?.name || 'Fabril'}.`
        : `Enviada para avaliação do gestor da área ${selectedSector?.name || 'Fabril'}.`,
      createdAt: nowStr
    };

    const newProject: KaizenProject = {
      id: makeUid('kz'),
      tenantId,
      title: title.trim(),
      level,
      category,
      stage: 'ideation',
      workflowStatus: 'nova',
      priority: impactScore >= 4 && effortScore <= 2 ? 'alta' : 'media',
      sectorId: selectedSector?.id,
      sector: selectedSector?.name || 'Operações Fabris',
      area: area.trim() || 'Posto de Trabalho',
      authorId: effectiveUser.id,
      authorName: effectiveUser.name,
      leaderName: effectiveUser.name,
      leaderRole: effectiveUser.department || 'Colaborador Proponente',
      teamMembers: [effectiveUser.name],
      problem: problem.trim(),
      solution: solution.trim(),
      expectedBenefit: expectedBenefit.trim(),
      impactScore,
      effortScore,
      estimatedCost: costVal,
      budgetSpent: 0,
      estimatedSavingsAnnual: savingsVal,
      realizedSavingsAnnual: 0,
      hoursSavedMonthly: hoursVal,
      progressPercent: 5,
      targetDate: getFutureIso(21),
      challengeId: linkedChallenge?.id,
      challengeTitle: linkedChallenge?.title,
      updates: [initialUpdate],
      createdAt: today,
      updatedAt: today,
      isPublishedToFeed: false,
      likes: [],
      comments: [],
      replicationCount: 0,
      a3: {
        background: linkedChallenge
          ? `Iniciativa originada no desafio "${linkedChallenge.title}" (${selectedSector?.name || ''}).`
          : `Oportunidade de melhoria identificada no Gemba do setor ${selectedSector?.name || ''}.`,
        problemStatement: problem.trim(),
        currentCondition: problem.trim(),
        fiveWhys: {
          why1: '',
          why2: '',
          why3: '',
          why4: '',
          why5: '',
          rootCause: ''
        },
        targetCondition: solution.trim(),
        targetKpiGoal: expectedBenefit.trim() || 'Validar ganho operacional na triagem',
        actionPlan: [
          {
            id: makeUid('act'),
            what: solution.trim(),
            who: effectiveUser.name,
            when: getFutureIso(14),
            status: 'todo'
          }
        ],
        verificationResults: 'Aguardando triagem e aprovação para início dos testes.',
        savingsAnnual: savingsVal,
        hoursSavedMonthly: hoursVal,
        isTargetAchieved: false,
        standardizationSummary: 'A definir após validação em campo.',
        skillsMatrixUpdated: false,
        lessonsLearned: ''
      }
    };

    onSubmitNew(newProject);
    setTitle('');
    setArea('');
    setProblem('');
    setSolution('');
    setExpectedBenefit('');
    setEstimatedSavings('');
    setEstimatedCost('');
    setHoursSaved('');
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-400" />
            {editingProject ? 'Revisar & Reenviar Ideia Ajustada' : 'Submeter Nova Ideia de Melhoria Focada'}
          </h3>
          <p className={`text-xs mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            Canal aberto do Gemba: descreva o desperdício observado e encaminhe direto ao gestor da área destino.
          </p>
        </div>

        {(editingProject || preselectedChallenge) && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-amber-400 hover:bg-amber-500/15 cursor-pointer"
          >
            Limpar vínculo
          </button>
        )}
      </div>

      {editingProject && (
        <div
          className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
            tintedGlass
              ? 'bg-amber-500/15 border-amber-500/35 text-amber-100'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Editando proposta:</strong> {editingProject.title}
            {editingProject.customFeedback && (
              <p className="mt-0.5 opacity-90">Orientação do gestor: &quot;{editingProject.customFeedback}&quot;</p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Área / Setor de Destino *</label>
          <select
            value={sectorId}
            onChange={e => {
              setSectorId(e.target.value);
              setChallengeId('');
            }}
            className={`${inputClass} font-bold [&>option]:bg-slate-900 [&>option]:text-white`}
          >
            {plantSectors.map(sec => (
              <option key={sec.id} value={sec.id}>
                {sec.name} ({sec.code})
              </option>
            ))}
          </select>
          {selectedSector?.managerName && (
            <span className="text-[10px] text-cyan-400 mt-1 inline-flex items-center gap-1 font-semibold">
              <Building2 className="w-3 h-3" />
              Gestor avaliador: {selectedSector.managerName}
            </span>
          )}
        </div>

        <div>
          <label className={labelClass}>Vincular a um Desafio Aberto (Opcional)</label>
          <select
            value={challengeId}
            onChange={e => setChallengeId(e.target.value)}
            className={`${inputClass} [&>option]:bg-slate-900 [&>option]:text-white`}
          >
            <option value="">Ideia Espontânea (Sem campanha específica)</option>
            {openSectorChallenges.map(ch => (
              <option key={ch.id} value={ch.id}>
                🎯 {ch.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className={labelClass}>Categoria Industrial</label>
          <select
            value={category}
            onChange={e => setCategory(e.target.value as KaizenCategory)}
            className={`${inputClass} [&>option]:bg-slate-900 [&>option]:text-white`}
          >
            {(Object.keys(KAIZEN_CATEGORY_META) as KaizenCategory[]).map(cat => (
              <option key={cat} value={cat}>
                {KAIZEN_CATEGORY_META[cat].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>Porte / Nível Estimado</label>
          <select
            value={level}
            onChange={e => setLevel(e.target.value as KaizenLevel)}
            className={`${inputClass} font-semibold [&>option]:bg-slate-900 [&>option]:text-white`}
          >
            <option value="quick">⚡ Quick Kaizen (1–3 dias)</option>
            <option value="standard">🛠️ Standard Kaizen (1–2 sem)</option>
            <option value="major">🏭 Major Kaizen (1–2 meses)</option>
            <option value="advanced">🔬 Advanced Kaizen (Eng./IA)</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>Máquina / Célula / Posto</label>
          <input
            type="text"
            value={area}
            onChange={e => setArea(e.target.value)}
            placeholder="Ex: Prensa 04, Torno CNC 02..."
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Título Claro da Ideia *</label>
        <input
          type="text"
          required
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Ex: Guia rápido à prova de erros na alimentação da Prensa 04"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Problema / Desperdício no Gemba (Antes) *</label>
          <textarea
            rows={3}
            required
            value={problem}
            onChange={e => setProblem(e.target.value)}
            placeholder="Qual perda, risco, espera ou retrabalho acontece hoje?"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Solução Prática Proposta (Depois) *</label>
          <textarea
            rows={3}
            required
            value={solution}
            onChange={e => setSolution(e.target.value)}
            placeholder="Como resolver de forma simples, segura e padronizável?"
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Benefício Esperado / Meta Operacional</label>
        <input
          type="text"
          value={expectedBenefit}
          onChange={e => setExpectedBenefit(e.target.value)}
          placeholder="Ex: Zerar refugo por inversão e economizar 15 min por troca de lote"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div>
          <label className={labelClass}>Economia/Ano (R$)</label>
          <input
            type="number"
            min={0}
            value={estimatedSavings}
            onChange={e => setEstimatedSavings(e.target.value)}
            placeholder="25000"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Custo Est. (R$)</label>
          <input
            type="number"
            min={0}
            value={estimatedCost}
            onChange={e => setEstimatedCost(e.target.value)}
            placeholder="500"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Horas/Mês</label>
          <input
            type="number"
            min={0}
            value={hoursSaved}
            onChange={e => setHoursSaved(e.target.value)}
            placeholder="12"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Impacto (1–5)</label>
          <select
            value={impactScore}
            onChange={e => setImpactScore(Number(e.target.value))}
            className={`${inputClass} font-mono font-bold [&>option]:bg-slate-900`}
          >
            {[1, 2, 3, 4, 5].map(n => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Esforço (1–5)</label>
          <select
            value={effortScore}
            onChange={e => setEffortScore(Number(e.target.value))}
            className={`${inputClass} font-mono font-bold [&>option]:bg-slate-900`}
          >
            {[1, 2, 3, 4, 5].map(n => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="pt-2 flex items-center justify-end gap-2">
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-md"
        >
          <Send className="w-3.5 h-3.5" />
          {editingProject ? 'Salvar Ajustes & Reenviar p/ Triagem' : 'Enviar Ideia para Triagem da Área'}
        </button>
      </div>
    </form>
  );
}

/* ============================================================================
   SUBCOMPONENTE 2: PAINEL DE DECISÃO DE TRIAGEM TÉCNICA
   ============================================================================ */
function TriageDecisionPanel({
  project,
  effectiveUser,
  onSaveDecision,
  onOpenA3,
  tintedGlass
}: {
  project: KaizenProject;
  effectiveUser: User;
  onSaveDecision: (updated: KaizenProject, toastMsg: string) => void;
  onOpenA3: () => void;
  tintedGlass: boolean;
}) {
  const [priority, setPriority] = useState<KaizenPriority>(project.priority || 'media');
  const [level, setLevel] = useState<KaizenLevel>(project.level);
  const [impactScore, setImpactScore] = useState<number>(getImpactScore(project));
  const [effortScore, setEffortScore] = useState<number>(getEffortScore(project));
  const [estimatedSavings, setEstimatedSavings] = useState<string>(
    String(project.estimatedSavingsAnnual || 0)
  );
  const [estimatedCost, setEstimatedCost] = useState<string>(
    String(project.estimatedCost || 0)
  );
  const [triageNotes, setTriageNotes] = useState<string>(project.triageNotes || '');
  const [customFeedback, setCustomFeedback] = useState<string>(project.customFeedback || '');

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none';
  const labelClass = `block text-[11px] font-bold mb-1 ${
    tintedGlass ? 'text-slate-200' : 'text-slate-700'
  }`;

  const commitTriage = (nextStatus: KaizenWorkflowStatus, actionTitle: string, toastMsg: string) => {
    const nowStr = formatNowBR();
    const today = getTodayIso();
    const savingsVal = Number(estimatedSavings) || 0;
    const costVal = Number(estimatedCost) || 0;
    const fbText =
      customFeedback.trim() ||
      (nextStatus === 'aguardando_aprovacao'
        ? 'Triagem técnica aprovada! Encaminhado para deliberação de recursos e prazo.'
        : nextStatus === 'revisao_solicitada'
          ? 'Por favor, detalhe melhor o cenário atual ou custo estimado para avançarmos.'
          : 'Ideia em avaliação técnica pela liderança do setor.');

    const entry: KaizenTimelineUpdate = {
      id: makeUid('upd'),
      actorId: effectiveUser.id,
      actorName: effectiveUser.name,
      type: nextStatus === 'revisao_solicitada' ? 'feedback' : 'triagem',
      title: actionTitle,
      message: fbText,
      progressAfter: nextStatus === 'aguardando_aprovacao' ? 20 : 10,
      createdAt: nowStr
    };

    const updated: KaizenProject = {
      ...project,
      priority,
      level,
      impactScore,
      effortScore,
      estimatedSavingsAnnual: savingsVal,
      estimatedCost: costVal,
      triageNotes: triageNotes.trim(),
      customFeedback: fbText,
      feedbackAuthorName: effectiveUser.name,
      feedbackUpdatedAt: nowStr,
      workflowStatus: nextStatus,
      stage: mapWorkflowStatusToStage(nextStatus),
      progressPercent: nextStatus === 'aguardando_aprovacao' ? 20 : 10,
      updatedAt: today,
      updates: [entry, ...(project.updates || [])],
      a3: {
        ...project.a3,
        savingsAnnual: savingsVal
      }
    };

    onSaveDecision(updated, toastMsg);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">
            Parecer Técnico de Triagem • {project.sector} ({project.area})
          </span>
          <h3 className="text-base font-black mt-0.5">{project.title}</h3>
          <p className={`text-[11px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            Proponente: <strong>{project.authorName || project.leaderName}</strong> • Enviada em{' '}
            {project.createdAt}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenA3}
          className={`px-3 py-1.5 rounded-xl border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            tintedGlass
              ? 'aptis-glass-subcard border-white/15 text-cyan-300 hover:text-white'
              : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Inspecionar A3
        </button>
      </div>

      {/* Resumo do Problema e Solução Enviados */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          className={`p-3 rounded-2xl border ${
            tintedGlass ? 'bg-rose-500/10 border-rose-500/25' : 'bg-rose-50/70 border-rose-200'
          }`}
        >
          <span className="text-[10px] font-extrabold uppercase text-rose-400 block mb-1">
            Problema Relatado no Gemba
          </span>
          <p className="leading-relaxed">
            {project.problem || project.a3?.problemStatement || 'Sem descrição detalhada.'}
          </p>
        </div>
        <div
          className={`p-3 rounded-2xl border ${
            tintedGlass ? 'bg-emerald-500/10 border-emerald-500/25' : 'bg-emerald-50/70 border-emerald-200'
          }`}
        >
          <span className="text-[10px] font-extrabold uppercase text-emerald-400 block mb-1">
            Solução Proposta pelo Autor
          </span>
          <p className="leading-relaxed">
            {project.solution || project.a3?.targetCondition || 'A detalhar na análise.'}
          </p>
        </div>
      </div>

      {/* Calibração de Matriz e Escopo */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div>
          <label className={labelClass}>Prioridade da Área</label>
          <select
            value={priority}
            onChange={e => setPriority(e.target.value as KaizenPriority)}
            className={`${inputClass} font-bold [&>option]:bg-slate-900`}
          >
            <option value="baixa">Baixa</option>
            <option value="media">Média</option>
            <option value="alta">Alta</option>
            <option value="critica">Crítica (Urgente)</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Classificação Kaizen</label>
          <select
            value={level}
            onChange={e => setLevel(e.target.value as KaizenLevel)}
            className={`${inputClass} font-bold [&>option]:bg-slate-900`}
          >
            <option value="quick">⚡ Quick Kaizen</option>
            <option value="standard">🛠️ Standard Kaizen</option>
            <option value="major">🏭 Major Kaizen</option>
            <option value="advanced">🔬 Advanced Kaizen</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Economia Est. Anual (R$)</label>
          <input
            type="number"
            value={estimatedSavings}
            onChange={e => setEstimatedSavings(e.target.value)}
            className={`${inputClass} font-mono font-bold`}
          />
        </div>
        <div>
          <label className={labelClass}>Custo Est. Implantação (R$)</label>
          <input
            type="number"
            value={estimatedCost}
            onChange={e => setEstimatedCost(e.target.value)}
            className={`${inputClass} font-mono`}
          />
        </div>
        <div>
          <label className={labelClass}>Nota de Impacto (1–5)</label>
          <select
            value={impactScore}
            onChange={e => setImpactScore(Number(e.target.value))}
            className={`${inputClass} font-mono font-bold [&>option]:bg-slate-900`}
          >
            {[1, 2, 3, 4, 5].map(n => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Nota de Esforço (1–5)</label>
          <select
            value={effortScore}
            onChange={e => setEffortScore(Number(e.target.value))}
            className={`${inputClass} font-mono font-bold [&>option]:bg-slate-900`}
          >
            {[1, 2, 3, 4, 5].map(n => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={labelClass}>Notas Internas de Engenharia / Segurança (Opcional)</label>
        <input
          type="text"
          value={triageNotes}
          onChange={e => setTriageNotes(e.target.value)}
          placeholder="Ex: Validar interferência mecânica com Ferramentaria e NR-12..."
          className={inputClass}
        />
      </div>

      <div>
        <label className={labelClass}>
          Feedback Personalizado ao Colaborador (Visível para o autor) *
        </label>
        <textarea
          rows={2}
          value={customFeedback}
          onChange={e => setCustomFeedback(e.target.value)}
          placeholder="Escreva um retorno construtivo explicando o avanço ou os pontos que precisam de revisão..."
          className={inputClass}
        />
      </div>

      <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              commitTriage(
                'em_triagem',
                'Triagem atualizada e feedback registrado',
                'Triagem e feedback salvos com sucesso!'
              )
            }
            className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
              tintedGlass
                ? 'aptis-glass-subcard border-white/15 text-slate-200 hover:text-white'
                : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            Salvar Triagem
          </button>

          <button
            type="button"
            onClick={() =>
              commitTriage(
                'revisao_solicitada',
                'Solicitada revisão ao autor da ideia',
                'Solicitação de revisão enviada ao colaborador!'
              )
            }
            className="px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/35 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Solicitar Revisão
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            commitTriage(
              'aguardando_aprovacao',
              'Triagem concluída — Enviada para Área de Aprovação',
              'Ideia validada na triagem e movida para Área de Aprovação!'
            )
          }
          className="px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-md cursor-pointer"
        >
          <span>Enviar p/ Aprovação</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
   SUBCOMPONENTE 3: PAINEL DE APROVAÇÃO GERENCIAL (ORÇAMENTO, PAYBACK & LÍDER)
   ============================================================================ */
function ApprovalDecisionPanel({
  project,
  effectiveUser,
  onSaveDecision,
  onOpenA3,
  tintedGlass
}: {
  project: KaizenProject;
  effectiveUser: User;
  onSaveDecision: (updated: KaizenProject, toastMsg: string) => void;
  onOpenA3: () => void;
  tintedGlass: boolean;
}) {
  const [leaderName, setLeaderName] = useState(project.leaderName || effectiveUser.name);
  const [teamText, setTeamText] = useState((project.teamMembers || []).join(', '));
  const [targetDate, setTargetDate] = useState(project.targetDate || getFutureIso(21));
  const [estimatedCost, setEstimatedCost] = useState(String(project.estimatedCost || 0));
  const [estimatedSavings, setEstimatedSavings] = useState(
    String(project.estimatedSavingsAnnual || 0)
  );
  const [customFeedback, setCustomFeedback] = useState(project.customFeedback || '');

  const costNum = Number(estimatedCost) || 0;
  const savingsNum = Number(estimatedSavings) || 0;
  const paybackMonths =
    costNum <= 0
      ? 'Imediato (Zero CAPEX)'
      : savingsNum > 0
        ? `${((costNum / savingsNum) * 12).toFixed(1)} meses`
        : 'N/A';
  const roiPct =
    costNum > 0 && savingsNum > 0 ? `${Math.round(((savingsNum - costNum) / costNum) * 100)}%` : 'Direto';

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none';
  const labelClass = `block text-[11px] font-bold mb-1 ${
    tintedGlass ? 'text-slate-200' : 'text-slate-700'
  }`;

  const commitApproval = (nextStatus: KaizenWorkflowStatus, titleMsg: string, toastMsg: string) => {
    const nowStr = formatNowBR();
    const today = getTodayIso();
    const team = teamText
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const fb =
      customFeedback.trim() ||
      (nextStatus === 'aprovada_execucao'
        ? `Aprovada para execução! Líder designado: ${leaderName}. Prazo alvo: ${targetDate}.`
        : nextStatus === 'arquivada'
          ? 'Iniciativa arquivada neste ciclo orçamentário por relação custo/esforço.'
          : 'Devolvida para detalhamento adicional antes da liberação.');

    const entry: KaizenTimelineUpdate = {
      id: makeUid('upd'),
      actorId: effectiveUser.id,
      actorName: effectiveUser.name,
      type: 'aprovacao',
      title: titleMsg,
      message: fb,
      progressAfter: nextStatus === 'aprovada_execucao' ? 30 : undefined,
      createdAt: nowStr
    };

    const updated: KaizenProject = {
      ...project,
      leaderName: leaderName.trim() || project.leaderName,
      teamMembers: team.length > 0 ? team : [leaderName.trim() || project.leaderName],
      targetDate,
      estimatedCost: costNum,
      estimatedSavingsAnnual: savingsNum,
      customFeedback: fb,
      feedbackAuthorName: effectiveUser.name,
      feedbackUpdatedAt: nowStr,
      workflowStatus: nextStatus,
      stage: mapWorkflowStatusToStage(nextStatus),
      progressPercent: nextStatus === 'aprovada_execucao' ? 30 : 10,
      updatedAt: today,
      updates: [entry, ...(project.updates || [])],
      a3: {
        ...project.a3,
        savingsAnnual: savingsNum
      }
    };

    onSaveDecision(updated, toastMsg);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
            Deliberação &amp; Governança de Aprovação • {project.sector}
          </span>
          <h3 className="text-base font-black mt-0.5">{project.title}</h3>
          {project.triageNotes && (
            <p className="text-[11px] text-cyan-400 mt-0.5">
              Parecer técnico de triagem: {project.triageNotes}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenA3}
          className={`px-3 py-1.5 rounded-xl border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            tintedGlass
              ? 'aptis-glass-subcard border-white/15 text-cyan-300 hover:text-white'
              : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Ver Plano A3
        </button>
      </div>

      {/* Card Automático de Viabilidade Econômica & Payback */}
      <div
        className={`grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl border ${
          tintedGlass
            ? 'bg-emerald-950/30 border-emerald-500/30'
            : 'bg-emerald-50/70 border-emerald-200'
        }`}
      >
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Economia / Ano</span>
          <span className="text-sm font-black font-mono text-emerald-400">
            {formatCurrencyBRL(savingsNum)}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Orçamento / CAPEX</span>
          <span className="text-sm font-black font-mono">{formatCurrencyBRL(costNum)}</span>
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Payback Estimado</span>
          <span className="text-sm font-black font-mono text-cyan-400">{paybackMonths}</span>
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">ROI Anual</span>
          <span className="text-sm font-black font-mono text-amber-400">{roiPct}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Líder Designado p/ Execução *</label>
          <input
            type="text"
            value={leaderName}
            onChange={e => setLeaderName(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Prazo Alvo de Conclusão *</label>
          <input
            type="date"
            value={targetDate}
            onChange={e => setTargetDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Orçamento Aprovado / Custo Est. (R$)</label>
          <input
            type="number"
            min={0}
            value={estimatedCost}
            onChange={e => setEstimatedCost(e.target.value)}
            className={`${inputClass} font-mono font-bold`}
          />
        </div>
        <div>
          <label className={labelClass}>Economia Anual Validada no Escopo (R$)</label>
          <input
            type="number"
            min={0}
            value={estimatedSavings}
            onChange={e => setEstimatedSavings(e.target.value)}
            className={`${inputClass} font-mono font-bold`}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Equipe Multidisciplinar (separada por vírgula)</label>
        <input
          type="text"
          value={teamText}
          onChange={e => setTeamText(e.target.value)}
          placeholder="Ex: Ferramentaria, Manutenção Elétrica, Operador Turno A"
          className={inputClass}
        />
      </div>

      <div>
        <label className={labelClass}>Mensagem de Deliberação / Feedback ao Proponente</label>
        <textarea
          rows={2}
          value={customFeedback}
          onChange={e => setCustomFeedback(e.target.value)}
          placeholder="Registre orientações de execução ou justificativa da decisão..."
          className={inputClass}
        />
      </div>

      <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              commitApproval(
                'arquivada',
                'Proposta não aprovada / arquivada',
                'Proposta arquivada com registro de justificativa.'
              )
            }
            className="px-3 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            Não Aprovar
          </button>

          <button
            type="button"
            onClick={() =>
              commitApproval(
                'revisao_solicitada',
                'Devolvida ao autor para ajustes de escopo/orçamento',
                'Devolvida ao proponente para revisão!'
              )
            }
            className="px-3 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/35 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Pedir Ajustes
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            commitApproval(
              'aprovada_execucao',
              'Aprovada para Execução no Chão de Fábrica',
              `Kaizen "${project.title}" aprovado e liberado para Execução!`
            )
          }
          className="px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5" />
          Aprovar &amp; Liberar Execução
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
   SUBCOMPONENTE 4: EXECUÇÃO, MARCOS ENTREGÁVEIS & CONEXÃO A3 PDCA
   ============================================================================ */
function ExecutionMilestonesPanel({
  project,
  effectiveUser,
  onSaveExecution,
  onPublishToFeed,
  onOpenA3,
  tintedGlass
}: {
  project: KaizenProject;
  effectiveUser: User;
  onSaveExecution: (updated: KaizenProject, toastMsg: string) => void;
  onPublishToFeed: () => void;
  onOpenA3: () => void;
  tintedGlass: boolean;
}) {
  const [progress, setProgress] = useState<number>(getEffectiveProgress(project));
  const [realizedSavings, setRealizedSavings] = useState<string>(
    String(getEffectiveRealizedSavings(project) || project.estimatedSavingsAnnual || 0)
  );
  const [budgetSpent, setBudgetSpent] = useState<string>(
    String(project.budgetSpent ?? project.estimatedCost ?? 0)
  );
  const [hoursSaved, setHoursSaved] = useState<string>(String(project.hoursSavedMonthly || 0));
  const [customFeedback, setCustomFeedback] = useState<string>(project.customFeedback || '');

  // Novo marco ou registro de evolução
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneMsg, setNewMilestoneMsg] = useState('');
  const [isMilestoneDeliverable, setIsMilestoneDeliverable] = useState(true);

  const updatesList = project.updates || [];
  const completed = isKaizenCompleted(project);

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none';
  const labelClass = `block text-[11px] font-bold mb-1 ${
    tintedGlass ? 'text-slate-200' : 'text-slate-700'
  }`;

  const handleAddTimelineItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;

    const entry: KaizenTimelineUpdate = {
      id: makeUid('upd'),
      actorId: effectiveUser.id,
      actorName: effectiveUser.name,
      type: isMilestoneDeliverable ? 'marco' : 'execucao',
      title: newMilestoneTitle.trim(),
      message: newMilestoneMsg.trim() || 'Registro de avanço operacional no Gemba.',
      milestoneDone: isMilestoneDeliverable ? false : undefined,
      progressAfter: progress,
      createdAt: formatNowBR()
    };

    const updated: KaizenProject = {
      ...project,
      progressPercent: progress,
      workflowStatus: completed ? 'concluida' : 'em_execucao',
      stage: completed ? 'standardized' : 'implementation',
      updatedAt: getTodayIso(),
      updates: [entry, ...updatesList]
    };

    setNewMilestoneTitle('');
    setNewMilestoneMsg('');
    onSaveExecution(updated, 'Marco de execução adicionado à linha do tempo!');
  };

  const handleToggleMilestoneDone = (updId: string) => {
    const nextUpdates = updatesList.map(u =>
      u.id === updId ? { ...u, milestoneDone: !u.milestoneDone } : u
    );
    onSaveExecution(
      {
        ...project,
        updates: nextUpdates,
        updatedAt: getTodayIso()
      },
      'Status do marco atualizado!'
    );
  };

  const saveProgress = (forceConclude: boolean) => {
    const finalProgress = forceConclude ? 100 : progress;
    const isNowDone = forceConclude || finalProgress >= 100;
    const nextWf: KaizenWorkflowStatus = isNowDone ? 'concluida' : 'em_execucao';
    const realVal = Number(realizedSavings) || 0;
    const spentVal = Number(budgetSpent) || 0;
    const hoursVal = Number(hoursSaved) || 0;
    const today = getTodayIso();
    const nowStr = formatNowBR();

    const logItem: KaizenTimelineUpdate = {
      id: makeUid('upd'),
      actorId: effectiveUser.id,
      actorName: effectiveUser.name,
      type: 'execucao',
      title: isNowDone
        ? 'Kaizen 100% Concluído & Padronizado!'
        : `Avanço físico atualizado para ${finalProgress}%`,
      message: isNowDone
        ? `Economia anual validada em ${formatCurrencyBRL(realVal)}. Liberado para publicação no Mural Inova.`
        : `Custo executado até o momento: ${formatCurrencyBRL(spentVal)}.`,
      progressAfter: finalProgress,
      createdAt: nowStr
    };

    const updated: KaizenProject = {
      ...project,
      progressPercent: finalProgress,
      realizedSavingsAnnual: realVal,
      budgetSpent: spentVal,
      hoursSavedMonthly: hoursVal,
      customFeedback: customFeedback.trim() || project.customFeedback,
      feedbackAuthorName: effectiveUser.name,
      feedbackUpdatedAt: nowStr,
      workflowStatus: nextWf,
      stage: mapWorkflowStatusToStage(nextWf),
      completedAt: isNowDone ? project.completedAt || today : project.completedAt,
      updatedAt: today,
      updates: [logItem, ...updatesList],
      a3: {
        ...project.a3,
        savingsAnnual: realVal || project.a3.savingsAnnual,
        hoursSavedMonthly: hoursVal,
        isTargetAchieved: isNowDone ? true : project.a3.isTargetAchieved
      }
    };

    onSaveExecution(
      updated,
      isNowDone
        ? `Parabéns! "${project.title}" foi concluído (100%) e já pode subir para o Feed Inova!`
        : 'Progresso e indicadores de execução atualizados!'
    );
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
            Controle de Execução, Marcos &amp; Padronização A3
          </span>
          <h3 className="text-base font-black mt-0.5">{project.title}</h3>
          <p className={`text-[11px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            Líder: <strong>{project.leaderName}</strong> • Prazo alvo:{' '}
            <strong>{project.targetDate || 'A definir'}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenA3}
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <FileText className="w-3.5 h-3.5" />
            Relatório A3 (5 Porquês &amp; 5W2H)
          </button>

          {completed && !project.isPublishedToFeed && (
            <button
              type="button"
              onClick={onPublishToFeed}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Globe className="w-3.5 h-3.5" />
              Publicar no Feed Inova
            </button>
          )}
        </div>
      </div>

      {/* Slider de Avanço Físico + Indicadores Reais */}
      <div
        className={`p-4 rounded-2xl border space-y-3 ${
          tintedGlass ? 'aptis-glass-subcard border-white/10' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-bold">Avanço Físico da Implementação</span>
          <span className="text-base font-black font-mono text-cyan-400">{progress}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={progress}
          onChange={e => setProgress(Number(e.target.value))}
          className="w-full accent-emerald-500 cursor-pointer"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className={labelClass}>Economia Realizada / Ano (R$)</label>
            <input
              type="number"
              min={0}
              value={realizedSavings}
              onChange={e => setRealizedSavings(e.target.value)}
              className={`${inputClass} font-mono font-bold text-emerald-400`}
            />
          </div>
          <div>
            <label className={labelClass}>
              Custo Executado (Orçado: {formatCurrencyBRL(project.estimatedCost || 0)})
            </label>
            <input
              type="number"
              min={0}
              value={budgetSpent}
              onChange={e => setBudgetSpent(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className={labelClass}>Horas Liberadas / Mês</label>
            <input
              type="number"
              min={0}
              value={hoursSaved}
              onChange={e => setHoursSaved(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Feedback de Execução / Nota ao Autor</label>
          <input
            type="text"
            value={customFeedback}
            onChange={e => setCustomFeedback(e.target.value)}
            placeholder="Atualize o retorno visível ao colaborador..."
            className={inputClass}
          />
        </div>
      </div>

      {/* Formulário para Adicionar Novo Marco Entregável */}
      <form
        onSubmit={handleAddTimelineItem}
        className={`p-3.5 rounded-2xl border space-y-2.5 ${
          tintedGlass ? 'bg-blue-950/25 border-blue-500/25' : 'bg-blue-50/60 border-blue-200'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-bold text-[11px] uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5" />
            Registrar Marco de Execução ou Diário de Bordo
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={isMilestoneDeliverable}
              onChange={e => setIsMilestoneDeliverable(e.target.checked)}
              className="rounded text-cyan-500"
            />
            <span>Marco verificável (Checklist)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={newMilestoneTitle}
            onChange={e => setNewMilestoneTitle(e.target.value)}
            placeholder="Ex: Teste piloto com 50 peças concluído sem refugo..."
            className={`sm:col-span-5 ${inputClass}`}
          />
          <input
            type="text"
            value={newMilestoneMsg}
            onChange={e => setNewMilestoneMsg(e.target.value)}
            placeholder="Observação técnica / evidência..."
            className={`sm:col-span-5 ${inputClass}`}
          />
          <button
            type="submit"
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar
          </button>
        </div>
      </form>

      {/* Linha do Tempo & Marcos Verificáveis */}
      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
          Marcos &amp; Histórico Auditável ({updatesList.length})
        </span>
        {updatesList.length === 0 ? (
          <p className="text-xs italic text-slate-400">
            Nenhum marco registrado ainda. Adicione acima ou detalhe o 5W2H dentro do Relatório A3.
          </p>
        ) : (
          updatesList.map(upd => (
            <div
              key={upd.id}
              className={`p-3 rounded-xl border flex items-start justify-between gap-2.5 ${
                tintedGlass ? 'aptis-glass-subcard border-white/10' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {upd.type === 'marco' ? (
                  <button
                    type="button"
                    onClick={() => handleToggleMilestoneDone(upd.id)}
                    className="mt-0.5 text-emerald-400 hover:scale-110 transition cursor-pointer"
                    title="Marcar/desmarcar entrega do marco"
                  >
                    {upd.milestoneDone ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400" />
                    )}
                  </button>
                ) : (
                  <Clock className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
                )}
                <div>
                  <div
                    className={`font-bold ${
                      upd.milestoneDone ? 'line-through opacity-75' : ''
                    }`}
                  >
                    {upd.title}
                  </div>
                  <p className={`text-[11px] ${tintedGlass ? 'text-slate-300' : 'text-slate-600'}`}>
                    {upd.message}
                  </p>
                  <span className="text-[10px] font-mono text-slate-400">
                    {upd.actorName} • {upd.createdAt}
                  </span>
                </div>
              </div>
              {typeof upd.progressAfter === 'number' && (
                <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 font-mono font-bold text-[10px] shrink-0">
                  {upd.progressAfter}%
                </span>
              )}
            </div>
          ))
        )}
      </div>

      {/* Ações Finais de Execução */}
      <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => saveProgress(false)}
          className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
            tintedGlass
              ? 'aptis-glass-subcard border-white/15 text-white hover:bg-white/10'
              : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          Salvar Avanço ({progress}%)
        </button>

        <button
          type="button"
          onClick={() => saveProgress(true)}
          className="px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white shadow-md cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          Concluir &amp; Padronizar Kaizen (100%)
        </button>
      </div>
    </div>
  );
}
