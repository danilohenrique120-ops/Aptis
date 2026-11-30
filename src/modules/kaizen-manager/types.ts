export type KaizenLevel = 'quick' | 'standard' | 'major' | 'advanced';

export type KaizenCategory =
  | 'segurança'
  | 'qualidade'
  | 'custo'
  | 'produtividade'
  | 'ergonomia'
  | 'automação';

export type KaizenStage = 'ideation' | 'analysis' | 'implementation' | 'standardized';

export type KaizenWorkflowStatus =
  | 'nova'
  | 'em_triagem'
  | 'revisao_solicitada'
  | 'aguardando_aprovacao'
  | 'aprovada_execucao'
  | 'em_execucao'
  | 'concluida'
  | 'arquivada';

export type KaizenPriority = 'baixa' | 'media' | 'alta' | 'critica';

export type KaizenUpdateType = 'submissao' | 'triagem' | 'feedback' | 'aprovacao' | 'marco' | 'execucao';

export type KaizenAreaWorkspaceTab = 'submeter' | 'triagem' | 'aprovacao' | 'execucao';

export type KaizenViewTab =
  | 'dashboard'
  | 'workspace'
  | 'challenges'
  | 'portfolio'
  | 'feed'
  | 'ranking';

export type ChallengeStatus = 'aberto' | 'em_avaliacao' | 'encerrado';

export interface FiveWhys {
  why1: string;
  why2: string;
  why3: string;
  why4: string;
  why5: string;
  rootCause: string;
}

export interface A3ActionItem {
  id: string;
  what: string; // O que fazer
  who: string; // Quem é o responsável
  when: string; // Prazo YYYY-MM-DD
  status: 'todo' | 'doing' | 'done';
}

export interface KaizenA3Data {
  // P - PLAN (Planejar)
  background: string; // 1. Contexto & Justificativa
  problemStatement: string; // 2. Declaração do Problema (com dados baseline)
  currentCondition: string; // 3. Condição Atual detalhada
  fiveWhys: FiveWhys; // 4. Análise de Causa Raiz (5 Porquês)
  targetCondition: string; // 5. Condição Almejada
  targetKpiGoal: string; // Meta mensurável (Ex: Reduzir tempo de setup em 40%)

  // D - DO (Executar)
  actionPlan: A3ActionItem[]; // 6. Plano de Ação 5W2H

  // C - CHECK (Verificar)
  verificationResults: string; // 7. Verificação de Resultados (Antes vs. Depois)
  savingsAnnual: number; // R$ economizados por ano
  hoursSavedMonthly: number; // Horas liberadas por mês
  isTargetAchieved: boolean; // Meta batida?

  // A - ACT (Padronizar & Agir)
  standardizationSummary: string; // 8. Padrões criados/revisados (POP, LPO, Treinamento)
  skillsMatrixUpdated: boolean; // Matriz de Habilidades foi atualizada?
  lessonsLearned: string; // 9. Lições aprendidas e próximos passos
}

export interface KaizenFeedComment {
  id: string;
  authorId: string;
  authorName: string;
  authorDepartment?: string;
  text: string;
  createdAt: string; // ISO string ou YYYY-MM-DD
}

export interface KaizenTimelineUpdate {
  id: string;
  actorId: string;
  actorName: string;
  type: KaizenUpdateType;
  title: string;
  message: string;
  milestoneDone?: boolean;
  progressAfter?: number;
  createdAt: string; // DD/MM/YYYY HH:mm ou YYYY-MM-DD
}

export interface KaizenChallenge {
  id: string;
  tenantId: string;
  title: string;
  description: string;
  sectorId: string;
  sectorName: string;
  managerName: string;
  targetSavingAnnual: number;
  deadline: string; // YYYY-MM-DD
  status: ChallengeStatus;
  createdAt: string; // YYYY-MM-DD
}

export interface KaizenProject {
  id: string;
  tenantId: string;
  title: string;
  level: KaizenLevel; // Quick, Standard, Major, Advanced
  category: KaizenCategory;
  stage: KaizenStage;
  workflowStatus?: KaizenWorkflowStatus; // Fluxo completo BMS (Triagem -> Aprovação -> Execução -> Concluída/Arquivada)
  priority?: KaizenPriority;
  sectorId?: string; // Vínculo estrutural ao PlantSector.id para isolamento estrito
  sector: string; // Nome exibido do setor
  area: string; // Ex: 'Célula 01', 'Linha de Prensas', 'Almoxarifado'

  // Autoria & Liderança
  authorId?: string;
  authorName?: string;
  leaderName: string; // Líder / Responsável da execução do Kaizen
  leaderRole: string;
  teamMembers: string[]; // Participantes ativos

  // Escopo estruturado de Ideia & Priorização (BMS Melhoria Focada)
  problem?: string;
  solution?: string;
  expectedBenefit?: string;
  impactScore?: number; // 1 a 5
  effortScore?: number; // 1 a 5
  estimatedCost?: number; // Orçamento / Custo estimado de implantação (R$)
  budgetSpent?: number; // Custo efetivamente executado (R$)
  estimatedSavingsAnnual: number; // Economia projetada anual (R$)
  realizedSavingsAnnual?: number; // Economia validada / realizada anual (R$)
  hoursSavedMonthly: number;
  progressPercent?: number; // 0 a 100
  targetDate?: string; // Prazo alvo YYYY-MM-DD

  // Vínculo com Desafio de Melhoria Focada
  challengeId?: string;
  challengeTitle?: string;

  // Triagem, Feedback Personalizado ao Colaborador & Marcos
  triageNotes?: string;
  customFeedback?: string;
  feedbackAuthorName?: string;
  feedbackUpdatedAt?: string;
  updates?: KaizenTimelineUpdate[];

  a3: KaizenA3Data;
  createdAt: string; // YYYY-MM-DD
  updatedAt?: string; // YYYY-MM-DD
  completedAt?: string;

  // Camada Social & Plataforma Inova (exclusivo para projetos concluídos/padronizados)
  isPublishedToFeed?: boolean;
  publishedAt?: string;
  publishedBy?: string;
  feedSummary?: string;
  impactHighlight?: string;
  likes?: string[]; // IDs dos usuários que curtiram no Feed
  comments?: KaizenFeedComment[];
  replicationCount?: number; // Quantidade de replicações Yokoten em outras áreas
  replicatedFromId?: string;
  replicatedFromTitle?: string;
  replicatedFromSector?: string;
}

export type KaizenBadgeId =
  | 'first_delivery'
  | 'kaizen_master'
  | 'plant_favorite'
  | 'yokoten_multiplier'
  | 'waste_hunter';

export interface KaizenBadge {
  id: KaizenBadgeId;
  label: string;
  icon: string;
  description: string;
  darkClass: string;
  lightClass: string;
}

export interface ContributorRanking {
  name: string;
  role: string;
  department: string;
  submittedCount: number; // Total de ideias/kaizens submetidos
  ledCount: number; // Quantos projetos concluídos liderou
  participatedCount: number; // Quantos projetos concluídos participou como membro
  totalKaizens: number; // Total de projetos concluídos (liderados + participados)
  publishedCount: number;
  likesReceived: number;
  replicationsReceived: number;
  totalPoints: number; // XP Inova (Entregas + Curtidas + Yokoten)
  totalSavingsGenerated: number;
  totalHoursSaved: number;
  badges: KaizenBadge[];
  completedProjects: KaizenProject[];
}

export interface SectorCompletedRanking {
  sector: string;
  completedCount: number;
  publishedCount: number;
  totalLikes: number;
  totalReplications: number;
  totalSavings: number;
  totalHoursSaved: number;
}
