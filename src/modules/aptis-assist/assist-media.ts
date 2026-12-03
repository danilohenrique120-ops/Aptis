import { IncidentPriority } from './types';

export async function compressImageFile(
  file: File,
  maxDimension = 1024,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao converter áudio.'));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(blob);
  });
}

export function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '--:--';
  }
}

export function formatDateTimeShort(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit'
    })} · ${d.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    })}`;
  } catch {
    return iso;
  }
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function generateIncidentCode(existingCount: number): string {
  const year = new Date().getFullYear();
  const seq = String(existingCount + 1).padStart(4, '0');
  return `CH-${year}-${seq}`;
}

export function formatBrazilianPhone(raw: string): string {
  let digits = (raw || '').replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function normalizeWhatsAppDigits(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function isValidEmailAddress(raw: string): boolean {
  const cleaned = (raw || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
}

const PRIORITY_TEXT: Record<IncidentPriority, string> = {
  critica: 'CRÍTICA (Linha parada)',
  alta: 'ALTA (Perda de ritmo / Risco ao lote)',
  media: 'MÉDIA (Atenção no turno)'
};

export function buildEscalationReport(params: {
  incidentId: string;
  sectorName: string;
  managerName: string;
  equipment: string;
  priority: IncidentPriority;
  operatorName: string;
  shift: string;
  summaryText: string;
  note?: string;
  attachmentsCount?: number;
}): { subject: string; body: string } {
  const subject = `[Aptis Assist · ${params.incidentId}] Escalonamento ${PRIORITY_TEXT[params.priority]} — ${params.equipment}`;
  const lines = [
    `*ESCALONAMENTO — APTIS ASSIST*`,
    `Chamado: ${params.incidentId}`,
    `Urgência: ${PRIORITY_TEXT[params.priority]}`,
    `Setor: ${params.sectorName} (${params.managerName})`,
    `Equipamento: ${params.equipment}`,
    `Operador: ${params.operatorName} · ${params.shift}`,
    ``,
    `Relato da ocorrência:`,
    params.summaryText || 'Ocorrência registrada com mídia de campo (foto/áudio).'
  ];
  if (params.note?.trim()) {
    lines.push('', `Observação adicional:`, params.note.trim());
  }
  if (params.attachmentsCount && params.attachmentsCount > 0) {
    lines.push(
      '',
      `Evidências anexadas: ${params.attachmentsCount} arquivo(s) de foto/áudio disponíveis na fila de Pendências do Aptis Assist.`
    );
  }
  return { subject, body: lines.join('\n') };
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const intlDigits = normalizeWhatsAppDigits(phone);
  if (!intlDigits) return '';
  return `https://wa.me/${intlDigits}?text=${encodeURIComponent(message)}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  const cleanEmail = (email || '').trim().replace(/[\r\n\s]/g, '');
  if (!cleanEmail) return '';
  return `mailto:${cleanEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildOutlookWebUrl(email: string, subject: string, body: string): string {
  const cleanEmail = (email || '').trim().replace(/[\r\n\s]/g, '');
  if (!cleanEmail) return '';
  return `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(cleanEmail)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildGmailUrl(email: string, subject: string, body: string): string {
  const cleanEmail = (email || '').trim().replace(/[\r\n\s]/g, '');
  if (!cleanEmail) return '';
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(cleanEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
