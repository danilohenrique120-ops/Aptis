/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProductRecipe, Batch, Preventative, DeviationLog, ScaleType } from '../types';
import { calculateProductionTimeline, assignStepOpNumbers } from '../utils/timeline';

export const INITIAL_RECIPES: ProductRecipe[] = [
  {
    id: 'rec-soja',
    name: 'SOJA (Inoculação Curta)',
    color: 'blue',
    yieldPerBatch: 5000,
    fermentationTimeHours: 72,
    cipSipTimeHours: 8,
    chargeDischargeTimeHours: 4,
    batchVolume: 5000,
    steps: [
      { id: 's1', scaleType: 'Erlenmeyer', durationHours: 24 },
      { id: 's2', scaleType: 'Balão', durationHours: 24 },
      { id: 's3', scaleType: '100L', durationHours: 48 },
      { id: 's4', scaleType: '500L', durationHours: 48 },
      { id: 's5', scaleType: '3000_5000L', durationHours: 72 },
      { id: 's6', scaleType: 'Envase', durationHours: 18 }
    ]
  },
  {
    id: 'rec-premier',
    name: 'PREMIER (Alta Densidade)',
    color: 'emerald',
    yieldPerBatch: 3000,
    fermentationTimeHours: 96,
    cipSipTimeHours: 12,
    chargeDischargeTimeHours: 6,
    batchVolume: 3000,
    steps: [
      { id: 'p1', scaleType: 'Erlenmeyer', durationHours: 32 },
      { id: 'p2', scaleType: 'Balão', durationHours: 24 },
      { id: 'p3', scaleType: '100L', durationHours: 36 },
      { id: 'p4', scaleType: '500L', durationHours: 48 },
      { id: 'p5', scaleType: '3000_5000L', durationHours: 96 },
      { id: 'p6', scaleType: 'Envase', durationHours: 24 }
    ]
  },
  {
    id: 'rec-milho',
    name: 'MILHO - POWER DRY',
    color: 'amber',
    yieldPerBatch: 4000,
    fermentationTimeHours: 48,
    cipSipTimeHours: 6,
    chargeDischargeTimeHours: 3,
    batchVolume: 4000,
    steps: [
      { id: 'm1', scaleType: 'Erlenmeyer', durationHours: 24 },
      { id: 'm2', scaleType: 'Balão', durationHours: 18 },
      { id: 'm3', scaleType: '100L', durationHours: 24 },
      { id: 'm4', scaleType: '500L', durationHours: 36 },
      { id: 'm5', scaleType: '3000_5000L', durationHours: 48 },
      { id: 'm6', scaleType: 'Envase', durationHours: 12 }
    ]
  }
];

export const INITIAL_PREVENTATIVES: Preventative[] = [
  {
    id: 'prev-1',
    assetId: 'B01',
    description: 'MANUTENÇÃO PREVENTIVA VÁLVULAS',
    startDateTime: '2026-06-03T08:00:00.000Z',
    endDateTime: '2026-06-05T18:00:00.000Z'
  },
  {
    id: 'prev-2',
    assetId: 'B12',
    description: 'PREVENTIVA CALIBRAÇÃO SENSORES',
    startDateTime: '2026-06-08T06:00:00.000Z',
    endDateTime: '2026-06-10T18:00:00.000Z'
  },
  {
    id: 'prev-3',
    assetId: 'erlen-r3',
    description: 'LIMPEZA E HIGIENIZAÇÃO ROTA',
    startDateTime: '2026-06-02T12:00:00.000Z',
    endDateTime: '2026-06-03T12:00:00.000Z'
  }
];

// Helper to pre-calculate batches so they have consistent allocations
export function getInitialBatches(): Batch[] {
  const batches: Batch[] = [];
  const defaultSetups: Record<ScaleType, number> = {
    'Erlenmeyer': 0,
    'Balão': 0,
    '100L': 4,
    '500L': 6,
    '3000_5000L': 8,
    'Envase': 4
  };

  // Batch 1: SOJA starting Week 23 (Monday, June 1, 2026)
  const batch1Id = 'batch-1';
  const recSoja = INITIAL_RECIPES[0];
  const steps1 = assignStepOpNumbers(
    calculateProductionTimeline(
      recSoja,
      '2026-06-01T08:00:00.000Z',
      0,
      [],
      INITIAL_PREVENTATIVES,
      {
        '0': 'erlen-r0',
        '1': 'balao-r1',
        '2': 'B02',
        '3': 'B06',
        '4': 'B11',
        '5': 'envase-m1'
      },
      batch1Id,
      defaultSetups,
      3
    ),
    'SOJ-1065697'
  );
  batches.push({
    id: batch1Id,
    lotNumber: 'SOJ-1065697',
    productId: recSoja.id,
    startDateTime: '2026-06-01T08:00:00.000Z',
    transferIntervalHours: 0,
    steps: steps1
  });

  // Batch 2: PREMIER starting June 3, 2026
  const batch2Id = 'batch-2';
  const recPremier = INITIAL_RECIPES[1];
  const steps2 = assignStepOpNumbers(
    calculateProductionTimeline(
      recPremier,
      '2026-06-03T12:00:00.000Z',
      2,
      batches,
      INITIAL_PREVENTATIVES,
      {},
      batch2Id,
      defaultSetups,
      3
    ),
    'PRM-1065698'
  );
  batches.push({
    id: batch2Id,
    lotNumber: 'PRM-1065698',
    productId: recPremier.id,
    startDateTime: '2026-06-03T12:00:00.000Z',
    transferIntervalHours: 2,
    steps: steps2
  });

  // Batch 3: MILHO - POWER DRY starting June 5, 2026
  const batch3Id = 'batch-3';
  const recMilho = INITIAL_RECIPES[2];
  const steps3 = assignStepOpNumbers(
    calculateProductionTimeline(
      recMilho,
      '2026-06-05T08:00:00.000Z',
      1,
      batches,
      INITIAL_PREVENTATIVES,
      {},
      batch3Id,
      defaultSetups,
      3
    ),
    'MLH-1065699'
  );
  batches.push({
    id: batch3Id,
    lotNumber: 'MLH-1065699',
    productId: recMilho.id,
    startDateTime: '2026-06-05T08:00:00.000Z',
    transferIntervalHours: 1,
    steps: steps3
  });

  // Batch 4: SOJA 2nd wave starting June 7, 2026
  const batch4Id = 'batch-4';
  const steps4 = assignStepOpNumbers(
    calculateProductionTimeline(
      recSoja,
      '2026-06-07T06:00:00.000Z',
      0,
      batches,
      INITIAL_PREVENTATIVES,
      {},
      batch4Id,
      defaultSetups,
      3
    ),
    'SOJ-1065700'
  );
  batches.push({
    id: batch4Id,
    lotNumber: 'SOJ-1065700',
    productId: recSoja.id,
    startDateTime: '2026-06-07T06:00:00.000Z',
    transferIntervalHours: 0,
    steps: steps4
  });

  return batches;
}

export const INITIAL_DEVIATIONS: DeviationLog[] = [
  {
    id: 'dev-1',
    timestamp: '2026-06-02T14:30:00.000Z',
    type: 'DELAY',
    lotNumber: 'SOJ-1065697',
    productId: 'rec-soja',
    productName: 'SOJA (Inoculação Curta)',
    stepScaleType: '100L',
    reason: 'Atraso de 2h na estabilização térmica de vapor CIP',
    category: 'Utilidades',
    notes: 'Caldeira secundária assumiu a linha sem perda de esterilidade.',
    details: 'Etapa 100L reprogramada com compensação automática nas janelas seguintes.'
  },
  {
    id: 'dev-2',
    timestamp: '2026-06-04T09:15:00.000Z',
    type: 'ROUTE_CHANGE',
    lotNumber: 'PRM-1065698',
    productId: 'rec-premier',
    productName: 'PREMIER (Alta Densidade)',
    stepScaleType: '500L',
    reason: 'Redirecionamento preventivo de vaso para inspeção de selo mecânico',
    category: 'Manutenção Preventiva',
    notes: 'Transferência redirecionada para vaso reserva higienizado.',
    details: 'Alocação atualizada sem impacto no volume final do lote.'
  },
  {
    id: 'dev-3',
    timestamp: '2026-06-06T19:40:00.000Z',
    type: 'DELAY',
    lotNumber: 'MLH-1065699',
    productId: 'rec-milho',
    productName: 'MILHO - POWER DRY',
    stepScaleType: 'Envase',
    reason: 'Aguardando liberação laboratorial de D.O. acima de 1,8',
    category: 'Qualidade Biológica',
    notes: 'Amostra validada pelo CQ às 21h10; envase liberado.',
    details: 'Retenção controlada de 1h30 registrada no histórico do lote.'
  }
];
