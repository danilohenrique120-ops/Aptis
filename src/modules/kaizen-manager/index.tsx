'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { useTenant } from '@/context/tenant-context';
import { useTenantStorage } from '@/hooks/use-tenant-storage';
import { usePlantSectors } from '@/hooks/use-plant-sectors';
import { DEFAULT_PLANT_SECTORS, PlantSector } from '@/types/sectors';
import { getAccessibleSectors, isPlantAdminUser } from '@/lib/sector-access';
import {
  ChallengeStatus,
  KaizenAreaWorkspaceTab,
  KaizenCategory,
  KaizenChallenge,
  KaizenFeedComment,
  KaizenProject,
  KaizenStage,
  KaizenViewTab,
  KaizenWorkflowStatus
} from './types';
import {
  canEditKaizen,
  canPublishToFeed,
  filterKaizensForUser,
  formatCurrencyBRL,
  getEffectiveRealizedSavings,
  getPublishedFeedProjects,
  isKaizenCompleted,
  kaizenBelongsToSector,
  resolveWorkflowStatus
} from './kaizen-helpers';
import { INITIAL_KAIZEN_CHALLENGES, INITIAL_KAIZEN_PROJECTS } from './mock-data';
import { KaizenRealtimeDashboard } from './components/KaizenRealtimeDashboard';
import { KaizenAreaWorkspace } from './components/KaizenAreaWorkspace';
import { KaizenChallengesPanel } from './components/KaizenChallengesPanel';
import { KaizenPortfolioPanel } from './components/KaizenPortfolioPanel';
import { KaizenA3Modal } from './components/KaizenA3Modal';
import { NewKaizenModal } from './components/NewKaizenModal';
import { KaizenInovaFeedPanel } from './components/KaizenInovaFeedPanel';
import { KaizenInovaRankingPanel } from './components/KaizenInovaRankingPanel';
import { PlantSectorsManagerModal } from '@/components/modals/PlantSectorsManagerModal';
import { SmartExcelImporterModal } from '@/components/common/SmartExcelImporterModal';
import { EXCEL_IMPORT_CONFIGS } from '@/config/excel-templates-config';
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  DollarSign,
  FileSpreadsheet,
  Flame,
  Globe,
  Kanban,
  Lightbulb,
  Lock,
  Plus,
  PlusCircle,
  Sparkles,
  Trash2,
  Trophy
} from 'lucide-react';

const getTodayIso = () => new Date().toISOString().split('T')[0];
const createKaizenId = (prefix = 'kz') =>
  `${prefix}-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`;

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

export default function KaizenManagerModule() {
  const { currentTenant, effectiveUser, isSimulatingManager, simulateAreaManager } = useTenant();
  const isPlantAdmin = isPlantAdminUser(effectiveUser);

  const { sectors: plantSectors } = usePlantSectors();
  const safePlantSectors: PlantSector[] = useMemo(
    () =>
      Array.isArray(plantSectors) && plantSectors.length > 0
        ? plantSectors
        : DEFAULT_PLANT_SECTORS,
    [plantSectors]
  );

  // Setores sob responsabilidade gerencial do usuário logado
  const accessibleSectors = useMemo(
    () => getAccessibleSectors(safePlantSectors, effectiveUser),
    [safePlantSectors, effectiveUser]
  );
  const canManageAnySector = isPlantAdmin || accessibleSectors.length > 0;

  const [projects, setProjects] = useTenantStorage<KaizenProject[]>(
    'kaizen-manager',
    'projects',
    INITIAL_KAIZEN_PROJECTS
  );
  const [challenges, setChallenges] = useTenantStorage<KaizenChallenge[]>(
    'kaizen-manager',
    'challenges',
    INITIAL_KAIZEN_CHALLENGES
  );

  const safeProjects = useMemo(() => (Array.isArray(projects) ? projects : []), [projects]);
  const safeChallenges = useMemo(
    () => (Array.isArray(challenges) ? challenges : []),
    [challenges]
  );

  // Projetos privados de gestão visíveis somente para as áreas autorizadas do gestor/admin
  const accessibleProjects = useMemo(
    () => filterKaizensForUser(safeProjects, safePlantSectors, effectiveUser),
    [safeProjects, safePlantSectors, effectiveUser]
  );

  // Projetos públicos do Mural Inova (estritamente Concluídos + Publicados)
  const publishedFeedProjects = useMemo(
    () => getPublishedFeedProjects(safeProjects),
    [safeProjects]
  );

  // Navegação principal e contexto da Gestão de Ideias por Área
  const [rawActiveTab, setActiveTab] = useState<KaizenViewTab>('dashboard');
  const [workspaceSubTab, setWorkspaceSubTab] = useState<KaizenAreaWorkspaceTab>('submeter');
  const [workspaceSelectedId, setWorkspaceSelectedId] = useState<string | null>(null);
  const [preselectedChallenge, setPreselectedChallenge] = useState<KaizenChallenge | null>(null);

  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Modais
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isSectorModalOpen, setIsSectorModalOpen] = useState(false);
  const [selectedA3State, setSelectedA3State] = useState<{
    project: KaizenProject;
    readOnly: boolean;
  } | null>(null);
  const [isExcelImporterOpen, setIsExcelImporterOpen] = useState(false);

  const tintedGlass = useSyncExternalStore(
    subscribeTintedGlass,
    getTintedGlassSnapshot,
    getTintedGlassServerSnapshot
  );

  // Se for colaborador puro (sem setor gerenciado), mantém nas abas colaborativas/públicas
  const activeTab: KaizenViewTab = useMemo(() => {
    if (!canManageAnySector && (rawActiveTab === 'dashboard' || rawActiveTab === 'portfolio')) {
      return 'workspace';
    }
    return rawActiveTab;
  }, [canManageAnySector, rawActiveTab]);

  // Filtro de setor derivado de forma segura (sem setState em effect)
  const effectiveSectorFilter = useMemo(() => {
    if (isPlantAdmin) {
      if (sectorFilter === 'all') return 'all';
      return safePlantSectors.some(s => s.id === sectorFilter) ? sectorFilter : 'all';
    }
    if (accessibleSectors.length <= 1) {
      return accessibleSectors[0]?.id || 'all';
    }
    if (sectorFilter === 'all') return 'all';
    return accessibleSectors.some(s => s.id === sectorFilter) ? sectorFilter : 'all';
  }, [isPlantAdmin, sectorFilter, safePlantSectors, accessibleSectors]);

  const activeSectorObj = useMemo(
    () =>
      effectiveSectorFilter !== 'all'
        ? safePlantSectors.find(s => s.id === effectiveSectorFilter) || null
        : null,
    [effectiveSectorFilter, safePlantSectors]
  );

  const activeSectorLabel = useMemo(() => {
    if (!canManageAnySector) return 'Portal do Colaborador';
    if (effectiveSectorFilter === 'all') {
      return isPlantAdmin ? 'Fábrica Inteira' : 'Minhas Áreas';
    }
    return activeSectorObj ? `${activeSectorObj.name} (${activeSectorObj.code})` : 'Área Ativa';
  }, [canManageAnySector, effectiveSectorFilter, isPlantAdmin, activeSectorObj]);

  // Projetos dentro do recorte ativo de setor
  const scopedProjects = useMemo(() => {
    if (!activeSectorObj) return accessibleProjects;
    return accessibleProjects.filter(p => kaizenBelongsToSector(p, activeSectorObj));
  }, [accessibleProjects, activeSectorObj]);

  // Desafios visíveis no Painel Tempo Real conforme setor selecionado
  const scopedChallenges = useMemo(() => {
    if (!activeSectorObj) return safeChallenges;
    return safeChallenges.filter(c => c.sectorId === activeSectorObj.id);
  }, [safeChallenges, activeSectorObj]);

  const showToast = (message: string) => {
    setFeedbackBanner(message);
    setTimeout(() => setFeedbackBanner(null), 4500);
  };

  // Importação de Excel protegida pelo escopo de setores do usuário
  const handleImportKaizenExcel = (rows: Record<string, unknown>[]) => {
    const fallbackSector = accessibleSectors[0] || safePlantSectors[0];
    const today = getTodayIso();

    const newKaizens: KaizenProject[] = rows.map((row, idx) => {
      const rawCat = String(row.category || '').trim().toLowerCase();
      let category: KaizenCategory = 'produtividade';
      if (rawCat.includes('segur')) category = 'segurança';
      else if (rawCat.includes('qual')) category = 'qualidade';
      else if (rawCat.includes('cust')) category = 'custo';
      else if (rawCat.includes('ergo')) category = 'ergonomia';
      else if (rawCat.includes('auto')) category = 'automação';

      const rawStage = String(row.stage || '').trim().toLowerCase();
      let stage: KaizenStage = 'ideation';
      let workflowStatus: KaizenWorkflowStatus = 'em_triagem';
      if (rawStage.includes('anal') || rawStage.includes('aprov')) {
        stage = 'analysis';
        workflowStatus = 'aguardando_aprovacao';
      } else if (rawStage.includes('impl') || rawStage.includes('exec')) {
        stage = 'implementation';
        workflowStatus = 'em_execucao';
      } else if (rawStage.includes('conc') || rawStage.includes('padr')) {
        stage = 'standardized';
        workflowStatus = 'concluida';
      }

      const savings = Number(row.impactValue) || 5000;
      const rawSectorText = String(row.sector || '').trim();
      const matchedSector =
        accessibleSectors.find(
          s =>
            s.name.toLowerCase() === rawSectorText.toLowerCase() ||
            s.code.toLowerCase() === rawSectorText.toLowerCase()
        ) || fallbackSector;
      const authorStr = String(row.author || effectiveUser.name || 'Líder Kaizen').trim();

      return {
        id: `kz-imp-${Date.now()}-${idx}`,
        tenantId: currentTenant.id,
        title: String(row.title || 'Iniciativa Kaizen').trim(),
        level: savings > 50000 ? 'major' : savings > 15000 ? 'standard' : 'quick',
        category,
        stage,
        workflowStatus,
        priority: 'media',
        sectorId: matchedSector?.id,
        sector: matchedSector?.name || rawSectorText || 'Operações Fabris',
        area: 'Chão de Fábrica',
        authorName: authorStr,
        leaderName: authorStr,
        leaderRole: 'Operador / Melhoria Contínua',
        teamMembers: [authorStr],
        problem: String(row.description || 'Desvio identificado na rotina de chão de fábrica.').trim(),
        estimatedSavingsAnnual: savings,
        realizedSavingsAnnual: stage === 'standardized' ? savings : 0,
        hoursSavedMonthly: Math.round(savings / 500),
        progressPercent: stage === 'standardized' ? 100 : stage === 'implementation' ? 50 : 10,
        createdAt: today,
        updatedAt: today,
        completedAt: stage === 'standardized' ? today : undefined,
        isPublishedToFeed: false,
        likes: [],
        comments: [],
        replicationCount: 0,
        a3: {
          background: String(row.description || '').trim(),
          problemStatement: 'Desvio identificado na rotina de chão de fábrica.',
          currentCondition: '',
          fiveWhys: { why1: '', why2: '', why3: '', why4: '', why5: '', rootCause: '' },
          targetCondition: '',
          targetKpiGoal: 'Otimização de processo',
          actionPlan: [],
          verificationResults: '',
          savingsAnnual: savings,
          hoursSavedMonthly: Math.round(savings / 500),
          isTargetAchieved: stage === 'standardized',
          standardizationSummary: '',
          skillsMatrixUpdated: false,
          lessonsLearned: ''
        }
      };
    });

    setProjects(prev => [...newKaizens, ...(Array.isArray(prev) ? prev : [])]);

    return {
      successCount: newKaizens.length,
      message: `${newKaizens.length} projetos Kaizen importados para suas áreas autorizadas!`
    };
  };

  // CRUD de Projetos & Desafios
  const handleAddProject = (newProject: KaizenProject) => {
    setProjects(prev => [newProject, ...(Array.isArray(prev) ? prev : [])]);
  };

  const handleUpdateProject = (updatedProject: KaizenProject) => {
    setProjects(prev =>
      (Array.isArray(prev) ? prev : []).map(p =>
        p.id === updatedProject.id ? updatedProject : p
      )
    );
  };

  const handleAddChallenge = (newChallenge: KaizenChallenge) => {
    setChallenges(prev => [newChallenge, ...(Array.isArray(prev) ? prev : [])]);
    showToast(`Desafio "${newChallenge.title}" lançado para ${newChallenge.sectorName}!`);
  };

  const handleUpdateChallengeStatus = (challengeId: string, status: ChallengeStatus) => {
    setChallenges(prev =>
      (Array.isArray(prev) ? prev : []).map(c =>
        c.id === challengeId ? { ...c, status } : c
      )
    );
    showToast('Status da campanha atualizado!');
  };

  const handleAdvanceStage = (id: string, currentStage: KaizenStage) => {
    const order: KaizenStage[] = ['ideation', 'analysis', 'implementation', 'standardized'];
    const currentIndex = order.indexOf(currentStage);
    if (currentIndex < order.length - 1) {
      const nextStage = order[currentIndex + 1];
      const nextWf: KaizenWorkflowStatus =
        nextStage === 'analysis'
          ? 'aguardando_aprovacao'
          : nextStage === 'implementation'
            ? 'em_execucao'
            : 'concluida';
      const today = getTodayIso();

      setProjects(prev =>
        (Array.isArray(prev) ? prev : []).map(p => {
          if (p.id === id) {
            return {
              ...p,
              stage: nextStage,
              workflowStatus: nextWf,
              progressPercent:
                nextStage === 'standardized'
                  ? 100
                  : nextStage === 'implementation'
                    ? Math.max(p.progressPercent || 0, 50)
                    : Math.max(p.progressPercent || 0, 20),
              realizedSavingsAnnual:
                nextStage === 'standardized'
                  ? p.realizedSavingsAnnual || p.estimatedSavingsAnnual
                  : p.realizedSavingsAnnual,
              updatedAt: today,
              completedAt: nextStage === 'standardized' ? p.completedAt || today : p.completedAt
            };
          }
          return p;
        })
      );

      if (nextStage === 'standardized') {
        showToast('Kaizen concluído e padronizado (100%)! Agora ele já pode subir para o Feed Inova.');
      }
    }
  };

  // Camada Social & Feed Inova
  const handlePublishToFeed = (projectId: string, feedSummary?: string) => {
    const today = getTodayIso();
    setProjects(prev =>
      (Array.isArray(prev) ? prev : []).map(p => {
        if (p.id !== projectId) return p;
        if (!canPublishToFeed(p) || !canEditKaizen(p, safePlantSectors, effectiveUser)) {
          return p;
        }
        return {
          ...p,
          stage: 'standardized',
          workflowStatus: 'concluida',
          progressPercent: 100,
          isPublishedToFeed: true,
          publishedAt: p.publishedAt || today,
          publishedBy: effectiveUser.name,
          feedSummary:
            feedSummary ||
            p.feedSummary ||
            p.a3?.verificationResults ||
            p.a3?.lessonsLearned,
          likes: Array.isArray(p.likes) ? p.likes : [],
          comments: Array.isArray(p.comments) ? p.comments : [],
          replicationCount: p.replicationCount || 0
        };
      })
    );
    showToast('Projeto publicado no Feed Inova da fábrica!');
  };

  const handleUnpublishFromFeed = (projectId: string) => {
    setProjects(prev =>
      (Array.isArray(prev) ? prev : []).map(p => {
        if (p.id !== projectId) return p;
        if (!canEditKaizen(p, safePlantSectors, effectiveUser)) return p;
        return {
          ...p,
          isPublishedToFeed: false
        };
      })
    );
  };

  const handleToggleLike = (projectId: string) => {
    const userId = effectiveUser.id;
    setProjects(prev =>
      (Array.isArray(prev) ? prev : []).map(p => {
        if (p.id !== projectId || !p.isPublishedToFeed || !isKaizenCompleted(p)) return p;
        const currentLikes = Array.isArray(p.likes) ? p.likes : [];
        const hasLiked = currentLikes.includes(userId);
        return {
          ...p,
          likes: hasLiked ? currentLikes.filter(id => id !== userId) : [...currentLikes, userId]
        };
      })
    );
  };

  const handleAddComment = (projectId: string, comment: KaizenFeedComment) => {
    setProjects(prev =>
      (Array.isArray(prev) ? prev : []).map(p => {
        if (p.id !== projectId || !p.isPublishedToFeed || !isKaizenCompleted(p)) return p;
        const existing = Array.isArray(p.comments) ? p.comments : [];
        return {
          ...p,
          comments: [...existing, comment]
        };
      })
    );
  };

  const handleReplicateYokoten = (sourceProject: KaizenProject, targetSector: PlantSector) => {
    const today = getTodayIso();
    const clonedProject: KaizenProject = {
      id: createKaizenId('kz-yok'),
      tenantId: currentTenant.id,
      title: `[Yokoten] ${sourceProject.title}`,
      level: sourceProject.level,
      category: sourceProject.category,
      stage: 'ideation',
      workflowStatus: 'em_triagem',
      priority: 'alta',
      sectorId: targetSector.id,
      sector: targetSector.name,
      area: `Replicação em ${targetSector.code}`,
      authorId: effectiveUser.id,
      authorName: effectiveUser.name,
      leaderName: effectiveUser.name,
      leaderRole: effectiveUser.department || 'Gestor de Área',
      teamMembers: [effectiveUser.name],
      problem: sourceProject.problem || sourceProject.a3?.problemStatement,
      solution: sourceProject.solution || sourceProject.a3?.targetCondition,
      impactScore: sourceProject.impactScore || 4,
      effortScore: sourceProject.effortScore || 2,
      estimatedCost: sourceProject.estimatedCost || 0,
      estimatedSavingsAnnual: sourceProject.estimatedSavingsAnnual || 0,
      hoursSavedMonthly: sourceProject.hoursSavedMonthly || 0,
      progressPercent: 10,
      createdAt: today,
      updatedAt: today,
      isPublishedToFeed: false,
      likes: [],
      comments: [],
      replicationCount: 0,
      replicatedFromId: sourceProject.id,
      replicatedFromTitle: sourceProject.title,
      replicatedFromSector: sourceProject.sector,
      a3: {
        ...sourceProject.a3,
        background: `Replicação horizontal (Yokoten) baseada no Kaizen concluído em ${sourceProject.sector} por ${sourceProject.leaderName}.`,
        actionPlan: (sourceProject.a3?.actionPlan || []).map((a, idx) => ({
          ...a,
          id: `${createKaizenId('act')}-${idx}`,
          status: 'todo'
        })),
        verificationResults: 'Aguardando adaptação e implementação na área de destino.',
        isTargetAchieved: false,
        skillsMatrixUpdated: false
      }
    };

    setProjects(prev => {
      const list = Array.isArray(prev) ? prev : [];
      const updatedSourceList = list.map(p =>
        p.id === sourceProject.id
          ? { ...p, replicationCount: (p.replicationCount || 0) + 1 }
          : p
      );
      return [clonedProject, ...updatedSourceList];
    });
  };

  // Navegação contextual entre Painel, Desafios e Gestão da Área
  const handleOpenWorkspaceItem = (project: KaizenProject, subTab: KaizenAreaWorkspaceTab) => {
    setWorkspaceSelectedId(project.id);
    setWorkspaceSubTab(subTab);
    setActiveTab('workspace');
  };

  const handleSubmitIdeaForChallenge = (challenge: KaizenChallenge) => {
    setPreselectedChallenge(challenge);
    setWorkspaceSubTab('submeter');
    setActiveTab('workspace');
  };

  // Filtragem de projetos privados no Portfólio & Kanban
  const filteredPortfolioProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedProjects.filter(p => {
      if (!p) return false;
      const matchesSearch =
        !q ||
        (p.title || '').toLowerCase().includes(q) ||
        (p.leaderName || '').toLowerCase().includes(q) ||
        (p.sector || '').toLowerCase().includes(q) ||
        (Array.isArray(p.teamMembers) &&
          p.teamMembers.some(m => (m || '').toLowerCase().includes(q)));
      const matchesLevel = levelFilter === 'all' || p.level === levelFilter;
      return matchesSearch && matchesLevel;
    });
  }, [scopedProjects, search, levelFilter]);

  // Métricas do Cabeçalho Executivo (restritas ao recorte atual!)
  const headerStats = useMemo(() => {
    const baseList = canManageAnySector ? scopedProjects : publishedFeedProjects;
    const activeItems = baseList.filter(p => resolveWorkflowStatus(p) !== 'arquivada');
    const completedCount = activeItems.filter(p => isKaizenCompleted(p)).length;
    const pendingActionCount = scopedProjects.filter(p => {
      const wf = resolveWorkflowStatus(p);
      return wf === 'nova' || wf === 'em_triagem' || wf === 'aguardando_aprovacao';
    }).length;
    const projectedSavings = activeItems.reduce(
      (acc, p) => acc + (p.estimatedSavingsAnnual || 0),
      0
    );
    const realizedSavings = activeItems.reduce(
      (acc, p) => acc + getEffectiveRealizedSavings(p),
      0
    );
    const monthlyHours = activeItems.reduce((acc, p) => acc + (p.hoursSavedMonthly || 0), 0);

    return {
      total: activeItems.length,
      completedCount,
      pendingActionCount,
      projectedSavings,
      realizedSavings,
      monthlyHours
    };
  }, [canManageAnySector, scopedProjects, publishedFeedProjects]);

  const openChallengesCount = useMemo(
    () => safeChallenges.filter(c => c.status === 'aberto').length,
    [safeChallenges]
  );

  // Abas no padrão Meniscus Liquid Bead (arquitetura completa BMS + Aptis Kaizen)
  const kaizenTabs = useMemo(() => {
    const tabs: Array<{
      id: KaizenViewTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      glowColor: string;
      beadGradient: string;
      badgeCount?: number;
    }> = [];

    if (canManageAnySector) {
      tabs.push({
        id: 'dashboard',
        label: 'Painel Tempo Real',
        icon: Activity,
        glowColor: 'rgba(6, 182, 212, 0.58)',
        beadGradient: 'linear-gradient(135deg, #22d3ee 0%, #2563eb 100%)'
      });
    }

    tabs.push(
      {
        id: 'workspace',
        label: canManageAnySector ? 'Gestão da Área' : 'Submeter Ideia',
        icon: Lightbulb,
        glowColor: 'rgba(99, 102, 241, 0.58)',
        beadGradient: 'linear-gradient(135deg, #818cf8 0%, #4f46e5 100%)',
        badgeCount: canManageAnySector ? headerStats.pendingActionCount : undefined
      },
      {
        id: 'challenges',
        label: 'Desafios',
        icon: Flame,
        glowColor: 'rgba(245, 158, 11, 0.58)',
        beadGradient: 'linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)',
        badgeCount: openChallengesCount
      }
    );

    if (canManageAnySector) {
      tabs.push({
        id: 'portfolio',
        label: 'Portfólio & A3',
        icon: Kanban,
        glowColor: 'rgba(139, 92, 246, 0.58)',
        beadGradient: 'linear-gradient(135deg, #a78bfa 0%, #6d28d9 100%)'
      });
    }

    tabs.push(
      {
        id: 'feed',
        label: 'Feed Inova',
        icon: Globe,
        glowColor: 'rgba(16, 185, 129, 0.58)',
        beadGradient: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
        badgeCount: publishedFeedProjects.length
      },
      {
        id: 'ranking',
        label: 'Ranking',
        icon: Trophy,
        glowColor: 'rgba(234, 179, 8, 0.58)',
        beadGradient: 'linear-gradient(135deg, #facc15 0%, #d97706 100%)'
      }
    );

    return tabs;
  }, [canManageAnySector, headerStats.pendingActionCount, openChallengesCount, publishedFeedProjects.length]);

  const activeMeniscusTab = kaizenTabs.find(t => t.id === activeTab) || kaizenTabs[0];

  return (
    <div className="space-y-6 w-full pb-12">
      {/* AVISO DE MODO COLABORADOR / SIMULAÇÃO SEM SETOR GERENCIAL */}
      {!canManageAnySector && (
        <div
          className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
            tintedGlass
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-100'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Modo Colaborador Proponente:</strong> Você pode enviar ideias para qualquer área, acompanhar os feedbacks personalizados dos gestores, participar de Desafios e interagir no Feed Inova e Ranking.
            </span>
          </div>
          {isSimulatingManager && (
            <button
              type="button"
              onClick={() => simulateAreaManager(null)}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer"
            >
              Sair da Simulação
            </button>
          )}
        </div>
      )}

      {/* =====================================================================
          1. CABEÇALHO EXECUTIVO EM VIDRO ESPECULAR (MELHORIA FOCADA + INOVA)
         ===================================================================== */}
      <div
        className={`rounded-3xl p-6 relative overflow-hidden transition-all duration-500 ${
          tintedGlass ? 'aptis-glass-dark text-white' : 'aptis-glass-light text-slate-900'
        }`}
      >
        <div
          className="absolute -top-16 -right-12 w-72 h-72 rounded-full opacity-30 blur-3xl pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(59, 130, 246, 0.65) 0%, rgba(16, 185, 129, 0.25) 60%, transparent 75%)'
          }}
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                  tintedGlass
                    ? 'bg-blue-500/20 text-blue-200 border-blue-400/35'
                    : 'text-blue-700 bg-blue-50 border-blue-200'
                }`}
              >
                <Sparkles className="w-3 h-3" /> Melhoria Focada WCM • A3 PDCA • Mural Inova
              </span>
              <span className={`text-xs ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
                Unidade: {currentTenant.name} • Escopo: {activeSectorLabel}
              </span>
            </div>
            <h1
              className={`text-2xl sm:text-3xl font-black tracking-tight ${
                tintedGlass ? 'text-white' : 'text-slate-900'
              }`}
            >
              Aptis Kaizen • Gestão de Ideias, Aprovação &amp; Execução
            </h1>
            <p className={`text-xs sm:text-sm mt-1 max-w-3xl ${tintedGlass ? 'text-slate-300' : 'text-slate-600'}`}>
              Ciclo ponta a ponta de Melhoria Focada: captação no Gemba e Desafios, Triagem com Matriz Impacto×Esforço, Aprovação com Payback, Marcos de Execução com Relatório A3 (5 Porquês &amp; 5W2H) e vitrine Yokoten.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {accessibleProjects.length === 0 && isPlantAdmin ? (
              <button
                onClick={() => {
                  setProjects(INITIAL_KAIZEN_PROJECTS);
                  setChallenges(INITIAL_KAIZEN_CHALLENGES);
                }}
                title="Carregar exemplos de Kaizen e Desafios para teste"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                  tintedGlass
                    ? 'aptis-glass-subcard text-slate-200 hover:text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                Carregar Exemplos
              </button>
            ) : canManageAnySector && accessibleProjects.length > 0 ? (
              <button
                onClick={() => {
                  const confirmMsg = isPlantAdmin
                    ? 'Tem certeza que deseja zerar todos os projetos Kaizen da planta?'
                    : 'Tem certeza que deseja limpar os projetos Kaizen apenas das suas áreas autorizadas?';
                  if (window.confirm(confirmMsg)) {
                    if (isPlantAdmin) {
                      setProjects([]);
                    } else {
                      setProjects(prev =>
                        (Array.isArray(prev) ? prev : []).filter(
                          p => !accessibleSectors.some(sec => kaizenBelongsToSector(p, sec))
                        )
                      );
                    }
                  }
                }}
                title={
                  isPlantAdmin
                    ? 'Limpar todos os projetos Kaizen'
                    : 'Limpar apenas os Kaizens das suas áreas'
                }
                className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs transition-colors cursor-pointer rounded-xl ${
                  tintedGlass
                    ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/15'
                    : 'text-slate-400 hover:text-rose-600'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isPlantAdmin ? 'Limpar Kaizens' : 'Limpar Minha Área'}
              </button>
            ) : null}

            {canManageAnySector && (
              <button
                onClick={() => setIsExcelImporterOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                  tintedGlass
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                }`}
                title="Importar ideias Kaizen a partir do Excel"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                Importar Excel
              </button>
            )}

            <button
              onClick={() => {
                setWorkspaceSubTab('submeter');
                setActiveTab('workspace');
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, #2563eb 0%, #06b6d4 100%)',
                border: '1px solid rgba(165, 243, 252, 0.45)',
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.35), 0 8px 20px -4px rgba(37, 99, 235, 0.5)'
              }}
            >
              <Plus className="w-4 h-4" />
              Submeter Ideia
            </button>
          </div>
        </div>

        {/* KPI Cards Rápidos do Escopo */}
        <div
          className={`relative z-10 grid grid-cols-2 md:grid-cols-4 gap-3.5 mt-6 pt-5 border-t ${
            tintedGlass ? 'border-white/[0.08]' : 'border-slate-200/80'
          }`}
        >
          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200 shadow-2xs'
            }`}
          >
            <div
              className={`flex items-center justify-between text-xs font-semibold ${
                tintedGlass ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              <span>{canManageAnySector ? 'Iniciativas no Escopo' : 'Kaizens no Mural'}</span>
              <Sparkles className="w-4 h-4 text-slate-400" />
            </div>
            <p className={`text-2xl font-black font-mono mt-1.5 ${tintedGlass ? 'text-white' : 'text-slate-900'}`}>
              {headerStats.total}
            </p>
            {canManageAnySector && (
              <span className="text-[10px] text-cyan-400 font-semibold">
                {headerStats.pendingActionCount} aguardando decisão
              </span>
            )}
          </div>

          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200 shadow-2xs'
            }`}
          >
            <div
              className={`flex items-center justify-between text-xs font-semibold ${
                tintedGlass ? 'text-emerald-300' : 'text-emerald-600'
              }`}
            >
              <span>Concluídos &amp; Padronizados</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <p className={`text-2xl font-black font-mono mt-1.5 ${tintedGlass ? 'text-emerald-400' : 'text-emerald-600'}`}>
              {headerStats.completedCount}
            </p>
            <span className="text-[10px] text-slate-400">
              {publishedFeedProjects.length} publicados no Feed Inova
            </span>
          </div>

          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200 shadow-2xs'
            }`}
          >
            <div
              className={`flex items-center justify-between text-xs font-semibold ${
                tintedGlass ? 'text-cyan-300' : 'text-cyan-700'
              }`}
            >
              <span>Economia Realizada</span>
              <DollarSign className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className={`text-2xl font-black font-mono ${tintedGlass ? 'text-cyan-300' : 'text-slate-900'}`}>
                {formatCurrencyBRL(headerStats.realizedSavings, true)}
              </span>
              <span className="text-[11px] text-slate-400 font-mono">/ano</span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              Proj.: {formatCurrencyBRL(headerStats.projectedSavings, true)}
            </span>
          </div>

          <div
            className={`p-4 rounded-2xl ${
              tintedGlass ? 'aptis-glass-subcard' : 'bg-white/90 border border-slate-200 shadow-2xs'
            }`}
          >
            <div
              className={`flex items-center justify-between text-xs font-semibold ${
                tintedGlass ? 'text-blue-300' : 'text-blue-600'
              }`}
            >
              <span>Horas Liberadas</span>
              <Clock className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className={`text-2xl font-black font-mono ${tintedGlass ? 'text-blue-400' : 'text-blue-600'}`}>
                {headerStats.monthlyHours}h
              </span>
              <span className="text-[11px] text-slate-400 font-mono">/mês</span>
            </div>
            <span className="text-[10px] text-slate-400">
              {openChallengesCount} desafio(s) aberto(s)
            </span>
          </div>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 animate-in fade-in ${
            tintedGlass
              ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedbackBanner}</span>
        </div>
      )}

      {/* =====================================================================
          2. TRILHO MENISCUS LIQUID BEAD & CÁPSULA SETORIAL COM ISOLAMENTO
         ===================================================================== */}
      <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3">
        <div className="relative inline-flex self-start max-w-full overflow-x-auto pb-1 2xl:pb-0">
          <div
            className="absolute -inset-2 rounded-full blur-2xl opacity-45 pointer-events-none transition-all duration-500"
            style={{
              background: `radial-gradient(circle, ${activeMeniscusTab.glowColor} 0%, transparent 70%)`
            }}
          />

          <div className="aptis-meniscus-track rounded-full p-1.5 inline-flex items-center gap-1 relative z-10">
            {kaizenTabs.map(tab => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all duration-500 whitespace-nowrap cursor-pointer ${
                    isSelected ? 'text-white scale-[1.02]' : 'text-slate-400 hover:text-slate-200'
                  }`}
                  style={
                    isSelected
                      ? {
                          background: tab.beadGradient,
                          boxShadow: `0 0 22px ${tab.glowColor}, inset 0 1.5px 1px rgba(255,255,255,0.65)`
                        }
                      : undefined
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                        isSelected ? 'bg-white/25 text-white' : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {tab.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cápsula Setorial à Direita (visível para Gestores e Admins) */}
        {canManageAnySector && (
          <div
            className={`flex items-center gap-2.5 px-3.5 py-2 rounded-2xl shrink-0 self-start 2xl:self-auto ${
              tintedGlass
                ? 'aptis-glass-subcard text-white'
                : 'bg-white border border-slate-200 shadow-2xs text-slate-800'
            }`}
          >
            <label
              htmlFor="kaizen-sector-select"
              className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 ${
                tintedGlass ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Área / Setor:</span>
            </label>
            <select
              id="kaizen-sector-select"
              value={effectiveSectorFilter}
              onChange={e => setSectorFilter(e.target.value)}
              className={`text-xs font-bold bg-transparent outline-none cursor-pointer min-w-[170px] ${
                tintedGlass
                  ? 'text-cyan-300 [&>option]:bg-slate-900 [&>option]:text-white'
                  : 'text-slate-900 [&>option]:bg-white [&>option]:text-slate-900'
              }`}
            >
              {isPlantAdmin && (
                <option value="all" className="py-1">
                  🏭 Fábrica Inteira (Todos)
                </option>
              )}
              {!isPlantAdmin && accessibleSectors.length > 1 && (
                <option value="all" className="py-1">
                  Minhas Áreas ({accessibleSectors.length})
                </option>
              )}
              {accessibleSectors.map(sec => (
                <option key={sec.id} value={sec.id} className="py-1">
                  {sec.name} ({sec.code})
                </option>
              ))}
            </select>

            {isPlantAdmin ? (
              <button
                type="button"
                onClick={() => setIsSectorModalOpen(true)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  tintedGlass ? 'hover:bg-white/10 text-cyan-400' : 'hover:bg-slate-100 text-blue-600'
                }`}
                title="Gerenciar Setores & Gestores da Planta"
              >
                <PlusCircle className="w-4 h-4" />
              </button>
            ) : (
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  tintedGlass
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
                title="Gestão do funil restrita às áreas vinculadas ao seu perfil"
              >
                <Lock className="w-3 h-3" />
                Área Restrita
              </span>
            )}
          </div>
        )}
      </div>

      {/* =====================================================================
          3. CONTEÚDO DINÂMICO DAS 6 ABAS
         ===================================================================== */}

      {/* ABA 1: PAINEL EXECUTIVO EM TEMPO REAL */}
      {activeTab === 'dashboard' && canManageAnySector && (
        <KaizenRealtimeDashboard
          projects={scopedProjects}
          challenges={scopedChallenges}
          scopeLabel={activeSectorLabel}
          onOpenWorkspaceItem={handleOpenWorkspaceItem}
          onNavigateTab={setActiveTab}
          onOpenA3={(project, readOnly) => setSelectedA3State({ project, readOnly })}
          tintedGlass={tintedGlass}
        />
      )}

      {/* ABA 2: GESTÃO INDIVIDUAL DE IDEIAS POR ÁREA (SUBMETER • TRIAGEM • APROVAÇÃO • EXECUÇÃO) */}
      {activeTab === 'workspace' && (
        <KaizenAreaWorkspace
          allProjects={safeProjects}
          scopedProjects={scopedProjects}
          plantSectors={safePlantSectors}
          allowedSectors={accessibleSectors}
          challenges={safeChallenges}
          effectiveUser={effectiveUser}
          tenantId={currentTenant.id}
          canManageScope={canManageAnySector}
          activeSubTab={workspaceSubTab}
          onChangeSubTab={setWorkspaceSubTab}
          selectedProjectId={workspaceSelectedId}
          onSelectProjectId={setWorkspaceSelectedId}
          preselectedChallenge={preselectedChallenge}
          onClearPreselectedChallenge={() => setPreselectedChallenge(null)}
          onAddProject={handleAddProject}
          onUpdateProject={handleUpdateProject}
          onPublishToFeed={id => handlePublishToFeed(id)}
          onOpenA3={(project, readOnly) => setSelectedA3State({ project, readOnly })}
          onNotify={showToast}
          tintedGlass={tintedGlass}
        />
      )}

      {/* ABA 3: DESAFIOS & CAMPANHAS DE MELHORIA FOCADA */}
      {activeTab === 'challenges' && (
        <KaizenChallengesPanel
          challenges={safeChallenges}
          allProjects={safeProjects}
          plantSectors={safePlantSectors}
          allowedSectors={accessibleSectors}
          effectiveUser={effectiveUser}
          tenantId={currentTenant.id}
          onAddChallenge={handleAddChallenge}
          onUpdateChallengeStatus={handleUpdateChallengeStatus}
          onSubmitIdeaForChallenge={handleSubmitIdeaForChallenge}
          tintedGlass={tintedGlass}
        />
      )}

      {/* ABA 4: PORTFÓLIO, KANBAN, ROI & CENTRAL A3 */}
      {activeTab === 'portfolio' && canManageAnySector && (
        <KaizenPortfolioPanel
          filteredProjects={filteredPortfolioProjects}
          scopedProjects={scopedProjects}
          allowedSectors={accessibleSectors}
          isPlantAdmin={isPlantAdmin}
          search={search}
          onSearchChange={setSearch}
          levelFilter={levelFilter}
          onLevelFilterChange={setLevelFilter}
          onAdvanceStage={handleAdvanceStage}
          onPublishToFeed={id => handlePublishToFeed(id)}
          onGoToFeed={() => setActiveTab('feed')}
          onOpenA3={(project, readOnly) => setSelectedA3State({ project, readOnly })}
          onOpenNewModal={() => setIsNewModalOpen(true)}
          onOpenWorkspaceItem={handleOpenWorkspaceItem}
          tintedGlass={tintedGlass}
        />
      )}

      {/* ABA 5: FEED INOVA DA PLANTA (PÚBLICO - SOMENTE PROJETOS CONCLUÍDOS) */}
      {activeTab === 'feed' && (
        <KaizenInovaFeedPanel
          allProjects={safeProjects}
          accessibleProjects={accessibleProjects}
          plantSectors={safePlantSectors}
          allowedSectors={accessibleSectors}
          effectiveUser={effectiveUser}
          tenantId={currentTenant.id}
          onToggleLike={handleToggleLike}
          onAddComment={handleAddComment}
          onPublishProject={handlePublishToFeed}
          onUnpublishProject={handleUnpublishFromFeed}
          onQuickPublishNew={handleAddProject}
          onReplicateYokoten={handleReplicateYokoten}
          onOpenA3={(project, readOnly) => setSelectedA3State({ project, readOnly })}
          tintedGlass={tintedGlass}
        />
      )}

      {/* ABA 6: RANKING INOVA & HALL DA FAMA (PÚBLICO) */}
      {activeTab === 'ranking' && (
        <KaizenInovaRankingPanel
          allProjects={safeProjects}
          plantSectors={safePlantSectors}
          effectiveUser={effectiveUser}
          onOpenA3={(project, readOnly) => setSelectedA3State({ project, readOnly })}
          tintedGlass={tintedGlass}
        />
      )}

      {/* MODAIS DO MÓDULO */}
      <PlantSectorsManagerModal
        isOpen={isSectorModalOpen}
        onClose={() => setIsSectorModalOpen(false)}
        tenantName={currentTenant?.name}
        tintedGlass={tintedGlass}
      />

      <NewKaizenModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onSave={handleAddProject}
        tenantId={currentTenant.id}
        allowedSectors={accessibleSectors}
        tintedGlass={tintedGlass}
      />

      {selectedA3State && (
        <KaizenA3Modal
          key={`${selectedA3State.project.id}-${selectedA3State.readOnly ? 'ro' : 'rw'}`}
          project={selectedA3State.project}
          isOpen={true}
          readOnly={selectedA3State.readOnly}
          onClose={() => setSelectedA3State(null)}
          onSave={handleUpdateProject}
          onTogglePublishFeed={(proj, publish) => {
            if (publish) {
              handlePublishToFeed(proj.id);
            } else {
              handleUnpublishFromFeed(proj.id);
            }
            setSelectedA3State(null);
          }}
          tintedGlass={tintedGlass}
        />
      )}

      <SmartExcelImporterModal
        isOpen={isExcelImporterOpen}
        onClose={() => setIsExcelImporterOpen(false)}
        {...EXCEL_IMPORT_CONFIGS['kaizen-manager']}
        onImport={handleImportKaizenExcel}
      />
    </div>
  );
}
