import type { User } from '@/types';
import type { PlantSector } from '@/types/sectors';
import type {
  ContributorRanking,
  KaizenBadge,
  KaizenCategory,
  KaizenLevel,
  KaizenPriority,
  KaizenProject,
  KaizenStage,
  KaizenWorkflowStatus,
  SectorCompletedRanking
} from './types';
import { getAccessibleSectors, isPlantAdminUser } from '@/lib/sector-access';

export const INOVA_LEVEL_POINTS: Record<KaizenLevel, number> = {
  quick: 15,
  standard: 35,
  major: 70,
  advanced: 120
};

export const INOVA_LEADERSHIP_BONUS = 15;
export const INOVA_LIKE_POINTS = 5;
export const INOVA_YOKOTEN_POINTS = 25;

export const WORKFLOW_STATUS_META: Record<
  KaizenWorkflowStatus,
  {
    label: string;
    shortLabel: string;
    darkBadge: string;
    lightBadge: string;
    dot: string;
  }
> = {
  nova: {
    label: 'Nova Submissão',
    shortLabel: 'Nova',
    darkBadge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35',
    lightBadge: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    dot: 'bg-cyan-400'
  },
  em_triagem: {
    label: 'Em Triagem da Área',
    shortLabel: 'Em Triagem',
    darkBadge: 'bg-blue-500/20 text-blue-300 border-blue-500/35',
    lightBadge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-400'
  },
  revisao_solicitada: {
    label: 'Revisão Solicitada',
    shortLabel: 'Revisão',
    darkBadge: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
    lightBadge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-400'
  },
  aguardando_aprovacao: {
    label: 'Aguardando Aprovação',
    shortLabel: 'Para Aprovação',
    darkBadge: 'bg-purple-500/20 text-purple-300 border-purple-500/35',
    lightBadge: 'bg-purple-50 text-purple-700 border-purple-200',
    dot: 'bg-purple-400'
  },
  aprovada_execucao: {
    label: 'Aprovada p/ Execução',
    shortLabel: 'Aprovada',
    darkBadge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/35',
    lightBadge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-400'
  },
  em_execucao: {
    label: 'Em Execução no Gemba',
    shortLabel: 'Em Execução',
    darkBadge: 'bg-sky-500/20 text-sky-300 border-sky-500/35',
    lightBadge: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'bg-sky-400'
  },
  concluida: {
    label: 'Concluída & Padronizada',
    shortLabel: 'Concluída',
    darkBadge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
    lightBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-400'
  },
  arquivada: {
    label: 'Não Aprovada / Arquivada',
    shortLabel: 'Arquivada',
    darkBadge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    lightBadge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-400'
  }
};

export const PRIORITY_META: Record<
  KaizenPriority,
  { label: string; darkBadge: string; lightBadge: string }
> = {
  baixa: {
    label: 'Baixa',
    darkBadge: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
    lightBadge: 'bg-slate-100 text-slate-600 border-slate-200'
  },
  media: {
    label: 'Média',
    darkBadge: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    lightBadge: 'bg-blue-50 text-blue-700 border-blue-200'
  },
  alta: {
    label: 'Alta',
    darkBadge: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
    lightBadge: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  critica: {
    label: 'Crítica',
    darkBadge: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
    lightBadge: 'bg-rose-50 text-rose-700 border-rose-200'
  }
};

export const KAIZEN_CATEGORY_META: Record<
  KaizenCategory,
  {
    label: string;
    shortLabel: string;
    darkClass: string;
    lightClass: string;
    barColor: string;
  }
> = {
  produtividade: {
    label: 'Produtividade & SMED',
    shortLabel: 'Produtividade',
    darkClass: 'bg-blue-500/20 text-blue-300 border-blue-500/35',
    lightClass: 'bg-blue-50 text-blue-700 border-blue-200',
    barColor: '#3b82f6'
  },
  qualidade: {
    label: 'Qualidade & Zero Defeito',
    shortLabel: 'Qualidade',
    darkClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35',
    lightClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    barColor: '#06b6d4'
  },
  segurança: {
    label: 'Segurança & NR',
    shortLabel: 'Segurança',
    darkClass: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
    lightClass: 'bg-rose-50 text-rose-700 border-rose-200',
    barColor: '#f43f5e'
  },
  ergonomia: {
    label: 'Ergonomia & Bem-estar',
    shortLabel: 'Ergonomia',
    darkClass: 'bg-purple-500/20 text-purple-300 border-purple-500/35',
    lightClass: 'bg-purple-50 text-purple-700 border-purple-200',
    barColor: '#a855f7'
  },
  custo: {
    label: 'Redução de Custo & Insumos',
    shortLabel: 'Custo',
    darkClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
    lightClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barColor: '#10b981'
  },
  automação: {
    label: 'Automação & Digitalização',
    shortLabel: 'Automação',
    darkClass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
    lightClass: 'bg-amber-50 text-amber-700 border-amber-200',
    barColor: '#f59e0b'
  }
};

export function formatCurrencyBRL(value: number, compact = false): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  if (compact && Math.abs(safeVal) >= 1000) {
    return `R$ ${(safeVal / 1000).toLocaleString('pt-BR', {
      minimumFractionDigits: safeVal % 1000 === 0 ? 0 : 1,
      maximumFractionDigits: 1
    })}k`;
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0
  }).format(safeVal);
}

export function formatNowBR(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function resolveWorkflowStatus(
  project: Pick<KaizenProject, 'workflowStatus' | 'stage'>
): KaizenWorkflowStatus {
  if (project.workflowStatus && WORKFLOW_STATUS_META[project.workflowStatus]) {
    return project.workflowStatus;
  }
  switch (project.stage) {
    case 'standardized':
      return 'concluida';
    case 'implementation':
      return 'em_execucao';
    case 'analysis':
      return 'aguardando_aprovacao';
    case 'ideation':
    default:
      return 'em_triagem';
  }
}

export function mapWorkflowStatusToStage(status: KaizenWorkflowStatus): KaizenStage {
  switch (status) {
    case 'nova':
    case 'em_triagem':
    case 'revisao_solicitada':
      return 'ideation';
    case 'aguardando_aprovacao':
    case 'arquivada':
      return 'analysis';
    case 'aprovada_execucao':
    case 'em_execucao':
      return 'implementation';
    case 'concluida':
      return 'standardized';
  }
}

export function isKaizenCompleted(
  project?: Pick<KaizenProject, 'stage' | 'workflowStatus'> | null
): boolean {
  if (!project) return false;
  const wf = resolveWorkflowStatus(project);
  if (wf === 'arquivada') return false;
  return project.stage === 'standardized' || wf === 'concluida';
}

export function getEffectiveProgress(project: KaizenProject): number {
  const wf = resolveWorkflowStatus(project);
  if (wf === 'concluida' || project.stage === 'standardized') return 100;
  if (wf === 'arquivada') return 0;

  if (typeof project.progressPercent === 'number' && Number.isFinite(project.progressPercent)) {
    return Math.max(0, Math.min(100, Math.round(project.progressPercent)));
  }

  const actions = Array.isArray(project.a3?.actionPlan) ? project.a3.actionPlan : [];
  if ((wf === 'em_execucao' || wf === 'aprovada_execucao') && actions.length > 0) {
    const done = actions.filter(a => a.status === 'done').length;
    const doing = actions.filter(a => a.status === 'doing').length;
    return Math.min(95, Math.max(20, Math.round(((done + doing * 0.5) / actions.length) * 100)));
  }

  switch (wf) {
    case 'em_execucao':
      return 55;
    case 'aprovada_execucao':
      return 25;
    case 'aguardando_aprovacao':
      return 15;
    case 'em_triagem':
    case 'nova':
    case 'revisao_solicitada':
    default:
      return 5;
  }
}

export function getEffectiveRealizedSavings(project: KaizenProject): number {
  if (
    typeof project.realizedSavingsAnnual === 'number' &&
    Number.isFinite(project.realizedSavingsAnnual)
  ) {
    return project.realizedSavingsAnnual;
  }
  if (isKaizenCompleted(project)) {
    return project.a3?.savingsAnnual || project.estimatedSavingsAnnual || 0;
  }
  return 0;
}

export function getImpactScore(project: KaizenProject): number {
  if (typeof project.impactScore === 'number' && Number.isFinite(project.impactScore)) {
    return Math.max(1, Math.min(5, Math.round(project.impactScore)));
  }
  if (project.level === 'advanced' || (project.estimatedSavingsAnnual || 0) >= 100000) return 5;
  if (project.level === 'major' || (project.estimatedSavingsAnnual || 0) >= 35000) return 4;
  if (project.level === 'standard') return 4;
  return 3;
}

export function getEffortScore(project: KaizenProject): number {
  if (typeof project.effortScore === 'number' && Number.isFinite(project.effortScore)) {
    return Math.max(1, Math.min(5, Math.round(project.effortScore)));
  }
  switch (project.level) {
    case 'quick':
      return 1;
    case 'standard':
      return 2;
    case 'major':
      return 4;
    case 'advanced':
      return 5;
    default:
      return 2;
  }
}

export function normalizeSectorText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Verifica se um projeto Kaizen pertence a um determinado setor da planta.
 * Suporta tanto o novo vínculo exato por `sectorId` quanto projetos legados vinculados por nome.
 */
export function kaizenBelongsToSector(
  project: Pick<KaizenProject, 'sectorId' | 'sector'>,
  sector: Pick<PlantSector, 'id' | 'code' | 'name'>
): boolean {
  if (!project || !sector) return false;
  if (project.sectorId) {
    return project.sectorId === sector.id;
  }

  const projNorm = normalizeSectorText(project.sector);
  const secNameNorm = normalizeSectorText(sector.name);
  const secCodeNorm = normalizeSectorText(sector.code);

  if (!projNorm) return false;
  if (projNorm === secNameNorm || projNorm === secCodeNorm) return true;
  if (secNameNorm.includes(projNorm) || projNorm.includes(secNameNorm)) return true;

  const projPrimaryWord = projNorm.split(' ').find(w => w.length >= 5);
  const secPrimaryWord = secNameNorm.split(' ').find(w => w.length >= 5);
  if (projPrimaryWord && secPrimaryWord && projPrimaryWord === secPrimaryWord) {
    return true;
  }

  return false;
}

export function isKaizenAuthoredByUser(project: KaizenProject, user?: User | null): boolean {
  if (!project || !user) return false;
  if (project.authorId && project.authorId === user.id) return true;
  const userNorm = normalizeSectorText(user.name || '');
  if (!userNorm) return false;
  const authorNorm = normalizeSectorText(project.authorName || '');
  const leaderNorm = normalizeSectorText(project.leaderName || '');
  return authorNorm === userNorm || leaderNorm === userNorm;
}

/**
 * Filtra os projetos de GESTÃO DE ÁREA que o usuário logado tem permissão de gerenciar.
 * Admin da planta vê todos; Gestor de Área vê estritamente os setores vinculados ao seu perfil.
 */
export function filterKaizensForUser(
  projects: KaizenProject[],
  plantSectors: PlantSector[],
  user?: User | null
): KaizenProject[] {
  if (!Array.isArray(projects)) return [];
  if (!user) return [];
  if (isPlantAdminUser(user)) return projects;

  const accessible = getAccessibleSectors(plantSectors, user);
  if (accessible.length === 0) return [];

  return projects.filter(proj =>
    accessible.some(sector => kaizenBelongsToSector(proj, sector))
  );
}

/**
 * Retorna todas as ideias submetidas pelo próprio usuário logado (independentemente do setor destino),
 * permitindo acompanhar feedbacks personalizados do gestor e reenviar ajustes solicitados.
 */
export function getMySubmittedKaizens(
  projects: KaizenProject[],
  user?: User | null
): KaizenProject[] {
  if (!Array.isArray(projects) || !user) return [];
  return projects.filter(p => isKaizenAuthoredByUser(p, user));
}

/**
 * Determina se o usuário pode gerenciar (triar, aprovar, executar, editar A3, publicar) um projeto Kaizen.
 */
export function canEditKaizen(
  project: KaizenProject,
  plantSectors: PlantSector[],
  user?: User | null
): boolean {
  if (!user || !project) return false;
  if (isPlantAdminUser(user)) return true;

  const accessible = getAccessibleSectors(plantSectors, user);
  return accessible.some(sector => kaizenBelongsToSector(project, sector));
}

/**
 * REGRA DE OURO DO FEED INOVA:
 * Somente projetos efetivamente concluídos e implementados podem subir para o Feed!
 */
export function canPublishToFeed(
  project?: Pick<KaizenProject, 'stage' | 'workflowStatus'> | null
): boolean {
  return isKaizenCompleted(project);
}

/**
 * Retorna exclusivamente os projetos públicos do Feed Inova da Fábrica.
 * Aplica trava dupla: precisa estar concluído/padronizado E marcado com `isPublishedToFeed === true`.
 */
export function getPublishedFeedProjects(projects: KaizenProject[]): KaizenProject[] {
  if (!Array.isArray(projects)) return [];
  return projects.filter(p => Boolean(p && isKaizenCompleted(p) && p.isPublishedToFeed === true));
}

export function getKaizenLikesCount(project: Pick<KaizenProject, 'likes'>): number {
  return Array.isArray(project.likes) ? project.likes.length : 0;
}

export function computeContributorBadges(stats: {
  totalCompleted: number;
  likesReceived: number;
  replicationsReceived: number;
  totalSavings: number;
}): KaizenBadge[] {
  const badges: KaizenBadge[] = [];

  if (stats.totalCompleted >= 3) {
    badges.push({
      id: 'kaizen_master',
      label: 'Mestre Kaizen',
      icon: '🏆',
      description: '3 ou mais projetos concluídos e implementados',
      darkClass: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
      lightClass: 'bg-amber-50 text-amber-700 border-amber-200'
    });
  } else if (stats.totalCompleted >= 1) {
    badges.push({
      id: 'first_delivery',
      label: 'Implementador',
      icon: '🚀',
      description: 'Projeto Kaizen entregue na prática',
      darkClass: 'bg-blue-500/20 text-blue-300 border-blue-400/35',
      lightClass: 'bg-blue-50 text-blue-700 border-blue-200'
    });
  }

  if (stats.likesReceived >= 5) {
    badges.push({
      id: 'plant_favorite',
      label: 'Destaque da Planta',
      icon: '❤️',
      description: '5 ou mais curtidas no Feed Inova',
      darkClass: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
      lightClass: 'bg-rose-50 text-rose-700 border-rose-200'
    });
  }

  if (stats.replicationsReceived >= 1) {
    badges.push({
      id: 'yokoten_multiplier',
      label: 'Multiplicador Yokoten',
      icon: '🔁',
      description: 'Melhoria replicada em outra área da fábrica',
      darkClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/35',
      lightClass: 'bg-cyan-50 text-cyan-700 border-cyan-200'
    });
  }

  if (stats.totalSavings >= 50000) {
    badges.push({
      id: 'waste_hunter',
      label: 'Caçador de Desperdícios',
      icon: '💰',
      description: 'R$ 50k+ em economia anual gerada',
      darkClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
      lightClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    });
  }

  return badges;
}

/**
 * Constrói o Ranking Público Inova da Fábrica considerando EXCLUSIVAMENTE
 * projetos concluídos e implementados para XP Inova (evita efeito vaidade),
 * mas contabilizando também o volume total de ideias submetidas (`submittedCount`).
 */
export function buildInovaLeaderboard(projects: KaizenProject[]): ContributorRanking[] {
  const safeAll = Array.isArray(projects) ? projects.filter(Boolean) : [];
  const completedProjects = safeAll.filter(p => isKaizenCompleted(p));

  const submittedMap = new Map<string, number>();
  for (const p of safeAll) {
    if (resolveWorkflowStatus(p) === 'arquivada') continue;
    const primaryAuthor = (p.authorName || p.leaderName || '').trim();
    if (primaryAuthor) {
      submittedMap.set(primaryAuthor, (submittedMap.get(primaryAuthor) || 0) + 1);
    }
  }

  const map = new Map<
    string,
    {
      name: string;
      role: string;
      department: string;
      ledCount: number;
      participatedCount: number;
      publishedCount: number;
      likesReceived: number;
      replicationsReceived: number;
      totalPoints: number;
      totalSavingsGenerated: number;
      totalHoursSaved: number;
      completedProjects: KaizenProject[];
    }
  >();

  for (const p of completedProjects) {
    const levelPts = INOVA_LEVEL_POINTS[p.level] || 20;
    const likesCount = p.isPublishedToFeed ? getKaizenLikesCount(p) : 0;
    const replicationsCount = p.isPublishedToFeed ? p.replicationCount || 0 : 0;
    const effectiveSaving = getEffectiveRealizedSavings(p) || p.estimatedSavingsAnnual || 0;

    // 1. Líder do Kaizen concluído
    if (p.leaderName && p.leaderName.trim()) {
      const leaderKey = p.leaderName.trim();
      const current = map.get(leaderKey) || {
        name: leaderKey,
        role: p.leaderRole || 'Líder Kaizen',
        department: p.sector || 'Fábrica',
        ledCount: 0,
        participatedCount: 0,
        publishedCount: 0,
        likesReceived: 0,
        replicationsReceived: 0,
        totalPoints: 0,
        totalSavingsGenerated: 0,
        totalHoursSaved: 0,
        completedProjects: []
      };

      current.ledCount += 1;
      if (p.isPublishedToFeed) current.publishedCount += 1;
      current.likesReceived += likesCount;
      current.replicationsReceived += replicationsCount;
      current.totalPoints +=
        levelPts +
        INOVA_LEADERSHIP_BONUS +
        likesCount * INOVA_LIKE_POINTS +
        replicationsCount * INOVA_YOKOTEN_POINTS;
      current.totalSavingsGenerated += effectiveSaving;
      current.totalHoursSaved += p.hoursSavedMonthly || 0;
      current.completedProjects.push(p);

      map.set(leaderKey, current);
    }

    // 2. Participantes do time do Kaizen concluído
    const team = Array.isArray(p.teamMembers) ? p.teamMembers : [];
    const seenMembers = new Set<string>();
    for (const rawMember of team) {
      const member = (rawMember || '').trim();
      if (!member || member === p.leaderName?.trim() || seenMembers.has(member)) continue;
      seenMembers.add(member);

      const current = map.get(member) || {
        name: member,
        role: 'Coautor / Equipe Kaizen',
        department: p.sector || 'Fábrica',
        ledCount: 0,
        participatedCount: 0,
        publishedCount: 0,
        likesReceived: 0,
        replicationsReceived: 0,
        totalPoints: 0,
        totalSavingsGenerated: 0,
        totalHoursSaved: 0,
        completedProjects: []
      };

      current.participatedCount += 1;
      if (p.isPublishedToFeed) current.publishedCount += 1;
      current.likesReceived += likesCount;
      current.replicationsReceived += replicationsCount;
      current.totalPoints +=
        Math.round(levelPts * 0.5) +
        Math.round(likesCount * INOVA_LIKE_POINTS * 0.5) +
        Math.round(replicationsCount * INOVA_YOKOTEN_POINTS * 0.5);
      current.totalSavingsGenerated += Math.round(effectiveSaving * 0.5);
      current.totalHoursSaved += Math.round((p.hoursSavedMonthly || 0) * 0.5);
      current.completedProjects.push(p);

      map.set(member, current);
    }
  }

  return Array.from(map.values())
    .map(entry => {
      const totalKaizens = entry.ledCount + entry.participatedCount;
      const submittedCount = Math.max(entry.ledCount, submittedMap.get(entry.name) || 0);
      const badges = computeContributorBadges({
        totalCompleted: totalKaizens,
        likesReceived: entry.likesReceived,
        replicationsReceived: entry.replicationsReceived,
        totalSavings: entry.totalSavingsGenerated
      });

      return {
        ...entry,
        submittedCount,
        totalKaizens,
        badges
      };
    })
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.totalKaizens !== a.totalKaizens) return b.totalKaizens - a.totalKaizens;
      return b.likesReceived - a.likesReceived;
    });
}

/**
 * Ranking saudável de áreas com mais Kaizens FINALIZADOS na planta (sem expor pendências privadas).
 */
export function buildCompletedSectorLeaderboard(
  projects: KaizenProject[]
): SectorCompletedRanking[] {
  const completedProjects = (Array.isArray(projects) ? projects : []).filter(p =>
    isKaizenCompleted(p)
  );

  const map = new Map<string, SectorCompletedRanking>();

  for (const p of completedProjects) {
    const sectorName = (p.sector || 'Geral').trim();
    const current = map.get(sectorName) || {
      sector: sectorName,
      completedCount: 0,
      publishedCount: 0,
      totalLikes: 0,
      totalReplications: 0,
      totalSavings: 0,
      totalHoursSaved: 0
    };

    current.completedCount += 1;
    if (p.isPublishedToFeed) {
      current.publishedCount += 1;
      current.totalLikes += getKaizenLikesCount(p);
      current.totalReplications += p.replicationCount || 0;
    }
    current.totalSavings += getEffectiveRealizedSavings(p) || p.estimatedSavingsAnnual || 0;
    current.totalHoursSaved += p.hoursSavedMonthly || 0;

    map.set(sectorName, current);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
    return b.totalLikes - a.totalLikes;
  });
}
