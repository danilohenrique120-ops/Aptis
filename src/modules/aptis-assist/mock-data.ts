import {
  AssistChatMessage,
  AssistConfig,
  AssistIncident,
  AssistKnowledgeEntry
} from './types';

const BASE_ISO = '2026-09-01T08:00:00.000Z';

export const DEFAULT_EQUIPMENTS: string[] = [
  'Biorreator 100L/500L',
  'Biorreator 3000L/5000L',
  'Tanque de Formulação',
  'Máquina de Envase / CIP',
  'Rede de Vapor / Tubulação',
  'IHM / Sistema Elétrico',
  'Torno CNC / Usinagem',
  'Prensa Hidráulica / Estamparia',
  'Outro equipamento'
];

export const DEFAULT_ASSIST_CONFIG: AssistConfig = {
  fieldPin: '2026',
  requirePinOnMobile: true,
  equipments: DEFAULT_EQUIPMENTS,
  sectorContacts: [],
  savedEmails: ['gestao@aptis.com.br'],
  savedWhatsapps: []
};

export function createInitialWelcomeMessage(): AssistChatMessage {
  return {
    id: 'msg-welcome-1',
    sender: 'bot',
    kind: 'bot_system',
    text: 'Aptis Assist pronto no turno! Selecione o equipamento e descreva a ocorrência por texto, áudio ou foto para receber o passo a passo homologado imediatamente — ou escalonar ao gestor da área.',
    timestamp: BASE_ISO
  };
}

export const INITIAL_ASSIST_KNOWLEDGE_BASE: AssistKnowledgeEntry[] = [
  {
    id: 'kb-seg-01',
    code: 'SEG-01',
    title: 'Rompimento de mangueira de vapor ou tubulação',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Rede de Vapor / Tubulação',
    symptoms: [
      'SEG-01',
      'rompimento mangueira',
      'mangueira de vapor',
      'tubulação de vapor',
      'rompimento tubulação',
      'vazamento de vapor',
      'vapor vazando',
      'mangueira estourou',
      'tubulação estourou',
      'bloquear vapor'
    ],
    steps: [
      'Delimitar área de segurança: afastar imediatamente todas as pessoas da área e evitar acesso não autorizado.',
      'Identificar o ponto de vazamento: se estiver VISÍVEL e seguro, siga para o próximo passo. Se NÃO estiver visível, acione imediatamente o suporte (Gestão e Segurança).',
      'Bloquear a linha: localizar a válvula mais próxima e segura e realizar o bloqueio do vapor.',
      'Registrar a ocorrência: relatar o ocorrido conforme o padrão da unidade.'
    ],
    safetyNote:
      'Regra crítica: Nunca tente conter o vazamento sem o uso de EPI térmico completo e segurança garantida.',
    estimatedMinutes: 10,
    source: 'preconfigured',
    usageCount: 4,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-seg-02',
    code: 'SEG-02',
    title: 'Vazamento de CIP na máquina de envase',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Máquina de Envase / CIP',
    symptoms: [
      'SEG-02',
      'vazamento de cip',
      'vazamento cip',
      'cip vazando',
      'máquina de envase',
      'envase vazando',
      'vazamento nos bicos',
      'bicos envase',
      'cachimbo',
      'vedação bico',
      'vedação conexão',
      'válvula fechada pressurizando'
    ],
    steps: [
      'Encerrar processo de CIP: após identificar o vazamento no CIP, contate imediatamente a equipe de Utilidades para parar o processo.',
      'Identificar o local do vazamento e inspecionar: normalmente ocorre nos bicos (siga para o passo 3). Caso seja em conexão, despressurize a linha antes do reparo e troque a vedação.',
      'Vazamento nos bicos: verifique as vedações dos bicos e do cachimbo procurando por fissuras ou avarias e substitua se necessário. Confira se todas as válvulas estão na posição correta.',
      'Retomar o processo: solicite à equipe de Utilidades retomar o CIP e acompanhe a estanqueidade.'
    ],
    safetyNote:
      'Regra crítica: Sempre despressurize completamente a linha e utilize óculos/luvas químicas antes do reparo.',
    estimatedMinutes: 15,
    source: 'preconfigured',
    usageCount: 7,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-dpq-01',
    code: 'DPQ-01',
    title: 'Perda de pressão no tanque de formulação',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Tanque de Formulação',
    symptoms: [
      'DPQ-01',
      'perda de pressão',
      'tanque de formulação',
      'tanque sem pressão',
      'pressão caiu no tanque',
      'pressão baixa formulação',
      'tempo sem pressão',
      'supervisório pressão',
      'risco ao lote'
    ],
    steps: [
      'Restabelecer padrões normais: ajustar imediatamente os parâmetros de pressão positiva do tanque de formulação.',
      'Verificar tempo sem pressão: consultar no sistema supervisório por quantos minutos o tanque permaneceu despressurizado.',
      'Comunicar desvio: informar imediatamente a supervisão e o Controle de Qualidade.',
      'Acompanhar o lote afetado: redobrar a atenção nas análises microbiológicas do lote.'
    ],
    safetyNote:
      'Regra crítica: Todo evento de perda total de pressão positiva deve ser tratado como potencial risco de contaminação ao lote.',
    estimatedMinutes: 10,
    source: 'preconfigured',
    usageCount: 3,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-dpq-02',
    code: 'DPQ-02',
    title: 'Saturação de filtro de saída em cultivo',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Biorreator 100L/500L',
    symptoms: [
      'DPQ-02',
      'POP.PRB.010',
      'saturação de filtro',
      'filtro de saída',
      'filtro saturado',
      'filtro entupido',
      'troca de filtro',
      'segregar filtro'
    ],
    steps: [
      'Substituir o filtro saturado: realizar a troca asséptica imediata de acordo com o POP.PRB.010 – Inoculação e Transferências.',
      'Restabelecer o processo: retornar às condições normais de aeração e cultivo.',
      'Segregar o filtro: identificar o filtro saturado e separar para análise em caixa fechada.',
      'Registrar desvio: comunicar o evento à liderança de turno.'
    ],
    safetyNote: 'Regra crítica: Nunca reutilizar filtro saturado sem análise laboratorial.',
    estimatedMinutes: 15,
    source: 'preconfigured',
    usageCount: 2,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-dpq-03a',
    code: 'DPQ-03A',
    title: 'Temperatura abaixo durante o cultivo (Linha 100L/500L)',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Biorreator 100L/500L',
    symptoms: [
      'DPQ-03A',
      'variação de temperatura',
      'temperatura abaixo',
      'temperatura baixa',
      'cultivo frio',
      'biorreator esfriou',
      'linha 100L',
      'linha 500L',
      '100L/500L',
      'boiler',
      'drenar água da camisa'
    ],
    steps: [
      'Acionar o time de Utilidades e solicitar verificação imediata da temperatura do boiler.',
      'Se o problema persistir, drene a água da camisa do biorreator e verifique se há válvula solenoide ou manual travada.',
      'Retome a atuação do boiler na camisa e acompanhe a estabilização térmica.'
    ],
    safetyNote:
      'Parâmetro obrigatório: Manter a temperatura estritamente na faixa indicada na ficha de identificação da cepa/produto.',
    estimatedMinutes: 15,
    source: 'preconfigured',
    usageCount: 3,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-dpq-03b',
    code: 'DPQ-03B',
    title: 'Temperatura abaixo durante o cultivo (Linha 3000L/5000L)',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Biorreator 3000L/5000L',
    symptoms: [
      'DPQ-03B',
      'temperatura abaixo',
      'temperatura baixa',
      'cultivo frio',
      'biorreator esfriou',
      'linha 3000L',
      'linha 5000L',
      '3000L/5000L',
      'aquecimento camisa'
    ],
    steps: [
      'Informar ao time de Utilidades que será realizado pequeno aquecimento controlado para normalizar a temperatura.',
      'Abrir o dreno e o ar comprimido da camisa para esgotar água fria; fechar o ar e iniciar o aquecimento gradualmente.',
      'Interromper o aquecimento ao atingir o limite mínimo da faixa e monitorar a inércia térmica por 10 minutos.'
    ],
    safetyNote:
      'Parâmetro obrigatório: Evitar overshoot térmico durante o aquecimento manual em vasos de grande volume.',
    estimatedMinutes: 20,
    source: 'preconfigured',
    usageCount: 2,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-dpq-04b',
    code: 'DPQ-04B',
    title: 'Temperatura acima durante o cultivo (Linha 3000L/5000L)',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Biorreator 3000L/5000L',
    symptoms: [
      'DPQ-04B',
      'temperatura acima',
      'temperatura alta',
      'cultivo quente',
      'biorreator esquentou',
      'superaquecimento cultivo',
      'linha 3000L',
      'linha 5000L',
      '3000L/5000L',
      'torre de resfriamento'
    ],
    steps: [
      'Confirmar com o time de Utilidades se a torre de resfriamento e bombas de água gelada estão operando.',
      'Abrir primeiramente a válvula de retorno do resfriamento e, em seguida, abrir a válvula de entrada de resfriamento.',
      'Encerrar o resfriamento assim que o biorreator retornar à faixa alvo.'
    ],
    safetyNote:
      'Regra crítica: Abrir sempre o retorno ANTES da entrada para não sobrepressurizar a camisa do vaso.',
    estimatedMinutes: 15,
    source: 'preconfigured',
    usageCount: 5,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-dpq-05',
    code: 'DPQ-05',
    title: 'Queda de energia elétrica e queda do sistema de IHM',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'IHM / Sistema Elétrico',
    symptoms: [
      'DPQ-05',
      'queda de energia',
      'caiu energia',
      'faltou energia',
      'acabou a luz',
      'caiu sistema de ihm',
      'caiu ihm',
      'ihm fora do ar',
      'gerador',
      'compressor de ar biorreatores',
      'impelidor parado'
    ],
    steps: [
      'Confirmar com Utilidades se o compressor de ar estéril foi afetado. Se não foi, seguir para o passo 3.',
      'Se o compressor parou, pressurizar imediatamente todos os tanques em retenção, priorizando os vasos de 100L.',
      'Verificar entrada automática do gerador; após retorno de tensão, refazer login em todas as IHMs.',
      'Inspecionar fisicamente no visor/eixo se o impelidor dos tanques está girando (mesmo que a IHM indique ligado).',
      'Caso algum agitador permaneça parado, acionar Manutenção Elétrica imediatamente e registrar na passagem de turno.'
    ],
    safetyNote:
      'Regra crítica: Nunca assumir que a agitação voltou apenas pelo status de tela — validar rotação física.',
    estimatedMinutes: 20,
    source: 'preconfigured',
    usageCount: 6,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-pln-02',
    code: 'PLN-02',
    title: 'Horário limite de liberação de envase (atraso por D.O.)',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    equipment: 'Máquina de Envase / CIP',
    symptoms: [
      'PLN-02',
      'horário de liberação',
      'limite de envase',
      'atraso envase',
      'd.o.',
      'do mínima',
      'densidade óptica',
      'liberação do envase',
      'postergar envase'
    ],
    steps: [
      'Verificar quadro de operadores do próximo turno para continuidade segura do envase.',
      'Consultar Controle de Processos sobre o valor mínimo de Densidade Óptica (D.O.) para liberação.',
      'Definir em conjunto com Processos e Planejamento o novo horário ou postergação formal para o turno seguinte.'
    ],
    safetyNote:
      'Regra crítica: O envase jamais deve iniciar sem liberação formal de D.O. pelo Controle de Processos.',
    estimatedMinutes: 15,
    source: 'preconfigured',
    usageCount: 3,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-usi-01',
    code: 'CNC-01',
    title: 'Desalinhamento de torre ou variação dimensional após setup CNC',
    sectorId: 'sec-usinagem',
    sectorName: 'Usinagem CNC & Precisão',
    equipment: 'Torno CNC / Usinagem',
    symptoms: [
      'CNC-01',
      'POP-001',
      'desalinhamento torre',
      'variação dimensional',
      'setup torno cnc',
      'vibração ferramenta',
      'medida fora',
      'relógio comparador'
    ],
    steps: [
      'Acionar parada de ciclo, desligar avanço manual e travar porta antes de inspecionar o porta-ferramentas.',
      'Limpar assento da castanha e da torre com pincel e coletor magnético (proibido soprar cavacos com ar comprimido).',
      'Aferir alinhamento da torre com relógio comparador milesimal e recalibrar tool-setter.',
      'Usinar 1ª peça de validação e conferir cota crítica antes de liberar o lote.'
    ],
    safetyNote:
      'EPI e Segurança (POP-001): Proibido usar ar comprimido no barramento; acionar emergência antes de intervir na cabine.',
    estimatedMinutes: 12,
    source: 'pop_converted',
    sourcePopCode: 'POP-001',
    usageCount: 5,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  },
  {
    id: 'kb-seg-loto',
    code: 'LOTO-25',
    title: 'Intervenção mecânica/elétrica com bloqueio de energias perigosas (LOTO)',
    sectorId: 'sec-montagem',
    sectorName: 'Montagem & Solda Robotizada',
    equipment: 'Prensa Hidráulica / Estamparia',
    symptoms: [
      'LOTO-25',
      'POP-025',
      'bloqueio loto',
      'desenergização',
      'travar disjuntor',
      'cadeado de bloqueio',
      'energia residual',
      'válvula de alívio'
    ],
    steps: [
      'Identificar todas as fontes de energia do equipamento: elétrica, pneumática residual e acumuladores hidráulicos.',
      'Seccionar a chave principal e aplicar garra múltipla com cadeado individual nominal e etiqueta de identificação.',
      'Purgar a pressão residual abrindo a válvula de alívio até o manômetro indicar zero.',
      'Realizar o Teste de Energia Zero tentando acionar a botoeira local antes de iniciar a intervenção.'
    ],
    safetyNote:
      'Regra de Ouro NR-10/NR-12: Nenhum cadeado pode ser removido por terceiros. Sempre testar energia zero.',
    estimatedMinutes: 8,
    source: 'pop_converted',
    sourcePopCode: 'POP-025',
    usageCount: 8,
    createdAt: BASE_ISO,
    updatedAt: BASE_ISO
  }
];

export const INITIAL_ASSIST_INCIDENTS: AssistIncident[] = [
  {
    id: 'CH-2026-0001',
    reportedText: 'Alarme E-42 de sobrecorrente no inversor da esteira de saída após troca de formato',
    attachments: [],
    equipment: 'Máquina de Envase / CIP',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    operatorName: 'Marcos Vinicius',
    shift: '2º Turno (14h–22h)',
    status: 'pending',
    priority: 'alta',
    createdAt: '2026-10-14T16:20:00.000Z',
    updatedAt: '2026-10-14T16:20:00.000Z'
  },
  {
    id: 'CH-2026-0002',
    reportedText: 'Oscilação de leitura no transdutor óptico de espuma do vaso piloto B04 durante inoculação',
    attachments: [],
    equipment: 'Biorreator 100L/500L',
    sectorId: 'sec-biorreatores',
    sectorName: 'Fermentação & Biorreatores',
    operatorName: 'Patrícia Duarte',
    shift: '3º Turno (22h–06h)',
    status: 'escalated',
    priority: 'critica',
    escalatedManagerName: 'Lucas Bernardes',
    escalatedWhatsapp: '5511998765432',
    escalationNote: 'Sensor limpo externamente, porém alarme retorna a cada 10 minutos. Lote em acompanhamento.',
    escalatedAt: '2026-10-13T23:45:00.000Z',
    createdAt: '2026-10-13T23:30:00.000Z',
    updatedAt: '2026-10-13T23:45:00.000Z'
  },
  {
    id: 'CH-2026-0003',
    reportedText: 'Vibração acústica acima do padrão no cabeçote ao usinar lote de inox 316L acima de 2800 RPM',
    attachments: [],
    equipment: 'Torno CNC / Usinagem',
    sectorId: 'sec-usinagem',
    sectorName: 'Usinagem CNC & Precisão',
    operatorName: 'Felipe Alencar',
    shift: '1º Turno (06h–14h)',
    status: 'pending',
    priority: 'media',
    createdAt: '2026-10-12T10:15:00.000Z',
    updatedAt: '2026-10-12T10:15:00.000Z'
  },
  {
    id: 'CH-2026-0004',
    reportedText: 'Queda de pressão pneumática na garra da prensa durante ciclo contínuo',
    attachments: [],
    equipment: 'Prensa Hidráulica / Estamparia',
    sectorId: 'sec-estampagem',
    sectorName: 'Estamparia & Prensas',
    operatorName: 'Beatriz Lima',
    shift: '1º Turno (06h–14h)',
    status: 'learned',
    priority: 'alta',
    learnedKnowledgeId: 'kb-seg-loto',
    resolvedAt: '2026-10-10T14:10:00.000Z',
    createdAt: '2026-10-10T11:05:00.000Z',
    updatedAt: '2026-10-10T14:10:00.000Z'
  }
];
