export type TrainingType = 'NR' | 'POP';

export type TrainingValidityStatus = 'valid' | 'expiring' | 'expired' | 'missing';

export type DocumentFileType = 'pdf' | 'docx' | 'doc' | 'txt' | 'image';

export type DocumentCategory =
  | 'certificate'        // Certificado de Conclusão de Treinamento
  | 'procedure_pop'      // Documento oficial do Procedimento Operacional Padrão
  | 'norm_reference'     // Norma Técnica / Regulamentadora de Referência
  | 'attendance_sheet'   // Lista de Presença com assinaturas
  | 'medical_aso';       // ASO / Atestado de Saúde Ocupacional

export interface DocumentIndexedSection {
  pageNumber?: number;
  topicTitle: string; // Ex: "2. ETAPAS CRÍTICAS" ou "Seção Geral"
  text: string;
}

export interface DocumentAttachment {
  id: string;
  fileName: string;
  fileType: DocumentFileType;
  fileSize: string;
  uploadDate: string;
  category: DocumentCategory;
  content: string; // Texto integral extraído e indexado para o mecanismo de Deep Search
  associatedId?: string; // ID do registro de treinamento ou POP
  associatedName?: string; // Nome do colaborador ou do procedimento
  popCode?: string; // Código do POP/Norma (ex: POP-025, POP.PRB.010, NR-10)
  sector?: string; // Área / Setor fabril vinculado
  pageCount?: number; // Total de páginas extraídas (PDF)
  sections?: DocumentIndexedSection[]; // Índice estruturado por página e tópico do POP
  fileDataUrl?: string; // Arquivo original codificado para download/visualização real
}

export interface TrainingRecord {
  id: string;
  tenantId: string;
  type: TrainingType; // 'NR' ou 'POP'
  code: string; // ex: 'NR-10', 'NR-35', 'POP-001', 'POP-012'
  courseName: string;
  employeeName: string;
  employeeRole: string;
  department: string;
  completedDate: string;
  expiryDate: string;
  certificateCode: string;
  validityMonths: number;
  instructorOrEntity?: string;
  version?: string; // Para POPs: controle de versão (ex: 'v1.0', 'v2.2')
  attachments: DocumentAttachment[];
  notes?: string;
}

export interface RoleRequirement {
  role: string;
  department: string;
  requiredNRs: string[];
  requiredPOPs: string[];
}

export interface SearchMatchDetail {
  pageNumber?: number;
  topicTitle: string;
  snippet: string;
}

export interface SearchMatchResult {
  document: DocumentAttachment;
  snippet: string;
  matchCount: number;
  matchedDetails?: SearchMatchDetail[];
  trainingRecord?: TrainingRecord;
}
