export type AssistTab = 'chat' | 'pendencies' | 'knowledge' | 'field_access';

export type IncidentPriority = 'critica' | 'alta' | 'media';

export type IncidentStatus = 'pending' | 'escalated' | 'resolved' | 'learned';

export interface MediaAttachment {
  id: string;
  type: 'photo' | 'audio';
  dataUrl: string;
  mimeType: string;
  durationSec?: number;
  transcript?: string;
  createdAt: string;
}

export interface AssistKnowledgeEntry {
  id: string;
  code: string;
  title: string;
  sectorId?: string;
  sectorName: string;
  equipment: string;
  symptoms: string[];
  steps: string[];
  safetyNote?: string;
  estimatedMinutes: number;
  source: 'preconfigured' | 'learned' | 'pop_converted';
  sourcePopCode?: string;
  referencePhoto?: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssistMatchResult {
  entry: AssistKnowledgeEntry;
  score: number;
  matchedTerms: string[];
  exactCodeMatch: boolean;
}

export interface AssistIncident {
  id: string;
  reportedText: string;
  attachments: MediaAttachment[];
  equipment: string;
  sectorId?: string;
  sectorName: string;
  operatorName: string;
  shift: string;
  status: IncidentStatus;
  priority: IncidentPriority;
  matchedKnowledgeId?: string;
  escalatedManagerName?: string;
  escalatedEmail?: string;
  escalatedWhatsapp?: string;
  escalationNote?: string;
  escalatedAt?: string;
  resolvedAt?: string;
  learnedKnowledgeId?: string;
  createdAt: string;
  updatedAt: string;
}

export type AssistChatMessageKind =
  | 'operator_report'
  | 'bot_solution'
  | 'bot_pending'
  | 'bot_system';

export interface AssistChatMessage {
  id: string;
  sender: 'operator' | 'bot';
  kind: AssistChatMessageKind;
  text: string;
  equipment?: string;
  sectorId?: string;
  sectorName?: string;
  attachments?: MediaAttachment[];
  matches?: AssistMatchResult[];
  selectedMatchIndex?: number;
  checkedSteps?: number[];
  checkedStepsByEntryId?: Record<string, number[]>;
  incidentId?: string;
  resolvedViaBot?: boolean;
  escalatedViaBot?: boolean;
  timestamp: string;
}

export interface AssistSectorContact {
  sectorId: string;
  sectorName: string;
  managerName: string;
  whatsapp?: string;
  email?: string;
  radioChannel?: string;
}

export interface AssistConfig {
  fieldPin: string; // PIN simples para o celular/totem de chão de fábrica (ex: "2026")
  requirePinOnMobile: boolean;
  equipments: string[];
  sectorContacts: AssistSectorContact[];
  savedEmails: string[];
  savedWhatsapps: string[];
}

export interface EscalationConfirmationResult {
  incidentId: string;
  sectorName: string;
  managerName: string;
  equipment: string;
  priority: IncidentPriority;
  operatorName: string;
  shift: string;
  summaryText: string;
  note?: string;
  email?: string;
  whatsapp?: string;
  attachmentsCount: number;
}
