'use client';

import React, { useMemo, useState } from 'react';
import {
  KaizenAreaWorkspaceTab,
  KaizenCategory,
  KaizenChallenge,
  KaizenProject,
  KaizenViewTab
} from '../types';
import {
  KAIZEN_CATEGORY_META,
  WORKFLOW_STATUS_META,
  formatCurrencyBRL,
  getEffectiveProgress,
  getEffectiveRealizedSavings,
  getEffortScore,
  getImpactScore,
  isKaizenCompleted,
  resolveWorkflowStatus
} from '../kaizen-helpers';
import { KaizenLevelBadge } from './KaizenLevelBadge';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Crosshair,
  DollarSign,
  FileText,
  Filter,
  Flame,
  Lightbulb,
  Search,
  Target,
  TrendingUp
} from 'lucide-react';

type StatusQuickFilter = 'all' | 'triage' | 'approval' | 'execution' | 'completed';

interface KaizenRealtimeDashboardProps {
  projects: KaizenProject[];
  challenges: KaizenChallenge[];
  scopeLabel: string;
  onOpenWorkspaceItem: (project: KaizenProject, subTab: KaizenAreaWorkspaceTab) => void;
  onNavigateTab: (tab: KaizenViewTab) => void;
  onOpenA3: (project: KaizenProject, readOnly: boolean) => void;
  tintedGlass?: boolean;
}

export function KaizenRealtimeDashboard({
  projects,
  challenges,
  scopeLabel,
  onOpenWorkspaceItem,
  onNavigateTab,
  onOpenA3,
  tintedGlass = false
}: KaizenRealtimeDashboardProps) {
  const [statusFilter, setStatusFilter] = useState<StatusQuickFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [hoveredDotId, setHoveredDotId] = useState<string | null>(null);

  const activeNonArchived = useMemo(
    () => projects.filter(p => resolveWorkflowStatus(p) !== 'arquivada'),
    [projects]
  );

  // KPIs executivos em tempo real
  const stats = useMemo(() => {
    const total = projects.length;
    let inTriage = 0;
    let awaitingApproval = 0;
    let inExecution = 0;
    let completed = 0;
    let projectedSavings = 0;
    let realizedSavings = 0;
    let monthlyHours = 0;

    for (const p of projects) {
      const wf = resolveWorkflowStatus(p);
      if (wf === 'nova' || wf === 'em_triagem' || wf === 'revisao_solicitada') inTriage += 1;
      else if (wf === 'aguardando_aprovacao') awaitingApproval += 1;
      else if (wf === 'aprovada_execucao' || wf === 'em_execucao') inExecution += 1;
      else if (wf === 'concluida') completed += 1;

      if (wf !== 'arquivada') {
        projectedSavings += p.estimatedSavingsAnnual || 0;
        realizedSavings += getEffectiveRealizedSavings(p);
        monthlyHours += p.hoursSavedMonthly || 0;
      }
    }

    const approvedOrDone = inExecution + completed;
    const approvalRate = total > 0 ? Math.round((approvedOrDone / total) * 100) : 0;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const openChallenges = challenges.filter(c => c.status === 'aberto').length;

    return {
      total,
      inTriage,
      awaitingApproval,
      inExecution,
      completed,
      approvalRate,
      completionRate,
      projectedSavings,
      realizedSavings,
      monthlyHours,
      openChallenges
    };
  }, [projects, challenges]);

  // Filtro rápido na barra superior do Dashboard
  const filteredProjects = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return projects.filter(p => {
      const wf = resolveWorkflowStatus(p);
      if (statusFilter === 'triage' && !['nova', 'em_triagem', 'revisao_solicitada'].includes(wf)) {
        return false;
      }
      if (statusFilter === 'approval' && wf !== 'aguardando_aprovacao') return false;
      if (statusFilter === 'execution' && !['aprovada_execucao', 'em_execucao'].includes(wf)) {
        return false;
      }
      if (statusFilter === 'completed' && wf !== 'concluida') return false;

      if (q) {
        const hay = `${p.title} ${p.sector} ${p.area} ${p.leaderName} ${p.authorName || ''} ${
          p.challengeTitle || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, statusFilter, searchTerm]);

  // Dados do Funil de Melhoria Focada (5 barras)
  const funnelBars = useMemo(() => {
    const base = Math.max(projects.length, 1);
    return [
      {
        id: 'sub',
        label: '1. Ideias Submetidas',
        count: projects.length,
        pct: projects.length > 0 ? 100 : 0,
        gradient: 'linear-gradient(90deg, #38bdf8 0%, #2563eb 100%)'
      },
      {
        id: 'tri',
        label: '2. Em Triagem / Revisão',
        count: stats.inTriage,
        pct: Math.round((stats.inTriage / base) * 100),
        gradient: 'linear-gradient(90deg, #60a5fa 0%, #4f46e5 100%)'
      },
      {
        id: 'apr',
        label: '3. Aguardando Aprovação',
        count: stats.awaitingApproval,
        pct: Math.round((stats.awaitingApproval / base) * 100),
        gradient: 'linear-gradient(90deg, #a855f7 0%, #7c3aed 100%)'
      },
      {
        id: 'exe',
        label: '4. Em Execução (PDCA)',
        count: stats.inExecution,
        pct: Math.round((stats.inExecution / base) * 100),
        gradient: 'linear-gradient(90deg, #f59e0b 0%, #ea580c 100%)'
      },
      {
        id: 'con',
        label: '5. Concluídas & Padronizadas',
        count: stats.completed,
        pct: Math.round((stats.completed / base) * 100),
        gradient: 'linear-gradient(90deg, #34d399 0%, #059669 100%)'
      }
    ];
  }, [projects.length, stats]);

  // Pontos da Matriz Impacto × Esforço (com leve deslocamento determinístico se coincidirem)
  const matrixPoints = useMemo(() => {
    const coordCount = new Map<string, number>();
    return activeNonArchived.map(proj => {
      const impact = getImpactScore(proj);
      const effort = getEffortScore(proj);
      const key = `${effort}-${impact}`;
      const idx = coordCount.get(key) || 0;
      coordCount.set(key, idx + 1);

      const angle = idx * 1.9;
      const radius = idx === 0 ? 0 : Math.min(10, 5 + idx * 2.5);
      // Eixo X: Esforço 1..5 -> 54..330 | Eixo Y: Impacto 5..1 -> 46..172 (preserva faixa limpa p/ títulos dos quadrantes)
      const baseX = 54 + ((effort - 1) / 4) * 276;
      const baseY = 172 - ((impact - 1) / 4) * 126;

      const x = Math.max(44, Math.min(342, baseX + Math.cos(angle) * radius));
      const y = Math.max(40, Math.min(178, baseY + Math.sin(angle) * radius));

      const isQuickWin = impact >= 4 && effort <= 2;
      const isStrategic = impact >= 4 && effort >= 3;
      const dotColor = isKaizenCompleted(proj)
        ? '#10b981'
        : isQuickWin
          ? '#34d399'
          : isStrategic
            ? '#38bdf8'
            : effort <= 2
              ? '#fbbf24'
              : '#fb7185';

      return {
        project: proj,
        impact,
        effort,
        x,
        y,
        dotColor
      };
    });
  }, [activeNonArchived]);

  const inspectedPoint = useMemo(() => {
    if (hoveredDotId) {
      const found = matrixPoints.find(pt => pt.project.id === hoveredDotId);
      if (found) return found;
    }
    return matrixPoints[0] || null;
  }, [hoveredDotId, matrixPoints]);

  // Impacto Financeiro por Categoria (Projetado vs. Realizado)
  const categoryFinancials = useMemo(() => {
    const categories: KaizenCategory[] = [
      'produtividade',
      'qualidade',
      'custo',
      'automação',
      'ergonomia',
      'segurança'
    ];

    const rows = categories.map(cat => {
      const items = activeNonArchived.filter(p => p.category === cat);
      const projected = items.reduce((acc, p) => acc + (p.estimatedSavingsAnnual || 0), 0);
      const realized = items.reduce((acc, p) => acc + getEffectiveRealizedSavings(p), 0);
      return {
        category: cat,
        meta: KAIZEN_CATEGORY_META[cat],
        count: items.length,
        projected,
        realized
      };
    });

    const maxVal = Math.max(1, ...rows.map(r => Math.max(r.projected, r.realized)));
    return { rows, maxVal };
  }, [activeNonArchived]);

  const resolveTargetWorkspaceSubTab = (project: KaizenProject): KaizenAreaWorkspaceTab => {
    const wf = resolveWorkflowStatus(project);
    if (wf === 'aguardando_aprovacao') return 'aprovacao';
    if (wf === 'aprovada_execucao' || wf === 'em_execucao' || wf === 'concluida') return 'execucao';
    if (wf === 'revisao_solicitada') return 'submeter';
    return 'triagem';
  };

  const cardClass = tintedGlass
    ? 'aptis-glass-dark rounded-3xl p-5 border border-white/10 text-white'
    : 'aptis-glass-light bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs text-slate-900';

  return (
    <div className="space-y-5 w-full">
      {/* 1. BARRA RÁPIDA DE FILTRO POR ETAPA & BUSCA */}
      <div
        className={`rounded-2xl p-3.5 border flex flex-col xl:flex-row xl:items-center justify-between gap-3 ${
          tintedGlass
            ? 'aptis-glass-dark border-white/10 text-white'
            : 'aptis-glass-light bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-[11px] font-bold uppercase tracking-wider mr-1 inline-flex items-center gap-1 ${
              tintedGlass ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            <Filter className="w-3.5 h-3.5 text-cyan-400" />
            Recorte:
          </span>
          {(
            [
              { id: 'all', label: `Tudo (${projects.length})` },
              { id: 'triage', label: `Em Triagem (${stats.inTriage})` },
              { id: 'approval', label: `Para Aprovação (${stats.awaitingApproval})` },
              { id: 'execution', label: `Em Execução (${stats.inExecution})` },
              { id: 'completed', label: `Concluídas (${stats.completed})` }
            ] as const
          ).map(pill => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === pill.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : tintedGlass
                    ? 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative min-w-[230px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder={`Filtrar em ${scopeLabel}...`}
              className={`w-full pl-8 pr-3 py-1.5 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                tintedGlass
                  ? 'aptis-glass-input text-white placeholder-slate-400'
                  : 'bg-slate-50 border border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('workspace')}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-sm"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Ir para Gestão de Ideias
          </button>
        </div>
      </div>

      {/* 2. STRIP DE 4 KPIS EM TEMPO REAL (ESTILO BMS MELHORIA FOCADA) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
              Ideias &amp; Kaizens no Funil
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center">
              <Lightbulb className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black font-mono">{stats.total}</span>
            <span className={`text-xs font-semibold ${tintedGlass ? 'text-cyan-300' : 'text-blue-600'}`}>
              em {scopeLabel}
            </span>
          </div>
          <p className={`text-[11px] mt-1.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            <strong>{stats.inTriage}</strong> em triagem • <strong>{stats.awaitingApproval}</strong> p/ aprovação
          </p>
        </div>

        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
              Taxa de Aprovação &amp; Avanço
            </span>
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`text-3xl font-black font-mono ${tintedGlass ? 'text-purple-300' : 'text-purple-700'}`}>
              {stats.approvalRate}%
            </span>
            <span className="text-xs text-slate-400">aprovadas p/ campo</span>
          </div>
          <p className={`text-[11px] mt-1.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            <strong>{stats.inExecution}</strong> em execução • <strong>{stats.completed}</strong> concluídas ({stats.completionRate}%)
          </p>
        </div>

        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
              Economia Projetada vs. Real
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={`text-2xl font-black font-mono ${tintedGlass ? 'text-emerald-300' : 'text-emerald-700'}`}>
              {formatCurrencyBRL(stats.realizedSavings, true)}
            </span>
            <span className="text-[11px] text-slate-400">realizados/ano</span>
          </div>
          <p className={`text-[11px] mt-1.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            Potencial projetado no funil: <strong>{formatCurrencyBRL(stats.projectedSavings)}</strong>
          </p>
        </div>

        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
              Horas Salvas &amp; Desafios
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`text-3xl font-black font-mono ${tintedGlass ? 'text-amber-300' : 'text-amber-600'}`}>
              {stats.monthlyHours}h
            </span>
            <span className="text-xs text-slate-400">liberadas/mês</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('challenges')}
            className={`text-[11px] mt-1.5 inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer ${
              tintedGlass ? 'text-cyan-300' : 'text-blue-600'
            }`}
          >
            <Target className="w-3 h-3" />
            {stats.openChallenges} desafio(s) de melhoria focada aberto(s)
          </button>
        </div>
      </div>

      {/* 3. FUNIL EM TEMPO REAL + MATRIZ INTERATIVA IMPACTO × ESFORÇO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* FUNIL DE CONVERSÃO */}
        <div className={cardClass}>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                Funil de Melhoria Focada em Tempo Real
              </h3>
              <p className={`text-xs mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                Conversão etapa a etapa desde a sugestão no Gemba até a padronização A3.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                tintedGlass
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              Entrega: {stats.completionRate}%
            </span>
          </div>

          <div className="space-y-3.5 pt-1">
            {funnelBars.map(bar => (
              <div key={bar.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">{bar.label}</span>
                  <span className="font-mono font-bold">
                    {bar.count}{' '}
                    <span className={`text-[10px] ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                      ({bar.pct}%)
                    </span>
                  </span>
                </div>
                <div
                  className={`w-full h-3 rounded-full overflow-hidden ${
                    tintedGlass ? 'bg-slate-900/90 border border-white/5' : 'bg-slate-100'
                  }`}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${bar.count > 0 ? Math.max(bar.pct, 6) : 0}%`,
                      background: bar.gradient
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div
            className={`mt-5 pt-3.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${
              tintedGlass ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-500'
            }`}
          >
            <span>Fluxo integrado: Submissão → Triagem → Aprovação → Execução A3 → Mural Inova</span>
            <button
              type="button"
              onClick={() => onNavigateTab('portfolio')}
              className={`font-bold inline-flex items-center gap-1 hover:underline cursor-pointer ${
                tintedGlass ? 'text-cyan-300' : 'text-blue-600'
              }`}
            >
              Abrir Kanban &amp; Portfólio
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* MATRIZ INTERATIVA IMPACTO × ESFORÇO (4 QUADRANTES) */}
        <div className={cardClass}>
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-emerald-400" />
                Matriz de Priorização (Impacto × Esforço)
              </h3>
              <p className={`text-xs mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                Passe o mouse ou clique em um ponto para inspecionar e abrir na área.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                tintedGlass
                  ? 'bg-white/5 text-slate-300 border-white/10'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {matrixPoints.length} iniciativas ativas
            </span>
          </div>

          <div
            className={`rounded-2xl border p-2.5 ${
              tintedGlass ? 'bg-slate-950/65 border-white/10' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <svg viewBox="0 0 380 220" className="w-full h-52 select-none">
              {/* Quadrantes */}
              <rect
                x="32"
                y="14"
                width="158"
                height="92"
                rx="8"
                fill={tintedGlass ? 'rgba(16, 185, 129, 0.10)' : 'rgba(16, 185, 129, 0.08)'}
              />
              <rect
                x="194"
                y="14"
                width="162"
                height="92"
                rx="8"
                fill={tintedGlass ? 'rgba(56, 189, 248, 0.09)' : 'rgba(59, 130, 246, 0.07)'}
              />
              <rect
                x="32"
                y="110"
                width="158"
                height="92"
                rx="8"
                fill={tintedGlass ? 'rgba(245, 158, 11, 0.07)' : 'rgba(245, 158, 11, 0.07)'}
              />
              <rect
                x="194"
                y="110"
                width="162"
                height="92"
                rx="8"
                fill={tintedGlass ? 'rgba(244, 63, 94, 0.07)' : 'rgba(244, 63, 94, 0.06)'}
              />

              {/* Rótulos dos Quadrantes */}
              <text
                x="42"
                y="29"
                fill={tintedGlass ? '#6ee7b7' : '#047857'}
                fontSize="9"
                fontWeight="700"
              >
                ⚡ GANHOS RÁPIDOS (Quick Wins)
              </text>
              <text
                x="204"
                y="29"
                fill={tintedGlass ? '#7dd3fc' : '#1d4ed8'}
                fontSize="9"
                fontWeight="700"
              >
                🚀 PROJETOS ESTRATÉGICOS
              </text>
              <text
                x="42"
                y="194"
                fill={tintedGlass ? '#fcd34d' : '#b45309'}
                fontSize="9"
                fontWeight="700"
              >
                🔧 INCREMENTAIS
              </text>
              <text
                x="204"
                y="194"
                fill={tintedGlass ? '#fda4af' : '#be123c'}
                fontSize="9"
                fontWeight="700"
              >
                ⚠️ REAVALIAR ESFORÇO
              </text>

              {/* Eixos divisores */}
              <line
                x1="192"
                y1="14"
                x2="192"
                y2="202"
                stroke={tintedGlass ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.15)'}
                strokeDasharray="4 4"
              />
              <line
                x1="32"
                y1="108"
                x2="356"
                y2="108"
                stroke={tintedGlass ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.15)'}
                strokeDasharray="4 4"
              />

              {/* Legendas dos Eixos */}
              <text
                x="14"
                y="112"
                fill={tintedGlass ? '#94a3b8' : '#64748b'}
                fontSize="8.5"
                fontWeight="700"
                transform="rotate(-90 14 112)"
                textAnchor="middle"
              >
                IMPACTO (1 a 5)
              </text>
              <text
                x="194"
                y="215"
                fill={tintedGlass ? '#94a3b8' : '#64748b'}
                fontSize="8.5"
                fontWeight="700"
                textAnchor="middle"
              >
                ESFORÇO DE IMPLANTAÇÃO (1 = Baixo → 5 = Alto)
              </text>

              {/* Pontos de Projetos */}
              {matrixPoints.map(pt => {
                const isSelected = inspectedPoint?.project.id === pt.project.id;
                return (
                  <g
                    key={pt.project.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDotId(pt.project.id)}
                    onClick={() =>
                      onOpenWorkspaceItem(pt.project, resolveTargetWorkspaceSubTab(pt.project))
                    }
                  >
                    {isSelected && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={12}
                        fill={pt.dotColor}
                        opacity={0.25}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 7.5 : 6}
                      fill={pt.dotColor}
                      stroke="#ffffff"
                      strokeWidth={isSelected ? 2 : 1.3}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Barra de inspeção da iniciativa selecionada na Matriz */}
          {inspectedPoint ? (
            <div
              className={`mt-3 p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                tintedGlass
                  ? 'aptis-glass-subcard border-white/10'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold truncate">{inspectedPoint.project.title}</span>
                </div>
                <div className={`text-[11px] mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                  {inspectedPoint.project.sector} • Impacto <strong>{inspectedPoint.impact}/5</strong> • Esforço{' '}
                  <strong>{inspectedPoint.effort}/5</strong> •{' '}
                  <strong className={tintedGlass ? 'text-emerald-300' : 'text-emerald-700'}>
                    {formatCurrencyBRL(inspectedPoint.project.estimatedSavingsAnnual)}/ano
                  </strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenWorkspaceItem(
                    inspectedPoint.project,
                    resolveTargetWorkspaceSubTab(inspectedPoint.project)
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
              >
                Abrir na Área
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-400 mt-3 text-center">
              Nenhuma iniciativa ativa para plotar neste recorte.
            </p>
          )}
        </div>
      </div>

      {/* 4. IMPACTO FINANCEIRO POR CATEGORIA INDUSTRIAL (PROJETADO VS. REALIZADO) */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              Retorno Financeiro Anual por Categoria (Projetado vs. Realizado)
            </h3>
            <p className={`text-xs mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
              Comparativo direto entre o ganho estimado na submissão/aprovação e a economia já validada em operação.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              Projetado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              Realizado / Validado
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {categoryFinancials.rows.map(row => {
            const projPct = Math.round((row.projected / categoryFinancials.maxVal) * 100);
            const realPct = Math.round((row.realized / categoryFinancials.maxVal) * 100);
            return (
              <div
                key={row.category}
                className={`p-3.5 rounded-2xl border space-y-2.5 ${
                  tintedGlass ? 'aptis-glass-subcard border-white/10' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                      tintedGlass ? row.meta.darkClass : row.meta.lightClass
                    }`}
                  >
                    {row.meta.label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{row.count} item(ns)</span>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className={tintedGlass ? 'text-slate-400' : 'text-slate-500'}>Projetado:</span>
                    <span className="font-mono font-bold">{formatCurrencyBRL(row.projected)}</span>
                  </div>
                  <div className={`w-full h-2 rounded-full overflow-hidden ${tintedGlass ? 'bg-slate-900' : 'bg-slate-200'}`}>
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all duration-500"
                      style={{ width: `${row.projected > 0 ? Math.max(projPct, 5) : 0}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className={tintedGlass ? 'text-slate-400' : 'text-slate-500'}>Realizado:</span>
                    <span className={`font-mono font-bold ${tintedGlass ? 'text-emerald-300' : 'text-emerald-700'}`}>
                      {formatCurrencyBRL(row.realized)}
                    </span>
                  </div>
                  <div className={`w-full h-2 rounded-full overflow-hidden ${tintedGlass ? 'bg-slate-900' : 'bg-slate-200'}`}>
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                      style={{ width: `${row.realized > 0 ? Math.max(realPct, 5) : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. TABELA DE MOVIMENTAÇÕES RECENTES NO ESCOPO */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              Movimentações &amp; Iniciativas no Escopo ({filteredProjects.length})
            </h3>
            <p className={`text-xs mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
              Clique em qualquer iniciativa para abrir diretamente na fila correspondente (Triagem, Aprovação, Execução ou A3).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead
              className={`border-b uppercase text-[10px] tracking-wider font-bold ${
                tintedGlass
                  ? 'bg-slate-950/60 border-white/10 text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              <tr>
                <th className="py-3 px-3">Iniciativa / Setor</th>
                <th className="py-3 px-3">Status no Fluxo</th>
                <th className="py-3 px-3 text-center">Imp. × Esf.</th>
                <th className="py-3 px-3 text-right">Economia Anual</th>
                <th className="py-3 px-3 text-center">Avanço</th>
                <th className="py-3 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${tintedGlass ? 'divide-white/10' : 'divide-slate-100'}`}>
              {filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Nenhuma ideia ou Kaizen encontrado para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filteredProjects.slice(0, 12).map(proj => {
                  const wf = resolveWorkflowStatus(proj);
                  const wfMeta = WORKFLOW_STATUS_META[wf];
                  const progress = getEffectiveProgress(proj);
                  const realized = getEffectiveRealizedSavings(proj);
                  const targetSubTab = resolveTargetWorkspaceSubTab(proj);

                  return (
                    <tr
                      key={proj.id}
                      className={`transition-colors ${
                        tintedGlass ? 'hover:bg-white/[0.04]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <KaizenLevelBadge level={proj.level} tintedGlass={tintedGlass} />
                          {proj.challengeTitle && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                tintedGlass
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              🎯 Desafio
                            </span>
                          )}
                        </div>
                        <div className="font-bold leading-snug">{proj.title}</div>
                        <div className={`text-[11px] mt-0.5 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                          {proj.sector} ({proj.area}) • Líder: <strong>{proj.leaderName}</strong>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            tintedGlass ? wfMeta.darkBadge : wfMeta.lightBadge
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${wfMeta.dot}`} />
                          {wfMeta.shortLabel}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono font-bold">
                        {getImpactScore(proj)}/5 × {getEffortScore(proj)}/5
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono">
                        <div className="font-bold">
                          {formatCurrencyBRL(proj.estimatedSavingsAnnual)}
                        </div>
                        {realized > 0 && (
                          <div className={`text-[10px] font-bold ${tintedGlass ? 'text-emerald-300' : 'text-emerald-700'}`}>
                            Real: {formatCurrencyBRL(realized)}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex items-center justify-center gap-2">
                          <div
                            className={`w-16 h-2 rounded-full overflow-hidden ${
                              tintedGlass ? 'bg-slate-800' : 'bg-slate-200'
                            }`}
                          >
                            <div
                              className={`h-full rounded-full ${
                                progress >= 100 ? 'bg-emerald-500' : 'bg-cyan-500'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-[11px] w-8 text-right">
                            {progress}%
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenA3(proj, false)}
                            className={`p-1.5 rounded-lg border transition cursor-pointer ${
                              tintedGlass
                                ? 'border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                                : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                            title="Abrir Relatório A3 PDCA"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenWorkspaceItem(proj, targetSubTab)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                              wf === 'concluida'
                                ? tintedGlass
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-blue-600 hover:bg-blue-500 text-white'
                            }`}
                          >
                            {wf === 'concluida' ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                Detalhes
                              </>
                            ) : (
                              <>
                                Gerenciar
                                <ArrowUpRight className="w-3 h-3" />
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
