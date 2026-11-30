'use client';

import React, { useMemo, useState } from 'react';
import type { User } from '@/types';
import type { PlantSector } from '@/types/sectors';
import { ChallengeStatus, KaizenChallenge, KaizenProject } from '../types';
import {
  formatCurrencyBRL,
  getEffectiveRealizedSavings,
  resolveWorkflowStatus
} from '../kaizen-helpers';
import { isPlantAdminUser } from '@/lib/sector-access';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Flame,
  Lightbulb,
  Plus,
  Search,
  Target,
  TrendingUp,
  X
} from 'lucide-react';

const getTodayIso = () => new Date().toISOString().split('T')[0];
const getFutureIso = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
const makeChallengeId = () =>
  `chal-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`;

const CHALLENGE_STATUS_META: Record<
  ChallengeStatus,
  { label: string; darkClass: string; lightClass: string }
> = {
  aberto: {
    label: 'Aberto p/ Ideias',
    darkClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
    lightClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  em_avaliacao: {
    label: 'Em Avaliação Técnica',
    darkClass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
    lightClass: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  encerrado: {
    label: 'Campanha Encerrada',
    darkClass: 'bg-slate-500/20 text-slate-300 border-slate-500/35',
    lightClass: 'bg-slate-100 text-slate-600 border-slate-200'
  }
};

interface KaizenChallengesPanelProps {
  challenges: KaizenChallenge[];
  allProjects: KaizenProject[];
  plantSectors: PlantSector[];
  allowedSectors: PlantSector[];
  effectiveUser: User;
  tenantId: string;
  onAddChallenge: (challenge: KaizenChallenge) => void;
  onUpdateChallengeStatus: (challengeId: string, status: ChallengeStatus) => void;
  onSubmitIdeaForChallenge: (challenge: KaizenChallenge) => void;
  tintedGlass?: boolean;
}

export function KaizenChallengesPanel({
  challenges,
  allProjects,
  plantSectors,
  allowedSectors,
  effectiveUser,
  tenantId,
  onAddChallenge,
  onUpdateChallengeStatus,
  onSubmitIdeaForChallenge,
  tintedGlass = false
}: KaizenChallengesPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ChallengeStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Novo desafio
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sectorId, setSectorId] = useState(allowedSectors[0]?.id || plantSectors[0]?.id || '');
  const [targetSaving, setTargetSaving] = useState('50000');
  const [deadline, setDeadline] = useState(getFutureIso(45));

  const isAdmin = isPlantAdminUser(effectiveUser);
  const canLaunchChallenge = isAdmin || allowedSectors.length > 0;

  const canManageChallenge = (ch: KaizenChallenge) =>
    isAdmin || allowedSectors.some(s => s.id === ch.sectorId);

  // Estatísticas consolidadas por desafio
  const challengeCardsData = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return challenges
      .filter(ch => {
        if (statusFilter !== 'all' && ch.status !== statusFilter) return false;
        if (q) {
          const hay = `${ch.title} ${ch.description} ${ch.sectorName} ${ch.managerName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map(ch => {
        const linked = allProjects.filter(
          p => p.challengeId === ch.id && resolveWorkflowStatus(p) !== 'arquivada'
        );
        const projectedSum = linked.reduce((acc, p) => acc + (p.estimatedSavingsAnnual || 0), 0);
        const realizedSum = linked.reduce((acc, p) => acc + getEffectiveRealizedSavings(p), 0);
        const target = Math.max(ch.targetSavingAnnual || 1, 1);
        const progressPct = Math.min(100, Math.round((projectedSum / target) * 100));

        return {
          challenge: ch,
          linkedCount: linked.length,
          projectedSum,
          realizedSum,
          progressPct
        };
      });
  }, [challenges, allProjects, statusFilter, searchTerm]);

  const summary = useMemo(() => {
    const openCount = challenges.filter(c => c.status === 'aberto').length;
    const totalTarget = challenges.reduce((acc, c) => acc + (c.targetSavingAnnual || 0), 0);
    const linkedProjects = allProjects.filter(
      p => Boolean(p.challengeId) && resolveWorkflowStatus(p) !== 'arquivada'
    );
    const capturedProjected = linkedProjects.reduce(
      (acc, p) => acc + (p.estimatedSavingsAnnual || 0),
      0
    );
    return {
      openCount,
      totalTarget,
      linkedIdeasCount: linkedProjects.length,
      capturedProjected
    };
  }, [challenges, allProjects]);

  const handleCreateChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;

    const sectorPool = isAdmin ? plantSectors : allowedSectors;
    const chosenSector = sectorPool.find(s => s.id === sectorId) || sectorPool[0];

    const newChallenge: KaizenChallenge = {
      id: makeChallengeId(),
      tenantId,
      title: title.trim(),
      description: description.trim(),
      sectorId: chosenSector?.id || 'sec-geral',
      sectorName: chosenSector?.name || 'Planta Geral',
      managerName: chosenSector?.managerName || effectiveUser.name,
      targetSavingAnnual: Number(targetSaving) || 30000,
      deadline: deadline || getFutureIso(30),
      status: 'aberto',
      createdAt: getTodayIso()
    };

    onAddChallenge(newChallenge);
    setTitle('');
    setDescription('');
    setTargetSaving('50000');
    setIsModalOpen(false);
  };

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none';

  return (
    <div className="space-y-5 w-full">
      {/* 1. HERO & KPIS DE CAMPANHAS DE MELHORIA FOCADA */}
      <div
        className={`relative overflow-hidden rounded-3xl p-6 border transition-all ${
          tintedGlass
            ? 'aptis-glass-dark border-white/10 text-white'
            : 'aptis-glass-light bg-white border-slate-200 text-slate-900 shadow-sm'
        }`}
      >
        <div
          className="absolute -top-16 -right-12 w-72 h-72 rounded-full opacity-25 blur-3xl pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(245, 158, 11, 0.7) 0%, rgba(239, 68, 68, 0.25) 65%, transparent 80%)'
          }}
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span
              className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 mb-1.5 ${
                tintedGlass
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <Flame className="w-3 h-3" />
              Inovação Direcionada • Melhoria Focada WCM
            </span>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Desafios &amp; Campanhas Temáticas da Fábrica
            </h2>
            <p className={`text-xs sm:text-sm mt-1 max-w-3xl ${tintedGlass ? 'text-slate-300' : 'text-slate-600'}`}>
              Direcione a criatividade dos operadores para as perdas crônicas prioritárias de cada setor (SMED, Zero Refugo, NR-12, Energia e OEE) com metas claras de captura.
            </p>
          </div>

          {canLaunchChallenge && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shrink-0 self-start lg:self-auto shadow-md"
            >
              <Plus className="w-4 h-4" />
              Lançar Novo Desafio
            </button>
          )}
        </div>

        <div
          className={`relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-5 pt-5 border-t ${
            tintedGlass ? 'border-white/10' : 'border-slate-200'
          }`}
        >
          <div className={`p-3.5 rounded-2xl ${tintedGlass ? 'aptis-glass-subcard' : 'bg-slate-50 border border-slate-200'}`}>
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-400">
              <span>Campanhas Abertas</span>
              <Target className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1">{summary.openCount}</p>
            <span className="text-[10px] text-slate-400">captando ideias agora</span>
          </div>

          <div className={`p-3.5 rounded-2xl ${tintedGlass ? 'aptis-glass-subcard' : 'bg-slate-50 border border-slate-200'}`}>
            <div className="flex items-center justify-between text-xs font-semibold text-cyan-400">
              <span>Ideias Vinculadas</span>
              <Lightbulb className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1">{summary.linkedIdeasCount}</p>
            <span className="text-[10px] text-slate-400">submetidas em desafios</span>
          </div>

          <div className={`p-3.5 rounded-2xl ${tintedGlass ? 'aptis-glass-subcard' : 'bg-slate-50 border border-slate-200'}`}>
            <div className="flex items-center justify-between text-xs font-semibold text-amber-400">
              <span>Meta Anual Somada</span>
              <Flame className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1">
              {formatCurrencyBRL(summary.totalTarget, true)}
            </p>
            <span className="text-[10px] text-slate-400">alvo das campanhas</span>
          </div>

          <div className={`p-3.5 rounded-2xl ${tintedGlass ? 'aptis-glass-subcard' : 'bg-slate-50 border border-slate-200'}`}>
            <div className="flex items-center justify-between text-xs font-semibold text-purple-400">
              <span>Potencial Capturado</span>
              <TrendingUp className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black font-mono mt-1">
              {formatCurrencyBRL(summary.capturedProjected, true)}
            </p>
            <span className="text-[10px] text-slate-400">em propostas ativas</span>
          </div>
        </div>
      </div>

      {/* 2. FILTROS DOS DESAFIOS */}
      <div
        className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          tintedGlass
            ? 'aptis-glass-dark border-white/10 text-white'
            : 'aptis-glass-light bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Todos (${challenges.length})` },
              { id: 'aberto', label: 'Abertos' },
              { id: 'em_avaliacao', label: 'Em Avaliação' },
              { id: 'encerrado', label: 'Encerrados' }
            ] as const
          ).map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                statusFilter === item.id
                  ? 'bg-amber-600 text-white'
                  : tintedGlass
                    ? 'bg-white/5 text-slate-300 hover:bg-white/10'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Buscar campanha ou setor..."
            className={`w-full pl-8 pr-3 py-1.5 rounded-xl text-xs focus:outline-none ${
              tintedGlass
                ? 'aptis-glass-input text-white placeholder-slate-400'
                : 'bg-slate-50 border border-slate-200 text-slate-900'
            }`}
          />
        </div>
      </div>

      {/* 3. GRID DE CARDS DE DESAFIOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {challengeCardsData.map(
          ({ challenge, linkedCount, projectedSum, realizedSum, progressPct }) => {
            const stMeta = CHALLENGE_STATUS_META[challenge.status];
            const managerCanEdit = canManageChallenge(challenge);

            return (
              <div
                key={challenge.id}
                className={`rounded-3xl p-5 border flex flex-col justify-between gap-4 transition-all ${
                  tintedGlass
                    ? 'aptis-glass-dark border-white/10 hover:border-amber-400/40 text-white'
                    : 'aptis-glass-light bg-white border-slate-200 hover:border-amber-400 text-slate-900'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        tintedGlass ? stMeta.darkClass : stMeta.lightClass
                      }`}
                    >
                      {stMeta.label}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Até {challenge.deadline}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-black leading-snug">{challenge.title}</h3>
                    <p
                      className={`text-xs mt-1.5 leading-relaxed ${
                        tintedGlass ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {challenge.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border font-semibold ${
                        tintedGlass
                          ? 'bg-white/5 border-white/10 text-cyan-300'
                          : 'bg-blue-50 border-blue-200 text-blue-700'
                      }`}
                    >
                      <Building2 className="w-3 h-3" />
                      {challenge.sectorName}
                    </span>
                    <span className="text-slate-400">
                      Sponsor: <strong>{challenge.managerName}</strong>
                    </span>
                  </div>
                </div>

                {/* Progresso da Meta Financeira & Ideias Captadas */}
                <div className="space-y-3 pt-3 border-t border-white/10">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        Meta: <strong>{formatCurrencyBRL(challenge.targetSavingAnnual)}</strong>
                      </span>
                      <span className="font-mono font-bold text-emerald-400">
                        {linkedCount} ideia(s) • {progressPct}%
                      </span>
                    </div>
                    <div
                      className={`w-full h-2 rounded-full overflow-hidden ${
                        tintedGlass ? 'bg-slate-900' : 'bg-slate-200'
                      }`}
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>Projetado: {formatCurrencyBRL(projectedSum)}</span>
                      <span>Realizado: {formatCurrencyBRL(realizedSum)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {managerCanEdit ? (
                      <select
                        value={challenge.status}
                        onChange={e =>
                          onUpdateChallengeStatus(
                            challenge.id,
                            e.target.value as ChallengeStatus
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                          tintedGlass
                            ? 'aptis-glass-input text-slate-200 [&>option]:bg-slate-900'
                            : 'bg-slate-100 border border-slate-200 text-slate-700'
                        }`}
                      >
                        <option value="aberto">Status: Aberto</option>
                        <option value="em_avaliacao">Status: Em Avaliação</option>
                        <option value="encerrado">Status: Encerrado</option>
                      </select>
                    ) : (
                      <span className="text-[10px] text-slate-400">Participe com sua equipe</span>
                    )}

                    {challenge.status === 'aberto' ? (
                      <button
                        type="button"
                        onClick={() => onSubmitIdeaForChallenge(challenge)}
                        className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        Submeter Ideia
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Captação fechada
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          }
        )}
      </div>

      {/* MODAL: LANÇAR NOVO DESAFIO DE MELHORIA FOCADA */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
          <div
            className={`rounded-3xl shadow-2xl max-w-lg w-full p-6 relative animate-in fade-in zoom-in-95 duration-150 ${
              tintedGlass
                ? 'aptis-glass-modal text-white border border-white/10'
                : 'bg-white text-slate-900 border border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black flex items-center gap-2 mb-1">
              <Flame className="w-5 h-5 text-amber-400" />
              Lançar Desafio de Melhoria Focada
            </h3>
            <p className={`text-xs mb-4 ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
              Convoque operadores e técnicos para resolver uma perda prioritária do setor.
            </p>

            <form onSubmit={handleCreateChallenge} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold mb-1">Título da Campanha / Desafio *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Ex: Redução de 30% no Tempo de Limpeza CIP..."
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Setor Alvo *</label>
                <select
                  value={sectorId}
                  onChange={e => setSectorId(e.target.value)}
                  className={`${inputClass} font-bold [&>option]:bg-slate-900`}
                >
                  {(isAdmin ? plantSectors : allowedSectors).map(sec => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name} ({sec.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">Contexto &amp; O Que Buscamos *</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Explique o problema foco e que tipo de soluções práticas os operadores podem propor..."
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Meta de Economia Anual (R$)</label>
                  <input
                    type="number"
                    min={1000}
                    value={targetSaving}
                    onChange={e => setTargetSaving(e.target.value)}
                    className={`${inputClass} font-mono font-bold`}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Prazo Limite de Envio</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={e => setDeadline(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer shadow-sm"
                >
                  Publicar Desafio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
