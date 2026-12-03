import { ToolDefinition, ToolCategory } from '@/types';

export const TOOLS_REGISTRY: ToolDefinition[] = [
  {
    id: 'skills-matrix',
    name: 'Aptis Skills',
    shortDescription: 'Matriz de Polivalência ILUO, identificação de gaps críticos e plano de treinamento de tutores.',
    fullDescription: 'Tenha visibilidade imediata da flexibilidade do seu quadro técnico. Mapeie operadores versus postos de trabalho através do método ILUO, identifique postos críticos sem substitutos e planeje transferências de conhecimento com precisão.',
    category: 'Gestão de Pessoas',
    route: '/dashboard/tools/skills-matrix',
    iconName: 'Grid',
    status: 'active',
    badge: 'Aptidão Técnica',
    recommendedPlan: 'starter',
    keyFeatures: [
      'Matriz Operador x Posto com níveis ILUO (1 a 4)',
      'Identificação automática de gaps de polivalência',
      'Plano de ação com tutores e prazos configuráveis',
      'Isolamento multisetorial com bloqueio entre áreas'
    ],
    colorTheme: {
      bg: 'bg-emerald-600',
      text: 'text-emerald-600',
      border: 'border-emerald-200',
      hover: 'hover:border-emerald-500',
      lightBg: 'bg-emerald-50'
    }
  },
  {
    id: 'manager-tasks',
    name: 'Aptis Routine',
    shortDescription: 'Rotina diária do gestor, rituais Kamishibai, priorização Eisenhower e Passagem de Turno com exportação para WhatsApp em 1 clique.',
    fullDescription: 'Governança e padronização da liderança de chão de fábrica. Rituais de turno (Leader Standard Work / Kamishibai), priorização estratégica por Matriz de Eisenhower, fluxo Kanban com drag-and-drop e emissão instantânea de relatório de Passagem de Turno.',
    category: 'Rotina & Tarefas',
    route: '/dashboard/tools/manager-tasks',
    iconName: 'CheckSquare',
    status: 'active',
    badge: 'Aptidão de Rotina',
    recommendedPlan: 'starter',
    keyFeatures: [
      'Rituais Kamishibai com Score de Aderência em tempo real',
      'Matriz de Eisenhower com 4 quadrantes operacionais',
      'Quadro Kanban com Drag and Drop nativo e controle de SLA',
      'Passagem de Turno automatizada para WhatsApp e Teams'
    ],
    colorTheme: {
      bg: 'bg-blue-600',
      text: 'text-blue-600',
      border: 'border-blue-200',
      hover: 'hover:border-blue-500',
      lightBg: 'bg-blue-50'
    }
  },
  {
    id: 'training-matrix',
    name: 'Aptis Compliance',
    shortDescription: 'Normas Regulamentadoras (NRs), Biblioteca de POPs em PDF/Word com indexação automática por página e tópico (Deep Search) e bloqueio preventivo.',
    fullDescription: 'Elimine riscos de interdição pelo Ministério do Trabalho (MTE) e garanta conformidade ISO 9001/45001. Suba todos os POPs da área em PDF, Word (.docx) ou TXT com extração automática de páginas e tópicos para busca profunda instantânea, matriz 2D de aptidão legal e convocador de turmas de reciclagem.',
    category: 'Capacitação & Compliance',
    route: '/dashboard/tools/training-matrix',
    iconName: 'GraduationCap',
    status: 'active',
    badge: 'Aptidão Legal & POPs',
    recommendedPlan: 'pro',
    keyFeatures: [
      'Deep Search real em PDF e Word: localiza POP, página, tópico exato e trecho destacado',
      'Upload individual ou em lote de todos os POPs, certificados e listas da área',
      'Matriz 2D de NRs e POPs com Bloqueio Operacional Preventivo',
      'Convocador de turmas de reciclagem e dossiê oficial MTE/ISO'
    ],
    colorTheme: {
      bg: 'bg-amber-600',
      text: 'text-amber-600',
      border: 'border-amber-200',
      hover: 'hover:border-amber-500',
      lightBg: 'bg-amber-50'
    }
  },
  {
    id: 'aptis-assist',
    name: 'Aptis Assist',
    shortDescription: 'Assistente técnico de chão de fábrica: diagnóstico rápido por voz/foto/texto, checklist sem alucinação, escalonamento no WhatsApp e aprendizado contínuo.',
    fullDescription: 'Reduza paradas de linha no 2º e 3º turnos e proteja seus lotes. Os operadores consultam anomalias na beira da máquina via celular/QR Code usando texto, áudio ou foto, recebem imediatamente o passo a passo homologado com alerta de segurança, escalonam falhas inéditas no WhatsApp do gestor em 1 toque e cada problema resolvido ensina o sistema permanentemente.',
    category: 'Qualidade & WCM',
    route: '/dashboard/tools/aptis-assist',
    iconName: 'Bot',
    status: 'active',
    badge: 'Assistente de Turno',
    recommendedPlan: 'pro',
    keyFeatures: [
      'Chat técnico multimodal (voz com transcrição, foto e texto) 100% determinístico e offline',
      'Escalonamento imediato em 1 toque para WhatsApp e E-mail do gestor do setor',
      'Ciclo de Aprendizado Contínuo: falhas resolvidas viram novos guias na Base Técnica',
      'Conversor de POPs (PDF/Word ou Aptis Compliance) em checklists + Terminal Mobile com PIN'
    ],
    colorTheme: {
      bg: 'bg-cyan-600',
      text: 'text-cyan-600',
      border: 'border-cyan-200',
      hover: 'hover:border-cyan-500',
      lightBg: 'bg-cyan-50'
    }
  },
  {
    id: 'kaizen-manager',
    name: 'Aptis Kaizen',
    shortDescription: 'Plataforma de Melhoria Focada WCM: submissão de ideias, triagem Impacto×Esforço, aprovação, A3 PDCA e Mural Inova.',
    fullDescription: 'Conduza o ciclo completo de Melhoria Focada no chão de fábrica. Capte ideias dos operadores ou lance Desafios por setor, realize triagem técnica com Matriz Impacto×Esforço e feedback personalizado ao autor, delibere orçamento/payback na Área de Aprovação, acompanhe marcos de execução integrados ao Relatório A3 (5 Porquês + 5W2H) e dissemine boas práticas via Yokoten no Feed Inova.',
    category: 'Melhoria Contínua',
    route: '/dashboard/tools/kaizen-manager',
    iconName: 'TrendingUp',
    status: 'active',
    badge: 'Melhoria Focada & A3',
    recommendedPlan: 'pro',
    keyFeatures: [
      'Fluxo completo por área: Submissão → Triagem c/ Feedback → Aprovação (CAPEX/Payback) → Execução',
      'Painel em Tempo Real com Funil de Conversão e Matriz Interativa Impacto × Esforço',
      'Desafios & Campanhas Temáticas de Melhoria Focada vinculados aos setores da planta',
      'Relatório A3 PDCA (5 Porquês + 5W2H), Mural Social Inova, Replicação Yokoten e Ranking'
    ],
    colorTheme: {
      bg: 'bg-indigo-600',
      text: 'text-indigo-600',
      border: 'border-indigo-200',
      hover: 'hover:border-indigo-500',
      lightBg: 'bg-indigo-50'
    }
  },
  {
    id: 'pdi-manager',
    name: 'Aptis PDI',
    shortDescription: 'Plano de Desenvolvimento Individual para cada colaborador, metodologia 70-20-10 e acompanhamento da evolução.',
    fullDescription: 'Estruture planos de desenvolvimento individual (PDI) de alta performance para cada operador e líder da fábrica. Mapeamento de forças e gaps de competência, metas estruturadas no modelo 70-20-10 (On-the-job, Mentoria e Cursos), histórico de check-ins periódicos e curva de evolução contínua.',
    category: 'Gestão de Pessoas',
    route: '/dashboard/tools/pdi-manager',
    iconName: 'Compass',
    status: 'active',
    badge: 'Pessoas & Carreira',
    recommendedPlan: 'pro',
    keyFeatures: [
      'Metodologia 70-20-10 (70% Prática na Fábrica, 20% Mentoria/Troca, 10% Cursos/Normas)',
      'Diagnóstico de competências: Forças atuais vs. Gaps para o próximo nível',
      'Check-ins periódicos com parecer do gestor e cálculo contínuo de evolução (%)',
      'Modelos prontos de PDI fabril (Operador Líder, Preparador SMED, Manutenção Autônoma)'
    ],
    colorTheme: {
      bg: 'bg-purple-600',
      text: 'text-purple-600',
      border: 'border-purple-200',
      hover: 'hover:border-purple-500',
      lightBg: 'bg-purple-50'
    }
  },
  {
    id: 'one-on-one',
    name: 'Aptis 1:1',
    shortDescription: 'Reuniões 1:1 estratégicas com o time, pautas colaborativas, transcrição ao vivo com IA e planos de ação.',
    fullDescription: 'Conduza conversas 1:1 de alto impacto com seus liderados seguindo as melhores práticas mundiais de gestão. Pautas colaborativas, termômetro de clima, banco de perguntas poderosas, gravação de áudio com transcrição em tempo real diferenciando oradores e rastreamento de compromissos mútuos.',
    category: 'Gestão de Pessoas',
    route: '/dashboard/tools/one-on-one',
    iconName: 'MessageSquareText',
    status: 'active',
    badge: 'Liderança & Pessoas',
    recommendedPlan: 'pro',
    keyFeatures: [
      'Gravação e transcrição em tempo real com separação de oradores (Gestor x Liderado)',
      'Banco de perguntas poderosas (Metodologias Andy Grove e Radical Candor)',
      'Termômetro de motivação, bem-estar e energia da equipe',
      'Plano de ação com prazos e acompanhamento contínuo de compromissos'
    ],
    colorTheme: {
      bg: 'bg-rose-600',
      text: 'text-rose-600',
      border: 'border-rose-200',
      hover: 'hover:border-rose-500',
      lightBg: 'bg-rose-50'
    }
  },
  {
    id: 'bacterial-gantt',
    name: 'Aptis Sequenciador',
    shortDescription: 'Sequenciador Gantt de Multiplicação Bacteriana, alocação finita de reatores, setup CIP e gestão de turnos.',
    fullDescription: 'Planejamento e Controle de Produção (PCP) biológico avançado. Linha do tempo visual tipo Gantt com alocação inteligente de vasos (Erlenmeyers, Balões, Tanques 100L a 5000L e Envase), detecção e bloqueio de colisões físicas, parametrização de turnos operacionais, horas extras, setup/CIP e tratativa de desvios (contaminações e trocas de rota) em tempo real.',
    category: 'Planejamento & PCP',
    route: '/dashboard/tools/bacterial-gantt',
    iconName: 'CalendarDays',
    status: 'active',
    badge: 'PCP Biológico',
    recommendedPlan: 'enterprise',
    keyFeatures: [
      'Gantt interativo com zoom ajustável e alocação dinâmica de reatores',
      'Detecção de colisão física e tempos de setup/higienização CIP pós-lote',
      'Gestão de turnos operacionais, validação de horários e horas extras',
      'Intervenções ao vivo: bloqueio por contaminação, recálculo de atrasos e troca de rota',
      'Motor de planejamento automático por meta mensal de volume (Litros)'
    ],
    colorTheme: {
      bg: 'bg-amber-600',
      text: 'text-amber-600',
      border: 'border-amber-200',
      hover: 'hover:border-amber-500',
      lightBg: 'bg-amber-50'
    }
  },
  {
    id: 'twttp-herca',
    name: 'Aptis TWTTP & HERCA',
    shortDescription: 'Investigação de causa raiz para erros humanos (TWTTP & HERCA), 4 passos Gemba, 5 Porquês, Poka-Yoke e Lição de Ponto Único (OPL).',
    fullDescription: 'Metodologia World Class Manufacturing (WCM) para eliminação de falhas humanas na indústria. Diagnóstico do método de ensino do líder (TWTTP), classificação científica do mecanismo de falha humana (HERCA), 5 Porquês com Ishikawa, matriz 5W2H com foco em barreiras físicas (Poka-Yoke) e gerador de Lições de Ponto Único (OPL) com visão executiva para gerentes de planta.',
    category: 'Qualidade & WCM',
    route: '/dashboard/tools/twttp-herca',
    iconName: 'BrainCircuit',
    status: 'active',
    badge: 'WCM Causa Raiz',
    recommendedPlan: 'pro',
    keyFeatures: [
      'TWTTP: 4 perguntas no Gemba e diagnóstico da eficácia do líder',
      'HERCA: Taxonomia científica de erro humano e 5 Porquês',
      'Hierarquia WCM: Priorização de Poka-Yoke contra falácia do re-treinamento',
      'Gerador automático de Lição de Ponto Único (OPL) pronta para impressão',
      'Dashboard executivo com Pareto de causas e reincidência por setor'
    ],
    colorTheme: {
      bg: 'bg-purple-600',
      text: 'text-purple-600',
      border: 'border-purple-200',
      hover: 'hover:border-purple-500',
      lightBg: 'bg-purple-50'
    }
  },
  {
    id: 'service-pro',
    name: 'Aptis Service Pro',
    shortDescription: 'Gestão para empresas de manutenção industrial e contratos B2B: multi-clientes, catálogo mestre, controle automático de vencimentos preventivos e laudos de OS.',
    fullDescription: 'O sistema operacional definitivo para o gestor e prestador de serviços de manutenção industrial e predial. Controle múltiplos clientes B2B, inventário de máquinas com planos por subconjunto, cálculo automático de vencimentos preventivos, inteligência cruzada de diagnósticos de falhas (Waze da Manutenção) e baixa de OS com laudo assinado.',
    category: 'Manutenção & Serviços',
    route: '/dashboard/tools/service-pro',
    iconName: 'Wrench',
    status: 'active',
    badge: 'Gestão de Terceiros',
    recommendedPlan: 'pro',
    keyFeatures: [
      'Gestão Multi-Cliente B2B com filiais, contratos e SLA',
      'Leitor Inteligente IA/OCR de fotos de plaquetas e manuais PDF',
      'Catálogo Mestre Unificado com herança automática de fichas técnicas',
      'Inteligência Cruzada de Diagnóstico entre clientes (Waze da Manutenção)',
      'Radar Preventivo com recálculo automático da próxima manutenção e alertas via WhatsApp',
      'Ficha de Execução & Baixa de OS com fotos Antes & Depois e Assinatura de Conformidade',
      'Controle de revisões por peça e subconjunto com status interativo por equipamento'
    ],
    colorTheme: {
      bg: 'bg-teal-600',
      text: 'text-teal-600',
      border: 'border-teal-200',
      hover: 'hover:border-teal-500',
      lightBg: 'bg-teal-50'
    }
  },
  {
    id: 'advisory',
    name: 'Aptis Advisory',
    shortDescription: 'Gestão executiva e governança para consultorias e assessorias B2B: radar de maturidade, roadmap com semáforo de bloqueios e ROI em tempo real.',
    fullDescription: 'A cabine de comando definitiva para consultores autônomos, boutiques de consultoria e PMOs. Acompanhe contratos B2B, aplique assessments de maturidade (Antes vs Depois), gerencie roadmaps com identificador de gargalos no cliente, rastreie o ROI financeiro gerado pelo projeto e exporte apresentações executivas para o conselho em 1 clique.',
    category: 'Consultoria & Estratégia',
    route: '/dashboard/tools/advisory',
    iconName: 'Briefcase',
    status: 'active',
    badge: 'Governança & Consultoria',
    recommendedPlan: 'enterprise',
    keyFeatures: [
      'Radar de Diagnóstico & Maturidade Inicial vs Atual',
      'Roadmap de Entregas com semáforo "Aguardando Cliente"',
      'Calculadora Automática de ROI e Impacto Financeiro da Consultoria',
      'One-Page Executive Summary gerado em 1 clique para reuniões de Board',
      'Portal VIP do Patrocinador / CEO para aprovações instantâneas',
      'Gestão de Honorários Mensais (MRR) e Limites de Escopo Declarado'
    ],
    colorTheme: {
      bg: 'bg-indigo-600',
      text: 'text-indigo-600',
      border: 'border-indigo-200',
      hover: 'hover:border-indigo-500',
      lightBg: 'bg-indigo-50'
    }
  },
  {
    id: 'performance-pro',
    name: 'Aptis Performance Pro',
    shortDescription: 'Sistema operacional de vendas, diagnóstico de Score, check-in 1:1 anti-cancelamento e gamificação de alunos para Treinadores e Consultorias Online.',
    fullDescription: 'A cabine de comando definitiva para Treinadores, Consultorias Fitness Online e Mentores de Alta Performance. Una captação previsível de leads via Quiz de Prontidão Física (Score 0-100%), gestão de carteira de alunos com alerta de renovação no WhatsApp, fila de Check-in Semanal 1:1 com semáforo anti-churn e sistema gamificado de patentes para viralização nos Stories.',
    category: 'Alta Performance & Fitness',
    route: '/dashboard/tools/performance-pro',
    iconName: 'Flame',
    status: 'active',
    badge: 'Consultoria Fitness & Performance',
    recommendedPlan: 'pro',
    keyFeatures: [
      'Radar de Leads & Calculadora de Score de Prontidão Física para Link da Bio',
      'Gestão de Alunos, Planos (Mensal/Trimestral/Semestral) e Alertas de Renovação',
      'Fila de Check-in Semanal 1:1 com Semáforo Anti-Cancelamento (Zero Churn)',
      'Matriz Gamificada de Patentes do Aluno com Card Oficial para Instagram Stories',
      'Scripts prontos de abordagem comercial e feedback 1:1 integrados ao WhatsApp'
    ],
    colorTheme: {
      bg: 'bg-cyan-600',
      text: 'text-cyan-600',
      border: 'border-cyan-200',
      hover: 'hover:border-cyan-500',
      lightBg: 'bg-cyan-50'
    }
  }
];

export const TOOL_CATEGORIES: ToolCategory[] = [
  'Rotina & Tarefas',
  'Gestão de Pessoas',
  'Capacitação & Compliance',
  'Melhoria Contínua',
  'Planejamento & PCP',
  'Qualidade & WCM',
  'Manutenção & Serviços',
  'Consultoria & Estratégia'
];

export function getAllTools(): ToolDefinition[] {
  return TOOLS_REGISTRY.filter(t => t.id !== 'performance-pro');
}

export function getActiveTools(): ToolDefinition[] {
  return TOOLS_REGISTRY.filter(t => t.status === 'active' && t.id !== 'performance-pro');
}

export function getToolById(id: string): ToolDefinition | undefined {
  return TOOLS_REGISTRY.find(tool => tool.id === id);
}

export function getToolsByCategory(category: ToolCategory): ToolDefinition[] {
  return TOOLS_REGISTRY.filter(tool => tool.category === category);
}
