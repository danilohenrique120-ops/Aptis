import { KaizenChallenge, KaizenLevel, KaizenProject } from './types';

export const KAIZEN_LEVEL_CONFIG: Record<
  KaizenLevel,
  {
    label: string;
    badgeClass: string;
    borderClass: string;
    icon: string;
    description: string;
    points: number;
    timeframe: string;
  }
> = {
  quick: {
    label: 'Quick Kaizen',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    borderClass: 'border-amber-400',
    icon: '⚡',
    description: 'Melhoria pontual rápida no posto, sem investimento de capital (1 a 3 dias).',
    points: 10,
    timeframe: '1 a 3 dias'
  },
  standard: {
    label: 'Standard Kaizen',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    borderClass: 'border-blue-400',
    icon: '🛠️',
    description: 'Melhoria de célula ou linha conduzida pela equipe de turno com suporte técnico (1 a 2 semanas).',
    points: 25,
    timeframe: '1 a 2 semanas'
  },
  major: {
    label: 'Major Kaizen',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    borderClass: 'border-purple-400',
    icon: '🏭',
    description: 'Projeto multidisciplinar de alto impacto para eliminar desperdícios crônicos (1 a 2 meses).',
    points: 50,
    timeframe: '1 a 2 meses'
  },
  advanced: {
    label: 'Advanced Kaizen',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    borderClass: 'border-rose-400',
    icon: '🔬',
    description: 'Kaizen estratégico de engenharia, automação, redesign de fluxo ou digitalização de processo.',
    points: 100,
    timeframe: '2 a 4 meses'
  }
};

export const INITIAL_KAIZEN_CHALLENGES: KaizenChallenge[] = [
  {
    id: 'chal-smed-usi',
    tenantId: 'tenant-1',
    title: 'Desafio SMED: Troca de Lote CNC abaixo de 20 Minutos',
    description:
      'Buscamos ideias práticas de preparação externa, carrinhos sombra, gabaritos de fixação rápida e presetter para reduzir paradas de máquina nas células CNC.',
    sectorId: 'sec-usinagem',
    sectorName: 'Usinagem CNC & Precisão',
    managerName: 'Carlos Silveira',
    targetSavingAnnual: 120000,
    deadline: '2026-12-20',
    status: 'aberto',
    createdAt: '2026-08-01'
  },
  {
    id: 'chal-zero-refugo-est',
    tenantId: 'tenant-1',
    title: 'Campanha Poka-Yoke & Zero Refugo em Estampagem',
    description:
      'Proponha barreiras físicas simples, sensores fim de curso ou guias assimétricos que impeçam alimentação invertida ou batida dupla nas prensas 200T–500T.',
    sectorId: 'sec-estampagem',
    sectorName: 'Estamparia & Prensas',
    managerName: 'Mariana Souza',
    targetSavingAnnual: 85000,
    deadline: '2026-12-15',
    status: 'aberto',
    createdAt: '2026-07-10'
  },
  {
    id: 'chal-nr12-loto-mon',
    tenantId: 'tenant-1',
    title: 'Segurança Ativa NR-12, Ergonomia & Bloqueio Rápido LOTO',
    description:
      'Ideias focadas em reduzir tempo de travamento seguro de energias perigosas, eliminar esforço postural repetitivo e blindar células robotizadas.',
    sectorId: 'sec-montagem',
    sectorName: 'Montagem & Solda Robotizada',
    managerName: 'Rodrigo Santoro',
    targetSavingAnnual: 60000,
    deadline: '2026-11-30',
    status: 'em_avaliacao',
    createdAt: '2026-08-15'
  }
];

export const INITIAL_KAIZEN_PROJECTS: KaizenProject[] = [
  {
    id: 'kz-1',
    tenantId: 'tenant-1',
    title: 'Dispositivo Poka-Yoke contra inversão de chapas na Prensa 04',
    level: 'quick',
    category: 'qualidade',
    stage: 'standardized',
    workflowStatus: 'concluida',
    priority: 'alta',
    sectorId: 'sec-estampagem',
    sector: 'Estamparia & Prensas',
    area: 'Linha de Estampagem 02',
    authorName: 'Aline Ferreira',
    leaderName: 'Aline Ferreira',
    leaderRole: 'Operadora de Prensa Especialista',
    teamMembers: ['Mariana Souza', 'Carlos Silveira'],
    problem:
      'Em junho/2026, 142 peças foram refugadas porque operadores inverteram o lado de alimentação da chapa em ciclo rápido de 12s.',
    solution:
      'Usinar e fixar pino guia assimétrico de 8mm pintado em amarelo no berço da matriz, impedindo fisicamente o encaixe invertido.',
    expectedBenefit: 'Eliminar 100% do refugo por posicionamento incorreto sem aumentar tempo de ciclo.',
    impactScore: 5,
    effortScore: 1,
    estimatedCost: 150,
    budgetSpent: 150,
    estimatedSavingsAnnual: 42000,
    realizedSavingsAnnual: 42000,
    hoursSavedMonthly: 18,
    progressPercent: 100,
    targetDate: '2026-07-18',
    challengeId: 'chal-zero-refugo-est',
    challengeTitle: 'Campanha Poka-Yoke & Zero Refugo em Estampagem',
    customFeedback:
      'Excelente ganho rápido! Solução mecânica de R$ 150 homologada e padronizada na IT-EST-04.',
    feedbackAuthorName: 'Mariana Souza',
    feedbackUpdatedAt: '18/07/2026 16:40',
    updates: [
      {
        id: 'upd-kz1-1',
        actorId: 'usr-aline',
        actorName: 'Aline Ferreira',
        type: 'submissao',
        title: 'Ideia submetida pelo chão de fábrica',
        message: 'Proposta de pino guia assimétrico enviada para triagem da Estamparia.',
        createdAt: '15/07/2026 08:20'
      },
      {
        id: 'upd-kz1-2',
        actorId: 'usr-mariana',
        actorName: 'Mariana Souza',
        type: 'aprovacao',
        title: 'Aprovada para execução imediata',
        message: 'Orçamento de R$ 150 liberado junto à Ferramentaria.',
        progressAfter: 30,
        createdAt: '15/07/2026 14:10'
      },
      {
        id: 'upd-kz1-3',
        actorId: 'usr-aline',
        actorName: 'Aline Ferreira',
        type: 'marco',
        title: 'Lote piloto de 50 peças validado com zero defeito',
        message: 'Pino instalado, pintado e auditado pelo controle de qualidade.',
        milestoneDone: true,
        progressAfter: 100,
        createdAt: '18/07/2026 16:00'
      }
    ],
    createdAt: '2026-07-15',
    updatedAt: '2026-07-19',
    completedAt: '2026-07-18',
    isPublishedToFeed: true,
    publishedAt: '2026-07-19',
    publishedBy: 'Mariana Souza',
    feedSummary:
      'Pino guia assimétrico de R$ 150 zerou 100% do refugo por inversão de chapas em mais de 18.000 peças produzidas.',
    likes: ['user-superadmin', 'usr-demo-1', 'usr-demo-2', 'usr-demo-3', 'usr-demo-4', 'usr-demo-5'],
    replicationCount: 2,
    comments: [
      {
        id: 'cmt-1',
        authorId: 'usr-demo-2',
        authorName: 'Carlos Silveira',
        authorDepartment: 'Usinagem CNC & Precisão',
        text: 'Solução genial e de baixíssimo custo! Vamos aplicar a mesma lógica de pino guia no berço da Retífica.',
        createdAt: '2026-07-20'
      }
    ],
    a3: {
      background: 'A Prensa 04 processa chapas de 2mm com chanfros assimétricos para o cliente automotivo Alfa.',
      problemStatement:
        'Em junho/2026, 142 peças foram refugadas porque operadores inverteram o lado de alimentação da chapa, gerando refugo de R$ 3.500/mês.',
      currentCondition: 'Operação dependia 100% da atenção visual do operador em um ciclo de 12 segundos por batida.',
      fiveWhys: {
        why1: 'Por que peças com furos invertidos saíram da linha? Porque o operador colocou a chapa ao contrário.',
        why2: 'Por que colocou ao contrário? Porque visualmente as duas extremidades da chapa são muito parecidas.',
        why3: 'Por que não havia conferência? Porque a cadência de batida é rápida e não havia bloqueio físico.',
        why4: 'Por que o molde permitia a posição errada? Porque o gabarito original foi desenhado sem pino guia assimétrico.',
        why5: 'Por que não foi corrigido antes? Porque era tratado como "erro humano de atenção".',
        rootCause: 'Inexistência de barreira mecânica à prova de erros (Poka-Yoke) no berço da matriz.'
      },
      targetCondition: 'Eliminar 100% dos erros de posicionamento da chapa por impossibilidade física de fechamento incorreto.',
      targetKpiGoal: 'Zero peças refugadas por montagem invertida (Zero Defeitos PPM).',
      actionPlan: [
        { id: 'act-1', what: 'Usinar pino guia de 8mm no berço da matriz', who: 'Ferramentaria (Marcão)', when: '2026-07-16', status: 'done' },
        { id: 'act-2', what: 'Fazer teste piloto com 50 peças', who: 'Aline Ferreira', when: '2026-07-17', status: 'done' },
        { id: 'act-3', what: 'Fixar e pintar de amarelo o pino no gabarito', who: 'Manutenção', when: '2026-07-18', status: 'done' }
      ],
      verificationResults: 'Após 60 dias de produção contínua (> 18.000 peças), nenhuma peça foi invertida. Refugo zerado.',
      savingsAnnual: 42000,
      hoursSavedMonthly: 18,
      isTargetAchieved: true,
      standardizationSummary: 'Instrução de Trabalho IT-EST-04 atualizada e matriz de habilidades com registro do Poka-Yoke.',
      skillsMatrixUpdated: true,
      lessonsLearned: 'Poka-yoke mecânico de R$ 150 economizou mais de R$ 40 mil por ano em retrabalho.'
    }
  },
  {
    id: 'kz-2',
    tenantId: 'tenant-1',
    title: 'Redução de Setup SMED no Torno Mazak CNC (de 48min para 22min)',
    level: 'standard',
    category: 'produtividade',
    stage: 'standardized',
    workflowStatus: 'concluida',
    priority: 'critica',
    sectorId: 'sec-usinagem',
    sector: 'Usinagem CNC & Precisão',
    area: 'Célula de Usinagem 01',
    authorName: 'José Carlos Nascimento',
    leaderName: 'José Carlos Nascimento',
    leaderRole: 'Operador Líder de Turno',
    teamMembers: ['Lucas Silva', 'Ricardo Almeida', 'Aline Ferreira'],
    problem: 'Tempo médio de setup era de 48 minutos, mantendo o torno parado 3,2 horas por dia com perda direta de OEE.',
    solution: 'Segregar setup externo com carrinho sombra dedicado ao lado da máquina e pré-zeramento em presetter.',
    expectedBenefit: 'Liberar 32h/mês de capacidade de usinagem sem compra de equipamento.',
    impactScore: 5,
    effortScore: 2,
    estimatedCost: 2400,
    budgetSpent: 2150,
    estimatedSavingsAnnual: 68000,
    realizedSavingsAnnual: 71400,
    hoursSavedMonthly: 32,
    progressPercent: 100,
    targetDate: '2026-08-16',
    challengeId: 'chal-smed-usi',
    challengeTitle: 'Desafio SMED: Troca de Lote CNC abaixo de 20 Minutos',
    customFeedback: 'Meta superada com 55% de redução no tempo de parada! Padrão POP-CNC-08 treinado nos Turnos A e B.',
    feedbackAuthorName: 'Carlos Silveira',
    feedbackUpdatedAt: '16/08/2026 17:30',
    updates: [
      {
        id: 'upd-kz2-1',
        actorId: 'usr-jc',
        actorName: 'José Carlos Nascimento',
        type: 'marco',
        title: 'Cronoanálise e diagrama de espaguete concluídos',
        message: 'Identificados 26 minutos de deslocamento evitável até o armário central.',
        milestoneDone: true,
        progressAfter: 40,
        createdAt: '04/08/2026 11:00'
      },
      {
        id: 'upd-kz2-2',
        actorId: 'usr-jc',
        actorName: 'José Carlos Nascimento',
        type: 'marco',
        title: 'Carrinho sombra entregue e 5 trocas auditadas',
        message: 'Média estabilizada em 21min40s entre Turnos A e B.',
        milestoneDone: true,
        progressAfter: 100,
        createdAt: '16/08/2026 15:20'
      }
    ],
    createdAt: '2026-08-01',
    updatedAt: '2026-08-17',
    completedAt: '2026-08-16',
    isPublishedToFeed: true,
    publishedAt: '2026-08-17',
    publishedBy: 'Carlos Silveira',
    feedSummary:
      'Separação de setup externo + carrinho sombra dedicado reduziu a troca de lote em 55%, liberando 32h/mês de máquina.',
    likes: [
      'user-superadmin',
      'usr-demo-1',
      'usr-demo-2',
      'usr-demo-3',
      'usr-demo-4',
      'usr-demo-5',
      'usr-demo-6',
      'usr-demo-7'
    ],
    replicationCount: 1,
    comments: [
      {
        id: 'cmt-2',
        authorId: 'usr-demo-3',
        authorName: 'Rodrigo Santoro',
        authorDepartment: 'Montagem & Solda Robotizada',
        text: 'Excelente resultado de SMED! O carrinho sombra ficou super organizado.',
        createdAt: '2026-08-18'
      }
    ],
    a3: {
      background: 'Célula de tornos CNC opera com 4 trocas de lote diárias para atender pedidos Just-in-Time.',
      problemStatement: 'Tempo médio de setup era de 48 minutos, mantendo o torno parado 3,2 horas por dia com perda de OEE.',
      currentCondition: 'Operadores procuravam chaves allen, pastilhas e programas com a máquina desligada (setup interno).',
      fiveWhys: {
        why1: 'Por que o torno ficava 48min parado? Porque o preparador saía da máquina para buscar ferramentas.',
        why2: 'Por que saía da máquina? Porque o armário central de ferramentas fica a 45 metros de distância.',
        why3: 'Por que não trazia antes? Porque não havia kit pré-ajustado por ordem de produção.',
        why4: 'Por que não havia kit? Porque não existia carrinho padrão com ferramentas pré-zeradas em presetter.',
        why5: 'Por que não usavam presetter? Porque o procedimento operacional misturava setup interno com externo.',
        rootCause: 'Falta de segregação entre operações de setup externo (com máquina rodando) e setup interno (parada).'
      },
      targetCondition: 'Reduzir o tempo de máquina parada para menos de 25 minutos através do método SMED Shingo.',
      targetKpiGoal: 'Tempo de troca menor que 25 min com liberação de primeira peça na 1ª tentativa.',
      actionPlan: [
        { id: 'act-21', what: 'Filmar e cronometrar o setup atual com gráfico de Espaguete', who: 'Lucas Silva', when: '2026-08-04', status: 'done' },
        { id: 'act-22', what: 'Implantar carrinho sombra com ferramentas dedicadas ao lado do Mazak', who: 'José Carlos Nascimento', when: '2026-08-08', status: 'done' },
        { id: 'act-23', what: 'Pré-carregar programas no pendrive/rede antes do término do lote anterior', who: 'Programação CNC', when: '2026-08-12', status: 'done' },
        { id: 'act-24', what: 'Auditar 5 trocas cronometradas com o turno da noite', who: 'Ricardo Almeida', when: '2026-08-15', status: 'done' }
      ],
      verificationResults: 'Tempo médio de setup caiu para 21min e 40s (redução de 55%). Ganho de 1,8h a mais de usinagem por dia.',
      savingsAnnual: 71400,
      hoursSavedMonthly: 32,
      isTargetAchieved: true,
      standardizationSummary: 'Criado o POP-CNC-08 (Setup Rápido SMED) e treinado 100% dos operadores do Turno A e B.',
      skillsMatrixUpdated: true,
      lessonsLearned: 'Transformar passos internos em externos elimina paradas sem necessidade de comprar máquinas novas.'
    }
  },
  {
    id: 'kz-3',
    tenantId: 'tenant-1',
    title: 'Recuperação & Filtragem Contínua de Óleo Solúvel e Cavacos',
    level: 'major',
    category: 'custo',
    stage: 'implementation',
    workflowStatus: 'em_execucao',
    priority: 'alta',
    sectorId: 'sec-usinagem',
    sector: 'Usinagem CNC & Precisão',
    area: 'Oficina Central & Galpão de Sucata',
    authorName: 'Carlos Silveira',
    leaderName: 'Carlos Silveira',
    leaderRole: 'Supervisor de Manutenção',
    teamMembers: ['José Carlos Nascimento', 'Rodrigo Santoro', 'Técnico de Confiabilidade'],
    problem: 'Descarte de cavacos úmidos causava perda de R$ 9.800/mês em óleo emulsionado não recuperado.',
    solution: 'Calha coletora com filtro magnético no fundo das caçambas + tanque decantador de 500L com bomba de recalque.',
    expectedBenefit: 'Recuperar 65% do óleo solúvel descartado e reduzir compra mensal em R$ 8.000.',
    impactScore: 5,
    effortScore: 3,
    estimatedCost: 14500,
    budgetSpent: 11800,
    estimatedSavingsAnnual: 95000,
    realizedSavingsAnnual: 46000,
    hoursSavedMonthly: 20,
    progressPercent: 75,
    targetDate: '2026-10-15',
    customFeedback: 'Aprovado pela Engenharia. Bomba e decantador instalados; falta concluir aferição Brix contínua.',
    feedbackAuthorName: 'Diretoria Industrial',
    feedbackUpdatedAt: '08/09/2026 10:15',
    updates: [
      {
        id: 'upd-kz3-1',
        actorId: 'usr-carlos',
        actorName: 'Carlos Silveira',
        type: 'marco',
        title: 'Calha coletora e filtro magnético instalados',
        message: 'Drenagem primária das caçambas concluída na baia central.',
        milestoneDone: true,
        progressAfter: 45,
        createdAt: '22/08/2026 14:30'
      },
      {
        id: 'upd-kz3-2',
        actorId: 'usr-carlos',
        actorName: 'Carlos Silveira',
        type: 'marco',
        title: 'Tanque decantador 500L operando em regime piloto',
        message: 'Redução de 48% na compra de óleo no 1º mês de teste.',
        milestoneDone: true,
        progressAfter: 75,
        createdAt: '08/09/2026 09:50'
      },
      {
        id: 'upd-kz3-3',
        actorId: 'usr-rodrigo',
        actorName: 'Rodrigo Santoro',
        type: 'marco',
        title: 'Padronizar controle diário de refratômetro Brix e pH',
        message: 'Em homologação com laboratório químico antes do encerramento.',
        milestoneDone: false,
        progressAfter: 90,
        createdAt: '18/09/2026 16:00'
      }
    ],
    createdAt: '2026-08-10',
    updatedAt: '2026-09-18',
    a3: {
      background: 'Fábrica consome 1.200 litros de óleo solúvel por mês para refrigeração de ferramentas de corte.',
      problemStatement: 'Descarte de cavacos úmidos causava desperdício de R$ 9.800/mês em óleo emulsionado não recuperado.',
      currentCondition: 'Cavacos eram colocados em caçambas abertas e o fluido escorria para a canaleta sem reaproveitamento.',
      fiveWhys: {
        why1: 'Por que gastamos tanto óleo novo? Porque 60% do fluido sai preso nos cavacos descartados.',
        why2: 'Por que o cavaco sai encharcado? Porque a esteira extratora não tem centrifugação.',
        why3: 'Por que não há centrífuga? Porque nunca foi instalado um sistema de desoleamento.',
        why4: 'Por que não foi instalado? Porque faltava um estudo de payback comprovando o retorno do investimento.',
        why5: 'Por que não fizeram o payback? Porque o custo do óleo era diluído em custos gerais da fábrica.',
        rootCause: 'Falta de circuito fechado de drenagem e decantação de fluido de usinagem.'
      },
      targetCondition: 'Recuperar pelo menos 65% do óleo solúvel dos cavacos e recircular após filtragem magnética.',
      targetKpiGoal: 'Reduzir compra de óleo solúvel em R$ 8.000/mês e atender requisitos ambientais ISO 14001.',
      actionPlan: [
        { id: 'act-31', what: 'Projetar calha coletora com filtro magnético no fundo das caçambas', who: 'Eng. Confiabilidade', when: '2026-08-20', status: 'done' },
        { id: 'act-32', what: 'Instalar bomba de recalque e tanque decantador de 500L', who: 'Carlos Silveira', when: '2026-09-05', status: 'done' },
        { id: 'act-33', what: 'Aferir concentração com refratômetro antes de devolver à linha', who: 'Rodrigo Santoro', when: '2026-09-25', status: 'doing' }
      ],
      verificationResults: 'Primeiro mês de teste reduziu a compra de óleo em 48%. Meta em fase final de consolidação.',
      savingsAnnual: 95000,
      hoursSavedMonthly: 20,
      isTargetAchieved: false,
      standardizationSummary: 'Elaboração do padrão de monitoramento diário de pH e concentração Brix.',
      skillsMatrixUpdated: false,
      lessonsLearned: 'Sustentabilidade ecológica gera economia financeira direta para a fábrica.'
    }
  },
  {
    id: 'kz-4',
    tenantId: 'tenant-1',
    title: 'Automação Robotizada com Câmera IA de Inspeção Dimensional na Montagem',
    level: 'advanced',
    category: 'automação',
    stage: 'analysis',
    workflowStatus: 'aguardando_aprovacao',
    priority: 'critica',
    sectorId: 'sec-montagem',
    sector: 'Montagem & Solda Robotizada',
    area: 'Célula Robotizada 03',
    authorName: 'Juliano Ribeiro',
    leaderName: 'Juliano Ribeiro',
    leaderRole: 'Engenheiro de Automação & Processos',
    teamMembers: ['Carlos Eduardo Santos', 'Mariana Souza', 'Lucas Silva'],
    problem:
      'Inspeção por amostragem manual (1 a cada 50 peças) deixava escapar microfissuras e pinos fora de tolerância.',
    solution:
      'Sistema de visão computacional inline integrado ao PLC da Célula 03 com rejeição pneumática automática em 0,4s.',
    expectedBenefit: 'Cobertura de 100% das peças expedidas, zero reclamações tier-1 e liberação de 60h/mês.',
    impactScore: 5,
    effortScore: 4,
    estimatedCost: 38000,
    budgetSpent: 0,
    estimatedSavingsAnnual: 180000,
    realizedSavingsAnnual: 0,
    hoursSavedMonthly: 60,
    progressPercent: 20,
    targetDate: '2026-11-30',
    triageNotes: 'Piloto em bancada validou 99,8% de acurácia óptica. Payback estimado em 2,5 meses.',
    customFeedback: 'Triagem técnica aprovada! Encaminhado para liberação de CAPEX (R$ 38.000) na Área de Aprovação.',
    feedbackAuthorName: 'Rodrigo Santoro',
    feedbackUpdatedAt: '12/09/2026 11:20',
    updates: [
      {
        id: 'upd-kz4-1',
        actorId: 'usr-juliano',
        actorName: 'Juliano Ribeiro',
        type: 'submissao',
        title: 'Proposta submetida pela Engenharia de Processos',
        message: 'Estudo técnico anexado para inspeção 100% em linha.',
        createdAt: '25/08/2026 09:00'
      },
      {
        id: 'upd-kz4-2',
        actorId: 'usr-rodrigo',
        actorName: 'Rodrigo Santoro',
        type: 'triagem',
        title: 'Triagem concluída — Enviada para Aprovação de Orçamento',
        message: 'Payback inferior a 3 meses confirmado junto à Qualidade.',
        progressAfter: 20,
        createdAt: '12/09/2026 11:20'
      }
    ],
    createdAt: '2026-08-25',
    updatedAt: '2026-09-12',
    a3: {
      background: 'A linha de montagem final expede 3.500 conjuntos por dia para clientes tier-1.',
      problemStatement:
        'Inspeção por amostragem manual deixava passar microfissuras e pinos fora de tolerância (3 reclamações de cliente no ano).',
      currentCondition: 'Operador gastava 25 segundos medindo com paquímetro 1 peça a cada 50 produzidas.',
      fiveWhys: {
        why1: 'Por que defeitos chegaram ao cliente? Porque o controle por amostragem não pega desvios aleatórios.',
        why2: 'Por que não mede 100% das peças? Porque a medição manual de 100% travaria o fluxo e exigiria 3 operadores a mais.',
        why3: 'Por que a máquina não inspeciona sozinha? Porque o posto não possui sensor de visão computacional integrado.',
        why4: 'Por que não tinha sensor de visão? Porque as tecnologias antigas eram complexas de programar na fábrica.',
        why5: 'Por que é viável agora? Porque sistemas de visão com IA identificam defeitos submilimétricos em 0,4 segundos.',
        rootCause: 'Processo de garantia de qualidade dependente de inspeção humana com cobertura amostral insuficiente.'
      },
      targetCondition: 'Inspeção 100% automática em linha via sistema de visão com rejeição imediata de não conformes.',
      targetKpiGoal: 'Zero reclamações externas e liberação de 60 horas/mês de tempo de operador.',
      actionPlan: [
        { id: 'act-41', what: 'Estudo de viabilidade de hardware de visão computacional Cognex/Keyence', who: 'Juliano Ribeiro', when: '2026-09-15', status: 'done' },
        { id: 'act-42', what: 'Montagem de bancada de teste piloto com peças boas e com defeito', who: 'Carlos Eduardo Santos', when: '2026-10-05', status: 'doing' },
        { id: 'act-43', what: 'Integração do PLC da linha com o semáforo de rejeição', who: 'Automação', when: '2026-10-25', status: 'todo' }
      ],
      verificationResults: 'Em fase de análise e piloto de bancada. Taxa de detecção no piloto alcançou 99,8%.',
      savingsAnnual: 180000,
      hoursSavedMonthly: 60,
      isTargetAchieved: false,
      standardizationSummary: 'Padrão será formalizado após homologação com cliente.',
      skillsMatrixUpdated: false,
      lessonsLearned: 'Inspeção automática no posto evita o custo exponencial de recall ou retrabalho no cliente.'
    }
  },
  {
    id: 'kz-5',
    tenantId: 'tenant-1',
    title: 'Mesa pantográfica de elevação ergonômica para embalagem de caixas pesadas',
    level: 'quick',
    category: 'ergonomia',
    stage: 'standardized',
    workflowStatus: 'concluida',
    priority: 'alta',
    sectorId: 'sec-logistica',
    sector: 'Logística & Expedição',
    area: 'Posto de Paletização',
    authorName: 'Marcos Vinicius',
    leaderName: 'Marcos Vinicius',
    leaderRole: 'Operador de Expedição Sênior',
    teamMembers: ['Juliano Ribeiro', 'Aline Ferreira'],
    problem: 'Operadores curvavam a coluna mais de 200 vezes por turno empilhando caixas de 22kg no nível do piso.',
    solution: 'Reaproveitar mesa pantográfica ociosa com pedal pneumático mantendo pega sempre na zona NR-17.',
    expectedBenefit: 'Zerar queixas lombares e reduzir tempo de paletização em 24h/mês.',
    impactScore: 4,
    effortScore: 1,
    estimatedCost: 650,
    budgetSpent: 580,
    estimatedSavingsAnnual: 18000,
    realizedSavingsAnnual: 19500,
    hoursSavedMonthly: 24,
    progressPercent: 100,
    targetDate: '2026-07-24',
    customFeedback: 'Homologado pelo SESMT com nota máxima de ergonomia. Parabéns pela iniciativa com custo mínimo!',
    feedbackAuthorName: 'Fernando Dias',
    feedbackUpdatedAt: '24/07/2026 15:00',
    updates: [
      {
        id: 'upd-kz5-1',
        actorId: 'usr-marcos',
        actorName: 'Marcos Vinicius',
        type: 'marco',
        title: 'Mesa instalada e validada pelo médico do trabalho (NR-17)',
        message: '100% dos operadores treinados; zero queixas posturais.',
        milestoneDone: true,
        progressAfter: 100,
        createdAt: '24/07/2026 14:40'
      }
    ],
    createdAt: '2026-07-20',
    updatedAt: '2026-07-25',
    completedAt: '2026-07-24',
    isPublishedToFeed: true,
    publishedAt: '2026-07-25',
    publishedBy: 'Fernando Dias',
    feedSummary:
      'Reaproveitamento de mesa pantográfica ociosa com acionamento pneumático zerou queixas lombares na expedição.',
    likes: ['usr-demo-1', 'usr-demo-2', 'usr-demo-3', 'usr-demo-4'],
    replicationCount: 0,
    comments: [],
    a3: {
      background: 'Operadores empilhavam manualmente até 180 caixas de 22kg por turno em pallets de madeira.',
      problemStatement: 'Queixas frequentes de lombalgia e 2 afastamentos médicos registrados no setor nos últimos 12 meses.',
      currentCondition: 'Operador precisava dobrar a coluna até 30cm do chão para posicionar a primeira camada de caixas.',
      fiveWhys: {
        why1: 'Por que havia queixa lombar? Porque o operador se curvava mais de 200 vezes por turno.',
        why2: 'Por que se curvava? Porque o pallet ficava direto no piso da fábrica.',
        why3: 'Por que não estava elevado? Porque não havia dispositivo de altura regulável.',
        why4: 'Por que não tinha elevador? Porque a área foi adaptada provisoriamente e nunca foi revisada pela ergonomia.',
        why5: 'Por que não chamaram o SESMT? Porque os operadores consideravam a dor "normal do trabalho pesado".',
        rootCause: 'Inexistência de regulagem de altura na zona de pega de cargas pesadas.'
      },
      targetCondition: 'Manter a zona de trabalho sempre entre a altura do joelho e cotovelo do operador (NR-17).',
      targetKpiGoal: 'Zero queixas de dores posturais no check-in diário e redução do cansaço no fim de turno.',
      actionPlan: [
        { id: 'act-51', what: 'Reaproveitar mesa pantográfica ociosa do galpão de ferramentaria', who: 'Marcos Vinicius', when: '2026-07-21', status: 'done' },
        { id: 'act-52', what: 'Instalar acionamento pneumático de pedal com trava de fim de curso', who: 'Manutenção', when: '2026-07-22', status: 'done' },
        { id: 'act-53', what: 'Validar laudo ergonômico com médico do trabalho', who: 'SESMT', when: '2026-07-24', status: 'done' }
      ],
      verificationResults: 'Aderência de 100% dos operadores. Zero queixas registradas nos últimos 60 dias.',
      savingsAnnual: 19500,
      hoursSavedMonthly: 24,
      isTargetAchieved: true,
      standardizationSummary: 'Homologado no catálogo de boas práticas ergonômicas da planta.',
      skillsMatrixUpdated: true,
      lessonsLearned: 'Ajustes mecânicos simples de ergonomia evitam passivos trabalhistas graves.'
    }
  },
  {
    id: 'kz-6',
    tenantId: 'tenant-1',
    title: 'Quadro Visual de Travamento LOTO e Identificação de Disjuntores Críticos',
    level: 'quick',
    category: 'segurança',
    stage: 'ideation',
    workflowStatus: 'em_triagem',
    priority: 'alta',
    sectorId: 'sec-montagem',
    sector: 'Montagem & Solda Robotizada',
    area: 'Subestação & Painéis de Força',
    authorName: 'Rodrigo Santoro',
    leaderName: 'Rodrigo Santoro',
    leaderRole: 'Operador de Montagem',
    teamMembers: ['Carlos Silveira', 'SESMT'],
    problem: 'Operadores levavam até 15 minutos procurando cadeado e garra corretos para bloqueio LOTO de cada painel.',
    solution: 'Quadro sombra em acrílico com cadeados codificados por cor e mapa fotográfico dos disjuntores.',
    expectedBenefit: 'Reduzir tempo de bloqueio seguro para menos de 3 minutos com 100% de conformidade NR-10/NR-12.',
    impactScore: 4,
    effortScore: 2,
    estimatedCost: 900,
    budgetSpent: 0,
    estimatedSavingsAnnual: 12000,
    realizedSavingsAnnual: 0,
    hoursSavedMonthly: 8,
    progressPercent: 10,
    targetDate: '2026-10-10',
    challengeId: 'chal-nr12-loto-mon',
    challengeTitle: 'Segurança Ativa NR-12, Ergonomia & Bloqueio Rápido LOTO',
    updates: [
      {
        id: 'upd-kz6-1',
        actorId: 'usr-rodrigo',
        actorName: 'Rodrigo Santoro',
        type: 'submissao',
        title: 'Ideia submetida na campanha de Segurança NR-12',
        message: 'Aguardando parecer técnico de triagem da coordenação da área.',
        createdAt: '02/09/2026 13:15'
      }
    ],
    createdAt: '2026-09-02',
    updatedAt: '2026-09-02',
    a3: {
      background: 'Manutenção em máquinas exige bloqueio e etiquetagem obrigatória de fontes de energia (NR-10 e NR-12).',
      problemStatement: 'Operadores levavam até 15 minutos procurando a chave e cadeado corretos para cada painel específico.',
      currentCondition: 'Cadeados e garras ficavam guardados em caixa de ferramentas desorganizada.',
      fiveWhys: {
        why1: 'Por que o bloqueio demorava? Porque os cadeados não tinham identificação visual por máquina.',
        why2: 'Por que não tinham? Porque cada técnico comprou em momentos diferentes.',
        why3: 'Por que não há padrão? Porque faltava um quadro centralizado com sombra de ferramentas LOTO.',
        why4: 'Por que não fizeram? Porque a equipe priorizava chamados corretivos.',
        why5: 'Por que é crítico? Porque a pressa pode levar a desrespeitar o travamento seguro.',
        rootCause: 'Desorganização visual dos dispositivos de bloqueio de energia perigosa.'
      },
      targetCondition: 'Quadro visual 5S LOTO com garras, cadeados codificados por cor e etiquetas nominais.',
      targetKpiGoal: 'Tempo de travamento seguro menor que 3 minutos.',
      actionPlan: [
        { id: 'act-61', what: 'Confeccionar quadro acrílico com identificação fotográfica dos disjuntores', who: 'Rodrigo Santoro', when: '2026-09-18', status: 'todo' },
        { id: 'act-62', what: 'Padronizar chaves mestras e numerar cadeados', who: 'Carlos Silveira', when: '2026-09-22', status: 'todo' }
      ],
      verificationResults: 'Em fase de triagem com o SESMT.',
      savingsAnnual: 12000,
      hoursSavedMonthly: 8,
      isTargetAchieved: false,
      standardizationSummary: 'Será incorporado ao procedimento geral de segurança da planta.',
      skillsMatrixUpdated: false,
      lessonsLearned: 'Segurança rápida e visual incentiva a cultura preventiva de toda a equipe.'
    }
  },
  {
    id: 'kz-7',
    tenantId: 'tenant-1',
    title: 'Gabarito Magnético de Posicionamento Rápido na Centro de Usinagem Haas',
    level: 'standard',
    category: 'produtividade',
    stage: 'ideation',
    workflowStatus: 'nova',
    priority: 'media',
    sectorId: 'sec-usinagem',
    sector: 'Usinagem CNC & Precisão',
    area: 'Centro Haas VF-2',
    authorName: 'Lucas Silva',
    leaderName: 'Lucas Silva',
    leaderRole: 'Preparador CNC Pleno',
    teamMembers: ['José Carlos Nascimento'],
    problem: 'Alinhamento com relógio apalpador leva 14 minutos a cada troca de dispositivo na Haas VF-2.',
    solution: 'Usinar batente de referência retificado com pinos de centragem zero-point na mesa T-slot.',
    expectedBenefit: 'Baixar alinhamento de 14min para 2min e aumentar disponibilidade da célula.',
    impactScore: 4,
    effortScore: 2,
    estimatedCost: 1800,
    budgetSpent: 0,
    estimatedSavingsAnnual: 34000,
    realizedSavingsAnnual: 0,
    hoursSavedMonthly: 16,
    progressPercent: 5,
    targetDate: '2026-10-28',
    challengeId: 'chal-smed-usi',
    challengeTitle: 'Desafio SMED: Troca de Lote CNC abaixo de 20 Minutos',
    updates: [
      {
        id: 'upd-kz7-1',
        actorId: 'usr-lucas',
        actorName: 'Lucas Silva',
        type: 'submissao',
        title: 'Nova ideia registrada no Desafio SMED',
        message: 'Enviada pelo preparador do 2º turno para triagem da supervisão de Usinagem.',
        createdAt: '19/09/2026 21:10'
      }
    ],
    createdAt: '2026-09-19',
    updatedAt: '2026-09-19',
    a3: {
      background: 'Proposta vinculada ao Desafio SMED da Usinagem CNC.',
      problemStatement: 'Alinhamento manual com relógio apalpador consome 14 minutos por setup na Haas VF-2.',
      currentCondition: 'Fixação feita apenas por grampos manuais sem batente retificado.',
      fiveWhys: {
        why1: 'Por que leva 14min? Porque é necessário zerar paralelismo toda troca.',
        why2: 'Por que perde paralelismo? Porque não há guia fixo na ranhura T.',
        why3: '',
        why4: '',
        why5: '',
        rootCause: 'Ausência de referência mecânica zero-point na mesa da fresadora.'
      },
      targetCondition: 'Encaixe imediato com repetibilidade de 0,01mm.',
      targetKpiGoal: 'Reduzir alinhamento de 14min para < 2min.',
      actionPlan: [
        { id: 'act-71', what: 'Fabricar régua guia retificada para canal T', who: 'Lucas Silva', when: '2026-10-12', status: 'todo' }
      ],
      verificationResults: 'Aguardando triagem.',
      savingsAnnual: 34000,
      hoursSavedMonthly: 16,
      isTargetAchieved: false,
      standardizationSummary: 'A definir após validação.',
      skillsMatrixUpdated: false,
      lessonsLearned: ''
    }
  }
];

export const SECTORS_LIST = [
  'Usinagem CNC',
  'Estamparia & Prensas',
  'Linha de Montagem',
  'Manutenção & Ferramentaria',
  'Logística & Expedição',
  'Pintura Industrial'
];
