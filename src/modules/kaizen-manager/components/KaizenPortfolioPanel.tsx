'use client';

import React, { useMemo, useState } from 'react';
import type { PlantSector } from '@/types/sectors';
import {
  KaizenAreaWorkspaceTab,
  KaizenProject,
  KaizenStage
} from '../types';
import {
  WORKFLOW_STATUS_META,
  formatCurrencyBRL,
  getEffectiveProgress,
  getEffectiveRealizedSavings,
  getKaizenLikesCount,
  resolveWorkflowStatus
} from '../kaizen-helpers';
import { KaizenLevelBadge } from './KaizenLevelBadge';
import { KaizenSectorMatrix } from './KaizenSectorMatrix';
import {
  ArrowRight,
  BarChart3,
  Building2,
  FileText,
  Filter,
  Globe,
  Heart,
  Kanban,
  Plus,
  Repeat2,
  Search
} from 'lucide-react';

const STAGES: { id: KaizenStage; label: string; dot: string }[] = [
  { id: 'ideation', label: '1. Ideação & Triagem', dot: 'bg-purple-500' },
  { id: 'analysis', label: '2. Análise & Aprovação', dot: 'bg-blue-500' },
  { id: 'implementation', label: '3. Em Execução (PDCA)', dot: 'bg-amber-500' },
  { id: 'standardized', label: '4. Concluído & Padronizado', dot: 'bg-emerald-500' }
];

interface KaizenPortfolioPanelProps {
  filteredProjects: KaizenProject[];
  scopedProjects: KaizenProject[];
  allowedSectors: PlantSector[];
  isPlantAdmin: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  levelFilter: string;
  onLevelFilterChange: (val: string) => void;
  onAdvanceStage: (id: string, currentStage: KaizenStage) => void;
  onPublishToFeed: (id: string) => void;
  onGoToFeed: () => void;
  onOpenA3: (project: KaizenProject, readOnly: boolean) => void;
  onOpenNewModal: () => void;
  onOpenWorkspaceItem: (project: KaizenProject, subTab: KaizenAreaWorkspaceTab) => void;
  tintedGlass?: boolean;
}

export function KaizenPortfolioPanel({
  filteredProjects,
  scopedProjects,
  allowedSectors,
  isPlantAdmin,
  search,
  onSearchChange,
  levelFilter,
  onLevelFilterChange,
  onAdvanceStage,
  onPublishToFeed,
  onGoToFeed,
  onOpenA3,
  onOpenNewModal,
  onOpenWorkspaceItem,
  tintedGlass = false
}: KaizenPortfolioPanelProps) {
  const [subView, setSubView] = useState<'kanban' | 'analytics' | 'sectors'>('kanban');

  const portfolioProjects = useMemo(
    () => filteredProjects.filter(p => resolveWorkflowStatus(p) !== 'arquivada'),
    [filteredProjects]
  );

  const financials = useMemo(() => {
    let totalBudget = 0;
    let totalSpent = 0;
    let totalProjected = 0;
    let totalRealized = 0;
    let standardizedSkillsCount = 0;

    for (const p of portfolioProjects) {
      totalBudget += p.estimatedCost || 0;
      totalSpent += p.budgetSpent || 0;
      totalProjected += p.estimatedSavingsAnnual || 0;
      totalRealized += getEffectiveRealizedSavings(p);
      if (p.a3?.skillsMatrixUpdated) standardizedSkillsCount += 1;
    }

    const netRoi = totalProjected - totalBudget;
    return {
      totalBudget,
      totalSpent,
      totalProjected,
      totalRealized,
      netRoi,
      standardizedSkillsCount
    };
  }, [portfolioProjects]);

  const cardClass = tintedGlass
    ? 'aptis-glass-dark rounded-3xl p-5 border border-white/10 text-white'
    : 'aptis-glass-light bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs text-slate-900';

  return (
    <div className="space-y-5 w-full">
      {/* SELETOR DE VISÃO DO PORTFÓLIO + FILTROS */}
      <div
        className={`rounded-2xl p-3.5 border flex flex-col xl:flex-row xl:items-center justify-between gap-3 ${
          tintedGlass
            ? 'aptis-glass-dark border-white/10 text-white'
            : 'aptis-glass-light bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'kanban', label: 'Funil Kanban (4 Etapas)', icon: Kanban },
              { id: 'analytics', label: 'Portfólio CAPEX, ROI & Central A3', icon: BarChart3 },
              { id: 'sectors', label: 'Matriz Setorial & Níveis', icon: Building2 }
            ] as const
          ).map(tab => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm'
                    : tintedGlass
                      ? 'text-slate-300 hover:text-white hover:bg-white/5'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {subView !== 'sectors' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => onSearchChange(e.target.value)}
                placeholder="Buscar título, líder ou equipe..."
                className={`w-full pl-8 pr-3 py-1.5 rounded-xl text-xs focus:outline-none ${
                  tintedGlass
                    ? 'aptis-glass-input text-white placeholder-slate-400'
                    : 'bg-slate-50 border border-slate-200 text-slate-900'
                }`}
              />
            </div>

            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs ${
                tintedGlass
                  ? 'aptis-glass-subcard text-white'
                  : 'bg-slate-50 border border-slate-200 text-slate-800'
              }`}
            >
              <Filter className="w-3.5 h-3.5 text-cyan-400" />
              <select
                value={levelFilter}
                onChange={e => onLevelFilterChange(e.target.value)}
                className={`font-bold bg-transparent focus:outline-none cursor-pointer ${
                  tintedGlass ? 'text-cyan-300 [&>option]:bg-slate-900' : 'text-slate-800'
                }`}
              >
                <option value="all">Todos os Níveis</option>
                <option value="quick">⚡ Quick Kaizen</option>
                <option value="standard">🛠️ Standard Kaizen</option>
                <option value="major">🏭 Major Kaizen</option>
                <option value="advanced">🔬 Advanced Kaizen</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenNewModal}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Projeto A3
            </button>
          </div>
        )}
      </div>

      {/* MODO 1: FUNIL KANBAN DE 4 COLUNAS */}
      {subView === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {STAGES.map(stage => {
            const stageProjects = portfolioProjects.filter(p => p.stage === stage.id);

            return (
              <div
                key={stage.id}
                className={`rounded-3xl p-4 space-y-3 flex flex-col min-h-[520px] transition-all ${
                  tintedGlass ? 'aptis-glass-dark text-white' : 'aptis-glass-light text-slate-900'
                }`}
              >
                <div
                  className={`flex items-center justify-between pb-3 border-b ${
                    tintedGlass ? 'border-white/10' : 'border-slate-200/80'
                  }`}
                >
                  <span className="font-black text-xs uppercase tracking-wider flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${stage.dot}`} />
                    {stage.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold font-mono text-[11px] ${
                      tintedGlass
                        ? 'bg-white/10 text-slate-200 border border-white/15'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {stageProjects.length}
                  </span>
                </div>

                <div className="space-y-3 flex-1 overflow-y-auto pr-0.5">
                  {stageProjects.map(p => {
                    const wf = resolveWorkflowStatus(p);
                    const wfMeta = WORKFLOW_STATUS_META[wf];
                    const prog = getEffectiveProgress(p);

                    return (
                      <div
                        key={p.id}
                        className={`rounded-2xl p-3.5 transition-all space-y-2.5 ${
                          tintedGlass
                            ? 'aptis-glass-subcard aptis-glass-subcard-interactive text-white'
                            : 'bg-white border border-slate-200/90 hover:border-blue-400 shadow-xs text-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <KaizenLevelBadge level={p.level} tintedGlass={tintedGlass} />
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                              tintedGlass ? wfMeta.darkBadge : wfMeta.lightBadge
                            }`}
                          >
                            {wfMeta.shortLabel}
                          </span>
                        </div>

                        {p.replicatedFromTitle && (
                          <div className="text-[10px] font-semibold text-cyan-400 flex items-center gap-1">
                            <Repeat2 className="w-3 h-3 shrink-0" />
                            <span className="truncate">Yokoten de {p.replicatedFromSector}</span>
                          </div>
                        )}

                        <h4 className="font-bold text-xs leading-snug">{p.title}</h4>

                        <div
                          className={`text-[11px] space-y-0.5 ${
                            tintedGlass ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          <p>
                            Setor:{' '}
                            <strong className={tintedGlass ? 'text-slate-200' : 'text-slate-700'}>
                              {p.sector}
                            </strong>{' '}
                            ({p.area})
                          </p>
                          <p>
                            Líder:{' '}
                            <strong className={tintedGlass ? 'text-slate-200' : 'text-slate-700'}>
                              {p.leaderName}
                            </strong>
                          </p>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                            <span>Avanço PDCA</span>
                            <span>{prog}%</span>
                          </div>
                          <div
                            className={`w-full h-1.5 rounded-full overflow-hidden ${
                              tintedGlass ? 'bg-slate-900' : 'bg-slate-200'
                            }`}
                          >
                            <div
                              className={`h-full rounded-full ${
                                prog >= 100 ? 'bg-emerald-500' : 'bg-cyan-500'
                              }`}
                              style={{ width: `${prog}%` }}
                            />
                          </div>
                        </div>

                        {(p.estimatedSavingsAnnual > 0 || p.hoursSavedMonthly > 0) && (
                          <div
                            className={`p-2 rounded-xl border flex items-center justify-between text-[10px] font-mono ${
                              tintedGlass
                                ? 'bg-slate-950/60 border-white/10'
                                : 'bg-slate-50 border-slate-100'
                            }`}
                          >
                            <span className={`font-bold ${tintedGlass ? 'text-emerald-400' : 'text-emerald-700'}`}>
                              {formatCurrencyBRL(p.estimatedSavingsAnnual)}/ano
                            </span>
                            <span className={`font-bold ${tintedGlass ? 'text-cyan-300' : 'text-blue-700'}`}>
                              {p.hoursSavedMonthly}h/mês
                            </span>
                          </div>
                        )}

                        <div
                          className={`pt-2 border-t flex items-center justify-between gap-2 ${
                            tintedGlass ? 'border-white/10' : 'border-slate-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenA3(p, false)}
                            className={`text-[11px] font-bold hover:underline flex items-center gap-1 cursor-pointer ${
                              tintedGlass ? 'text-cyan-400' : 'text-blue-600'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Ver A3
                          </button>

                          {stage.id !== 'standardized' ? (
                            <button
                              type="button"
                              onClick={() => onAdvanceStage(p.id, p.stage)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                                tintedGlass
                                  ? 'bg-white/10 hover:bg-blue-600 text-slate-200 hover:text-white border border-white/10'
                                  : 'bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700'
                              }`}
                            >
                              <span>Avançar</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          ) : p.isPublishedToFeed ? (
                            <button
                              type="button"
                              onClick={onGoToFeed}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border cursor-pointer ${
                                tintedGlass
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              <Globe className="w-3 h-3" />
                              <span>No Feed</span>
                              <span className="inline-flex items-center gap-0.5 text-rose-300 ml-0.5">
                                <Heart className="w-2.5 h-2.5 fill-current" />
                                {getKaizenLikesCount(p)}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onPublishToFeed(p.id)}
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 cursor-pointer shadow-xs"
                            >
                              <Globe className="w-3 h-3" />
                              <span>Subir p/ Feed</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {stageProjects.length === 0 && (
                    <div className="p-6 text-center text-slate-400 italic text-xs">
                      Nenhum Kaizen nesta etapa.
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODO 2: PORTFÓLIO CAPEX, ROI & CENTRAL DE RELATÓRIOS A3 */}
      {subView === 'analytics' && (
        <div className="space-y-5">
          {/* 4 Cards Executivos de Governança Financeira & Padronização */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className={cardClass}>
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Orçamento / CAPEX Alocado
              </span>
              <p className="text-2xl font-black font-mono mt-1">
                {formatCurrencyBRL(financials.totalBudget)}
              </p>
              <span className="text-[11px] text-cyan-400 font-mono">
                Executado: {formatCurrencyBRL(financials.totalSpent)}
              </span>
            </div>

            <div className={cardClass}>
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Economia Projetada Anual
              </span>
              <p className="text-2xl font-black font-mono mt-1 text-blue-400">
                {formatCurrencyBRL(financials.totalProjected)}
              </p>
              <span className="text-[11px] text-slate-400">
                em {portfolioProjects.length} projetos ativos
              </span>
            </div>

            <div className={cardClass}>
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Economia Realizada / Validada
              </span>
              <p className="text-2xl font-black font-mono mt-1 text-emerald-400">
                {formatCurrencyBRL(financials.totalRealized)}
              </p>
              <span className="text-[11px] text-emerald-300/80 font-mono">
                Saldo Líquido Est.: {formatCurrencyBRL(financials.netRoi)}
              </span>
            </div>

            <div className={cardClass}>
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Integração Matriz ILUO (A3)
              </span>
              <p className="text-2xl font-black font-mono mt-1 text-purple-400">
                {financials.standardizedSkillsCount}
              </p>
              <span className="text-[11px] text-slate-400">
                POPs treinados no Aptis Skills
              </span>
            </div>
          </div>

          {/* Lista Analítica de Projetos & Central A3 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {portfolioProjects.map(p => {
              const wf = resolveWorkflowStatus(p);
              const wfMeta = WORKFLOW_STATUS_META[wf];
              const prog = getEffectiveProgress(p);
              const realized = getEffectiveRealizedSavings(p);

              return (
                <div
                  key={p.id}
                  className={`${cardClass} flex flex-col justify-between space-y-4`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <KaizenLevelBadge level={p.level} tintedGlass={tintedGlass} />
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            tintedGlass ? wfMeta.darkBadge : wfMeta.lightBadge
                          }`}
                        >
                          {wfMeta.shortLabel}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        Prazo: {p.targetDate || p.completedAt || p.createdAt}
                      </span>
                    </div>

                    <h4 className="text-sm font-black leading-snug">{p.title}</h4>

                    <div
                      className={`p-3 rounded-2xl border text-xs space-y-1 ${
                        tintedGlass
                          ? 'aptis-glass-subcard border-white/10'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span className="text-[10px] font-bold uppercase text-cyan-400 block">
                        Causa Raiz Identificada (5 Porquês A3):
                      </span>
                      <p className="text-[11px]">
                        {p.a3?.fiveWhys?.rootCause || 'Em investigação na análise A3'}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono pt-1">
                      <div
                        className={`p-2 rounded-xl border ${
                          tintedGlass ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <span className="text-[9px] uppercase text-slate-400 block">Custo / Gasto</span>
                        <span className="font-bold">
                          {formatCurrencyBRL(p.budgetSpent ?? p.estimatedCost ?? 0)}
                        </span>
                      </div>
                      <div
                        className={`p-2 rounded-xl border ${
                          tintedGlass ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <span className="text-[9px] uppercase text-slate-400 block">Projetado</span>
                        <span className="font-bold text-blue-400">
                          {formatCurrencyBRL(p.estimatedSavingsAnnual)}
                        </span>
                      </div>
                      <div
                        className={`p-2 rounded-xl border ${
                          tintedGlass ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <span className="text-[9px] uppercase text-slate-400 block">Realizado</span>
                        <span className="font-bold text-emerald-400">
                          {formatCurrencyBRL(realized)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] text-slate-400">
                      Líder: <strong className={tintedGlass ? 'text-white' : 'text-slate-800'}>{p.leaderName}</strong> • Avanço{' '}
                      <strong className="font-mono text-cyan-400">{prog}%</strong>
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenWorkspaceItem(
                            p,
                            wf === 'aguardando_aprovacao'
                              ? 'aprovacao'
                              : wf === 'nova' || wf === 'em_triagem' || wf === 'revisao_solicitada'
                                ? 'triagem'
                                : 'execucao'
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                          tintedGlass
                            ? 'aptis-glass-subcard border-white/15 text-slate-200 hover:text-white'
                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Marcos &amp; Gestão
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenA3(p, false)}
                        className={`px-3.5 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer ${
                          tintedGlass
                            ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                            : 'bg-slate-900 hover:bg-blue-600 text-white'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Abrir A3
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODO 3: MATRIZ SETORIAL & NÍVEIS KAIZEN */}
      {subView === 'sectors' && (
        <KaizenSectorMatrix
          projects={scopedProjects}
          allowedSectors={allowedSectors}
          canViewAllSectors={isPlantAdmin}
          onOpenA3={p => onOpenA3(p, false)}
          tintedGlass={tintedGlass}
        />
      )}
    </div>
  );
}
