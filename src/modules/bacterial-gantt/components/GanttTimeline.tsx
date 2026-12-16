'use client';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Batch, Preventative, ScaleType, Asset, getAssetsPool, normalizeAssetId, COLOR_OPTIONS, ProductRecipe, DeviationLog, ScheduledStep, PlanningErrorLog, FactoryScaleCounts } from '../types';
import {
  formatFullDate,
  formatShortDate,
  getWeekNumber,
  assignStepOpNumbers,
  getInoculationDateForAnchoredScale,
  calculateProductionTimeline,
  getBatchYield,
  getCompatibleAssetsForScale,
  getConclusiveStep,
  getEffectiveSetupHours,
  areScalesCompatible
} from '../utils/timeline';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calendar,
  AlertTriangle,
  Trash2,
  Sliders,
  Info,
  Eye,
  Edit3,
  Check,
  Sparkles,
  Clock,
  X,
  BarChart3,
  Search,
  Maximize2,
  Minimize2,
  Lock,
  Ban,
  Link2,
  Timer,
  ArrowLeftRight,
  Biohazard,
  MapPin,
  Layers,
  Activity,
  Hand
} from 'lucide-react';
import { getSafeStorage, setSafeStorage } from '../utils/storage';
import { useSequenciadorFeedback } from './PremiumFeedback';

export function isAssetMatch(targetAssetId: string, rowAssetId: string, envaseCount: number): boolean {
  if (!targetAssetId || !rowAssetId) return false;
  return normalizeAssetId(targetAssetId, envaseCount) === normalizeAssetId(rowAssetId, envaseCount);
}

interface GanttTimelineProps {
  batches: Batch[];
  preventatives: Preventative[];
  recipes: ProductRecipe[];
  onDeleteBatch: (id: string) => void;
  onDeletePreventative: (id: string) => void;
  onUpdateBatches: (updatedBatches: Batch[]) => void;
  onAddDeviationLog: (log: DeviationLog) => void;
  setupTimes: Record<ScaleType, number>;
  envaseLinesCount: number;
  scaleCounts?: FactoryScaleCounts;
  onUpdateScaleCount?: (scale: keyof FactoryScaleCounts, delta: number) => void;
  customAssets?: Asset[];
  deviations?: DeviationLog[];
  planningErrors?: PlanningErrorLog[];
  onDeleteCampaignBatches?: (productId: string | 'all', monthIndex: number | 'all') => void;
  focusDateRequest?: { dateIso: string; token: number } | null;
  customScaleLabels?: Record<ScaleType, string>;
  tintedGlass?: boolean;
}

function GanttTimeline({
  batches,
  preventatives,
  recipes,
  onDeleteBatch,
  onDeletePreventative,
  onUpdateBatches,
  onAddDeviationLog,
  setupTimes,
  envaseLinesCount,
  scaleCounts,
  customAssets,
  deviations = [],
  planningErrors = [],
  onDeleteCampaignBatches,
  focusDateRequest = null,
  customScaleLabels,
  tintedGlass = true
}: GanttTimelineProps) {
  const { notify, confirmAction } = useSequenciadorFeedback();

  // Fullscreen Control Room Mode
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Instant Rich Hover Card + Cascade Route Highlight state
  const [hoveredStepInfo, setHoveredStepInfo] = useState<{
    batch: Batch;
    step: ScheduledStep;
    stepIndex: number;
    recipe?: ProductRecipe;
    asset: Asset;
    setupHours: number;
    isConflict: boolean;
    clientX: number;
    clientY: number;
  } | null>(null);

  // Drag-to-Scroll (Horizontal Panning) refs & state
  const isDraggingCanvasRef = useRef<boolean>(false);
  const dragStartXRef = useRef<number>(0);
  const dragStartScrollLeftRef = useRef<number>(0);
  const didDragRef = useRef<boolean>(false);
  const [isGrabbing, setIsGrabbing] = useState<boolean>(false);

  const [visibleScales, setVisibleScales] = useState<Record<ScaleType, boolean>>(() => {
    const saved = getSafeStorage('pcp_gantt_visible_scales');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (e) {}
    }
    return {
      'Erlenmeyer': true,
      'Balão': true,
      '100L': true,
      '500L': true,
      '3000_5000L': true,
      'Envase': true
    };
  });

  useEffect(() => {
    setSafeStorage('pcp_gantt_visible_scales', JSON.stringify(visibleScales));
  }, [visibleScales]);

  const getScaleSortWeight = (scaleType: string, capacity?: number, name?: string): number => {
    const sLower = (scaleType || '').toLowerCase();
    const nLower = (name || '').toLowerCase();

    // 1. Inoculum Routes
    if (sLower.includes('erlenmeyer') || sLower.includes('erlen') || nLower.includes('erlen')) return 10;
    if (sLower.includes('balão') || sLower.includes('balao') || nLower.includes('balão')) return 20;

    // 2. Envase Packaging Lines (always last)
    if (sLower.includes('envase') || nLower.includes('envase')) return 999900;

    // 3. Exact Category Matches
    if (sLower === '100l' || sLower.includes('100l') || sLower.includes('100 l')) return 100;
    if (sLower.includes('200l') || sLower.includes('200 l') || sLower.includes('200') || nLower.includes('200l') || nLower.includes('200 l')) return 200;
    if (sLower === '500l' || sLower.includes('500l') || sLower.includes('500 l')) return 500;
    if (sLower === '3000_5000l' || sLower.includes('3000') || sLower.includes('5000') || sLower.includes('3k') || sLower.includes('5k')) return 5000;

    // 4. Capacity Fallback
    if (capacity && capacity > 0) return capacity;

    const matchNum = sLower.match(/(\d+)\s*l/i) || sLower.match(/(\d+)/);
    if (matchNum) {
      const num = parseInt(matchNum[1], 10);
      if (!isNaN(num) && num > 0) return num;
    }

    return 10000;
  };

  const rawAssets = customAssets || getAssetsPool(scaleCounts || envaseLinesCount);
  const fullAssetsList = React.useMemo(() => {
    return [...rawAssets].sort((a, b) => {
      const wA = getScaleSortWeight(a.scaleType, a.capacityLiters, a.name);
      const wB = getScaleSortWeight(b.scaleType, b.capacityLiters, b.name);
      if (wA !== wB) return wA - wB;
      return a.name.localeCompare(b.name, undefined, { numeric: true });
    });
  }, [rawAssets]);

  const assetsList = fullAssetsList.filter(asset => visibleScales[asset.scaleType] !== false);

  const [activeYear, setActiveYear] = useState<number>(() => {
    const saved = getSafeStorage('pcp_gantt_active_year');
    if (saved !== null) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 2020 && parsed <= 2035) return parsed;
    }
    return new Date().getFullYear();
  });

  useEffect(() => {
    setSafeStorage('pcp_gantt_active_year', String(activeYear));
  }, [activeYear]);

  const [activeMonth, setActiveMonth] = useState<number | null>(() => {
    const saved = getSafeStorage('pcp_gantt_active_month');
    if (saved !== null) {
      if (saved === 'all') return null;
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 0 && parsed <= 11) return parsed;
    }
    return new Date().getMonth();
  });

  useEffect(() => {
    if (activeMonth === null) {
      setSafeStorage('pcp_gantt_active_month', 'all');
    } else {
      setSafeStorage('pcp_gantt_active_month', String(activeMonth));
    }
  }, [activeMonth]);

  const [showCropSeasonsModal, setShowCropSeasonsModal] = useState<boolean>(false);

  // Available years dynamically derived from batches + default range 2024 to 2028
  const availableYears = Array.from(new Set([
    2024, 2025, 2026, 2027, 2028,
    ...batches.map(b => {
      const d = new Date(b.startDateTime);
      return isNaN(d.getTime()) ? null : d.getFullYear();
    }).filter((y): y is number => y !== null)
  ])).sort((a, b) => a - b);

  const [viewMode, setViewMode] = useState<'days' | 'weeks'>('days');
  const [now, setNow] = useState<Date>(new Date());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(new Date());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const isJumpingToSearchRef = useRef<boolean>(false);
  const isJumpingToTodayRef = useRef<boolean>(false);
  const isInitialMountRef = useRef<boolean>(false);

  // Automatically focus on current day/time (AGORA) upon initial mount unless a campaign jump request is present
  useEffect(() => {
    if (!isInitialMountRef.current) {
      isInitialMountRef.current = true;
      if (!focusDateRequest) {
        isJumpingToTodayRef.current = true;
        const today = new Date();
        setActiveYear(today.getFullYear());
        setActiveMonth(today.getMonth());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Respond to external campaign/batch focus requests from planner or BatchForm
  useEffect(() => {
    if (!focusDateRequest?.dateIso) return;
    const target = new Date(focusDateRequest.dateIso);
    if (isNaN(target.getTime())) return;

    isJumpingToSearchRef.current = true;
    setActiveYear(target.getFullYear());
    setActiveMonth(target.getMonth());
    setTimeout(() => {
      scrollToDate(target, 'smooth');
      setTimeout(() => {
        isJumpingToSearchRef.current = false;
      }, 450);
    }, 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusDateRequest?.token]);

  // Month names in Portuguese for filtering
  const MONTHS_PT = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  // Helper to calculate active batches and preventatives per month of activeYear
  const getMonthlyStats = (monthIdx: number) => {
    const startOfMonth = new Date(activeYear, monthIdx, 1, 0, 0, 0);
    const endOfMonth = new Date(activeYear, monthIdx + 1, 0, 23, 59, 59, 999);

    const batchesInMonth = batches.filter(b => {
      return b.steps.some(st => {
        const s = new Date(st.startDateTime).getTime();
        const e = new Date(st.endDateTime).getTime();
        return s <= endOfMonth.getTime() && e >= startOfMonth.getTime();
      });
    });

    const prevInMonth = preventatives.filter(p => {
      const s = new Date(p.startDateTime).getTime();
      const e = new Date(p.endDateTime).getTime();
      return s <= endOfMonth.getTime() && e >= startOfMonth.getTime();
    });

    return {
      batchesCount: batchesInMonth.length,
      prevCount: prevInMonth.length
    };
  };

  const handleSelectMonth = (monthIdx: number) => {
    setActiveMonth(monthIdx);
    scrollToDate(new Date(activeYear, monthIdx, 1), 'smooth');
  };

  const handleSelectYear = (yearVal: number) => {
    setActiveYear(yearVal);
    const targetMonth = activeMonth !== null ? activeMonth : 0;
    scrollToDate(new Date(yearVal, targetMonth, 1), 'smooth');
  };

  const handleSwitchViewMode = (mode: 'days' | 'weeks') => {
    setViewMode(mode);
    if (mode === 'days') {
      setZoomLevel(120); // standard spacing
    } else {
      setZoomLevel(50); // zoomed out spacing for weeks
    }
  };

  const [selectedBlock, setSelectedBlock] = useState<{
    type: 'batch-step' | 'preventative';
    batch?: Batch;
    product?: ProductRecipe;
    stepIndex?: number;
    preventative?: Preventative;
    asset?: Asset;
  } | null>(null);

  const [quickScheduleData, setQuickScheduleData] = useState<{
    asset: Asset;
    clickedDate: Date;
    recipeId: string;
    anchorMode: 'clicked_asset' | 'inoculation' | 'envase';
    opNumber: string;
    customStartStr?: string;
  } | null>(null);

  const [zoomLevel, setZoomLevel] = useState<number>(120); // Width of 1 day in pixels

  // Search state & index for Excel-like batch finder (with debounced fast input buffer)
  const [searchInput, setSearchInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentMatchIndex, setCurrentMatchIndex] = useState<number>(0);
  const [highlightedBatchId, setHighlightedBatchId] = useState<string | null>(null);
  const [highlightedStepIndex, setHighlightedStepIndex] = useState<number | null>(null);

  // Debounce search input to avoid laggy renders while typing fast
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // State variables for Deviation / Interventions
  const [deviationMode, setDeviationMode] = useState<'none' | 'delay' | 'route-swap' | 'contamination'>('none');
  const [deviationReason, setDeviationReason] = useState<string>('');
  const [deviationNotes, setDeviationNotes] = useState<string>('');

  const [delayInputStart, setDelayInputStart] = useState<string>('');
  const [delayHoursSecas, setDelayHoursSecas] = useState<number>(0);
  const [swapAssetId, setSwapAssetId] = useState<string>('');

  const [isEditingLotNumber, setIsEditingLotNumber] = useState<boolean>(false);
  const [editedLotNumber, setEditedLotNumber] = useState<string>('');

  // Date formatting helpers for datetimes
  function formatToDateTimeInput(d: Date): string {
    const tzOffset = d.getTimezoneOffset() * 60000;
    const localISOTime = (new Date(d.getTime() - tzOffset)).toISOString().slice(0, 16);
    return localISOTime;
  }

  // Effect to reset deviation modal states on block change
  useEffect(() => {
    if (selectedBlock && selectedBlock.type === 'batch-step' && selectedBlock.batch && selectedBlock.stepIndex !== undefined) {
      const step = selectedBlock.batch.steps[selectedBlock.stepIndex];
      setDeviationMode('none');
      setDeviationReason('');
      setDeviationNotes('');
      setSwapAssetId(normalizeAssetId(step.assetId, envaseLinesCount));
      setDelayInputStart(formatToDateTimeInput(new Date(step.startDateTime)));
      setDelayHoursSecas(0);
      setEditedLotNumber(selectedBlock.batch.lotNumber);
      setIsEditingLotNumber(false);
    } else {
      setDeviationMode('none');
      setDeviationReason('');
      setDeviationNotes('');
      setIsEditingLotNumber(false);
    }
  }, [selectedBlock, envaseLinesCount]);

  const handleSaveLotNumber = () => {
    if (!selectedBlock?.batch || !editedLotNumber.trim()) return;

    const newLotNumber = editedLotNumber.trim();
    const updatedSteps = assignStepOpNumbers(selectedBlock.batch.steps, newLotNumber);

    const updatedBatch: Batch = {
      ...selectedBlock.batch,
      lotNumber: newLotNumber,
      steps: updatedSteps
    };

    const updatedBatchesList = batches.map(b => b.id === updatedBatch.id ? updatedBatch : b);
    onUpdateBatches(updatedBatchesList);

    setSelectedBlock(prev => prev ? {
      ...prev,
      batch: updatedBatch
    } : null);

    setIsEditingLotNumber(false);
  };

  // Asset occupancy checker taking setup/cleanup and other batches into account
  const isAssetBusy = (assetId: string, startStr: string, endStr: string, ignoreBatchId: string, scaleType: ScaleType) => {
    const s = new Date(startStr).getTime();
    const e = new Date(endStr).getTime();
    const setupHrs = getEffectiveSetupHours(setupTimes, scaleType);
    const eSetup = e + setupHrs * 60 * 60 * 1000;

    const overlapBatch = batches.some(b => {
      if (b.id === ignoreBatchId) return false;
      return b.steps.some((st, stIdx) => {
        if (b.isContaminated && stIdx === b.contaminatedStepIndex) return false;
        if (normalizeAssetId(st.assetId, envaseLinesCount) !== assetId) return false;
        const s2 = new Date(st.startDateTime).getTime();
        const e2 = new Date(st.endDateTime).getTime();
        const setup2 = getEffectiveSetupHours(setupTimes, st.scaleType);
        const e2Setup = e2 + setup2 * 60 * 60 * 1000;
        return s < e2Setup && s2 < eSetup;
      });
    });

    const overlapPrev = preventatives.some(p => {
      if (normalizeAssetId(p.assetId, envaseLinesCount) !== assetId) return false;
      const pStart = new Date(p.startDateTime).getTime();
      const pEnd = new Date(p.endDateTime).getTime();
      return s < pEnd && pStart < eSetup;
    });

    return overlapBatch || overlapPrev;
  };

  // Execution Handlers
  const handleApplyContamination = () => {
    if (!selectedBlock || !selectedBlock.batch || selectedBlock.stepIndex === undefined || !deviationReason) return;
    if (!deviationNotes.trim()) {
      notify('Por favor, insira as observações técnicas sobre a contaminação.', 'warning', 'Observação obrigatória');
      return;
    }

    const batch = selectedBlock.batch;
    const stepIndex = selectedBlock.stepIndex;
    const step = batch.steps[stepIndex];
    const recipe = recipes.find(r => r.id === batch.productId);

    const newLog: DeviationLog = {
      id: `dev-${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: 'CONTAMINATION',
      lotNumber: batch.lotNumber,
      productId: batch.productId,
      productName: recipe?.name || 'Produto Desconhecido',
      stepScaleType: step.scaleType,
      reason: deviationReason,
      category: deviationReason,
      notes: deviationNotes,
      details: `BLOQUEIO POR CONTAMINAÇÃO: Lote congelado no estágio ${step.scaleType} (${selectedBlock.asset?.name}). Estágios subsequentes cancelados e liberados.`
    };

    const updatedBatches = batches.map(b => {
      if (b.id !== batch.id) return b;
      return {
        ...b,
        isContaminated: true,
        contaminatedStepIndex: stepIndex,
        contaminationReason: deviationReason,
        contaminationNotes: deviationNotes,
        steps: b.steps.slice(0, stepIndex + 1)
      };
    });

    onUpdateBatches(updatedBatches);
    onAddDeviationLog(newLog);
    setSelectedBlock(null);
    notify(`Contaminação declarada para o lote ${batch.lotNumber}. Os reatores posteriores foram liberados.`, 'warning', 'Contaminação registrada');
  };

  const handleApplyDelay = () => {
    if (!selectedBlock || !selectedBlock.batch || selectedBlock.stepIndex === undefined || !deviationReason) return;
    if (!deviationNotes.trim()) {
      notify('Por favor, insira as notas explicativas sobre o atraso.', 'warning', 'Justificativa obrigatória');
      return;
    }

    const batch = selectedBlock.batch;
    const stepIdx = selectedBlock.stepIndex;
    const step = batch.steps[stepIdx];
    const recipe = recipes.find(r => r.id === batch.productId);

    const originalStart = new Date(step.startDateTime);
    const newStart = new Date(delayInputStart);
    
    const diffMs = newStart.getTime() - originalStart.getTime();
    if (diffMs === 0) {
      notify('Nenhuma alteração de horário foi informada.', 'info', 'Sem deslocamento');
      return;
    }

    const diffHours = diffMs / (1000 * 60 * 60);

    const newLog: DeviationLog = {
      id: `dev-${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: 'DELAY',
      lotNumber: batch.lotNumber,
      productId: batch.productId,
      productName: recipe?.name || 'Produto Desconhecido',
      stepScaleType: step.scaleType,
      reason: deviationReason,
      category: deviationReason,
      notes: deviationNotes,
      details: `AJUSTE DE HORÁRIO: Etapa ${step.scaleType} atrasada/deslocada em ${diffHours.toFixed(1)}h. Efeito cascata aplicado a partir de ${formatFullDate(step.startDateTime)}.`
    };

    const updatedBatches = batches.map(b => {
      if (b.id !== batch.id) return b;
      const updatedSteps = b.steps.map((st, i) => {
        if (i < stepIdx) return st;
        const sTime = new Date(st.startDateTime).getTime() + diffMs;
        const eTime = new Date(st.endDateTime).getTime() + diffMs;
        return {
          ...st,
          startDateTime: new Date(sTime).toISOString(),
          endDateTime: new Date(eTime).toISOString()
        };
      });
      return {
        ...b,
        startDateTime: stepIdx === 0 && updatedSteps[0] ? updatedSteps[0].startDateTime : b.startDateTime,
        steps: updatedSteps
      };
    });

    onUpdateBatches(updatedBatches);
    onAddDeviationLog(newLog);
    setSelectedBlock(null);
    notify(`Horário recalibrado para o lote ${batch.lotNumber} com efeito cascata de ${diffHours >= 0 ? '+' : ''}${diffHours.toFixed(1)}h.`, 'success', 'Cascata recalibrada');
  };

  const handleApplyRouteSwap = () => {
    if (!selectedBlock || !selectedBlock.batch || selectedBlock.stepIndex === undefined || !deviationReason || !swapAssetId) return;
    if (!deviationNotes.trim()) {
      notify('Por favor, insira as observações sobre a alteração de rota.', 'warning', 'Justificativa obrigatória');
      return;
    }

    const batch = selectedBlock.batch;
    const stepIdx = selectedBlock.stepIndex;
    const step = batch.steps[stepIdx];
    const recipe = recipes.find(r => r.id === batch.productId);

    const currentAssetId = normalizeAssetId(step.assetId, envaseLinesCount);
    if (currentAssetId === swapAssetId) {
      notify('Selecione um equipamento diferente do atual para realizar a troca.', 'info', 'Mesmo equipamento');
      return;
    }

    const targetAsset = fullAssetsList.find(a => a.id === swapAssetId);

    const newLog: DeviationLog = {
      id: `dev-${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: 'ROUTE_CHANGE',
      lotNumber: batch.lotNumber,
      productId: batch.productId,
      productName: recipe?.name || 'Produto Desconhecido',
      stepScaleType: step.scaleType,
      reason: deviationReason,
      category: deviationReason,
      notes: deviationNotes,
      details: `MUDANÇA DE ROTA: Equipamento alterado de ${selectedBlock.asset?.name} para ${targetAsset?.name || swapAssetId} para a etapa ${step.scaleType}.`
    };

    const updatedBatches = batches.map(b => {
      if (b.id !== batch.id) return b;
      const updatedSteps = b.steps.map((st, i) => {
        if (i !== stepIdx) return st;
        return {
          ...st,
          assetId: swapAssetId
        };
      });
      return { ...b, steps: updatedSteps };
    });

    onUpdateBatches(updatedBatches);
    onAddDeviationLog(newLog);
    setSelectedBlock(null);
    notify(`Troca de equipamento concluída para ${targetAsset?.name || swapAssetId} no estágio ${step.scaleType}.`, 'success', 'Rota atualizada');
  };

  // Scrolling reference
  const timelineContentRef = useRef<HTMLDivElement>(null);

  // Core dimensions
  const dayWidth = zoomLevel; 
  const hourWidth = dayWidth / 24;

  // Dynamically scope timeline range: if a month is active, render only that month (~30 days), reducing DOM nodes by 90%!
  const { timelineStart, timelineEnd, totalDays } = React.useMemo(() => {
    if (activeMonth !== null) {
      const start = new Date(activeYear, activeMonth, 1, 0, 0, 0);
      const end = new Date(activeYear, activeMonth + 1, 0, 23, 59, 59);
      const daysCount = new Date(activeYear, activeMonth + 1, 0).getDate();
      return { timelineStart: start, timelineEnd: end, totalDays: daysCount };
    } else {
      const start = new Date(`${activeYear}-01-01T00:00:00`);
      const end = new Date(`${activeYear}-12-31T23:59:59`);
      const isLeapYear = (activeYear % 4 === 0 && activeYear % 100 !== 0) || (activeYear % 400 === 0);
      return { timelineStart: start, timelineEnd: end, totalDays: isLeapYear ? 366 : 365 };
    }
  }, [activeYear, activeMonth]);

  // Memoize days array and weeks map for ultra-fast rendering
  const { daysArray, weeksMap } = React.useMemo<{
    daysArray: Date[];
    weeksMap: Record<string, { weekNum: number; days: Date[] }>;
  }>(() => {
    const days: Date[] = [];
    const tStart = new Date(timelineStart);
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(tStart);
      d.setDate(tStart.getDate() + i);
      days.push(d);
    }

    const wMap: Record<string, { weekNum: number; days: Date[] }> = {};
    days.forEach(day => {
      const { week, year } = getWeekNumber(day);
      const key = `W${week}-${year}`;
      if (!wMap[key]) {
        wMap[key] = { weekNum: week, days: [] };
      }
      wMap[key].days.push(day);
    });

    return { daysArray: days, weeksMap: wMap };
  }, [timelineStart, totalDays]);

  const scrollToDate = (date: Date, behavior: ScrollBehavior = 'smooth') => {
    if (timelineContentRef.current) {
      const diffTime = date.getTime() - timelineStart.getTime();
      const diffDays = diffTime / (1000 * 60 * 60 * 24);
      const containerWidth = timelineContentRef.current.clientWidth || 800;
      const scrollLeft = (diffDays * dayWidth) - (containerWidth / 2) + (dayWidth / 2);
      timelineContentRef.current.scrollTo({ left: Math.max(0, scrollLeft), behavior });
    }
  };

  // Single, unified scroll controller: triggers whenever timeline scope (timelineStart) or zoomLevel changes
  useEffect(() => {
    if (isJumpingToSearchRef.current) return;

    const today = new Date();
    const isTodayInActiveMonth = (activeYear === today.getFullYear() && (activeMonth === null || activeMonth === today.getMonth()));
    const shouldScrollToToday = isJumpingToTodayRef.current || isTodayInActiveMonth;

    if (isJumpingToTodayRef.current) {
      isJumpingToTodayRef.current = false;
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (shouldScrollToToday) {
          scrollToDate(today, 'smooth');
        } else {
          const targetMonth = activeMonth !== null ? activeMonth : 0;
          scrollToDate(new Date(activeYear, targetMonth, 1), 'auto');
        }
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timelineStart, zoomLevel]);

  // Optimized scroll handler (runs without re-rendering during active month view)
  const handleScroll = () => {
    if (activeMonth !== null) return; // Month is locked, no re-render needed during scroll
    if (timelineContentRef.current) {
      const scrollLeft = timelineContentRef.current.scrollLeft;
      const scrollDays = scrollLeft / dayWidth;
      const currentDate = new Date(timelineStart.getTime() + scrollDays * 24 * 60 * 60 * 1000);
      const currentMonth = currentDate.getMonth();
      if (activeMonth !== currentMonth) {
        setActiveMonth(currentMonth);
      }
    }
  };

  // Time navigation via scrolling
  const navigateTimeline = (direction: 'next' | 'prev') => {
    if (timelineContentRef.current) {
      const scrollAmount = direction === 'next' ? 7 * dayWidth : -7 * dayWidth;
      timelineContentRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleScrollToToday = () => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    isJumpingToSearchRef.current = false;
    isJumpingToTodayRef.current = true;

    if (activeYear !== currentYear || activeMonth !== currentMonth) {
      setActiveYear(currentYear);
      setActiveMonth(currentMonth);
    } else {
      scrollToDate(today, 'smooth');
    }
  };

  // Search matching logic across OPs, Lot numbers, Product names, Batch IDs, and Notes
  const searchResults = React.useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();

    const results: {
      batch: Batch;
      stepIndex: number;
      step: ScheduledStep;
      recipeName: string;
    }[] = [];

    batches.forEach(b => {
      const recipe = recipes.find(r => r.id === b.productId);
      const recipeName = recipe?.name || '';
      const lotStr = (b.lotNumber || '').toLowerCase();
      const idStr = (b.id || '').toLowerCase();
      const prodStr = recipeName.toLowerCase();
      const notesStr = (b.contaminationNotes || '').toLowerCase();
      const reasonStr = (b.contaminationReason || '').toLowerCase();

      b.steps.forEach((st, sIdx) => {
        const opStr = (st.opNumber || '').toLowerCase();
        const normAssetId = normalizeAssetId(st.assetId, envaseLinesCount);
        const assetObj = fullAssetsList.find(a => normalizeAssetId(a.id, envaseLinesCount) === normAssetId);
        const assetStr = (assetObj?.name || st.assetId || '').toLowerCase();
        const scaleStr = (st.scaleType || '').toLowerCase();

        if (
          lotStr.includes(q) ||
          opStr.includes(q) ||
          idStr.includes(q) ||
          prodStr.includes(q) ||
          notesStr.includes(q) ||
          reasonStr.includes(q) ||
          assetStr.includes(q) ||
          scaleStr.includes(q)
        ) {
          results.push({
            batch: b,
            stepIndex: sIdx,
            step: st,
            recipeName
          });
        }
      });
    });

    return results;
  }, [searchQuery, batches, recipes, fullAssetsList, envaseLinesCount]);

  const [showSearchDropdown, setShowSearchDropdown] = useState<boolean>(false);

  const handleJumpToMatch = (index: number) => {
    if (searchResults.length === 0) return;
    const matchIndex = (index + searchResults.length) % searchResults.length;
    setCurrentMatchIndex(matchIndex);

    const match = searchResults[matchIndex];
    if (!match) return;

    isJumpingToSearchRef.current = true;

    // Ensure scale row is visible if currently hidden
    const matchedAssetScale = fullAssetsList.find(
      a => normalizeAssetId(a.id, envaseLinesCount) === normalizeAssetId(match.step.assetId, envaseLinesCount)
    )?.scaleType || match.step.scaleType;

    if (visibleScales[matchedAssetScale] === false) {
      setVisibleScales(prev => ({ ...prev, [matchedAssetScale]: true }));
    }

    const stepDate = new Date(match.step.startDateTime);

    // Switch year if step is in a different year
    if (stepDate.getFullYear() !== activeYear) {
      setActiveYear(stepDate.getFullYear());
    }

    // Switch month if step is in a different month
    if (activeMonth !== stepDate.getMonth()) {
      setActiveMonth(stepDate.getMonth());
    }

    // Set pulse highlight
    setHighlightedBatchId(match.batch.id);
    setHighlightedStepIndex(match.stepIndex);

    // Scroll directly to element and timestamp
    setTimeout(() => {
      scrollToDate(stepDate, 'smooth');

      const stepBtnId = `gantt-step-block-${match.batch.id}-${match.stepIndex}`;
      const stepEl = document.getElementById(stepBtnId);
      if (stepEl) {
        stepEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      } else {
        const normAssetId = normalizeAssetId(match.step.assetId, envaseLinesCount);
        const rowEl = document.getElementById(`gantt-asset-row-${normAssetId}`);
        if (rowEl) {
          rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }

      setTimeout(() => {
        isJumpingToSearchRef.current = false;
      }, 600);
    }, 200);
  };

  useEffect(() => {
    if (searchQuery.trim()) {
      setCurrentMatchIndex(0);
      setShowSearchDropdown(true);
      if (searchResults.length > 0) {
        handleJumpToMatch(0);
      } else {
        setHighlightedBatchId(null);
        setHighlightedStepIndex(null);
      }
    } else {
      setShowSearchDropdown(false);
      setHighlightedBatchId(null);
      setHighlightedStepIndex(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  // Determine if today's date context is visible
  const isTodayVisible = now >= timelineStart && now <= timelineEnd;
  
  // Calculate today line horizontal position
  let todayLinePos = 0;
  if (isTodayVisible) {
    const diffHours = (now.getTime() - timelineStart.getTime()) / (1000 * 60 * 60);
    todayLinePos = diffHours * hourWidth;
  }

  // Calculate conflicts/collisions list caused by delay adjustments or manual scheduling (Memoized)
  const conflictingStepsList = React.useMemo(() => {
    const list: { batch: Batch; step: ScheduledStep; assetName: string; index: number }[] = [];
    batches.forEach(b => {
      b.steps.forEach((st, sIdx) => {
        if (b.isContaminated && sIdx === b.contaminatedStepIndex) return; // ignore contamination freeze

        const normAssetId = normalizeAssetId(st.assetId, envaseLinesCount);
        const asset = fullAssetsList.find(a => a.id === normAssetId);
        const stepSetup = getEffectiveSetupHours(setupTimes, st.scaleType);
        const s1 = new Date(st.startDateTime).getTime();
        const e1 = new Date(st.endDateTime).getTime();
        const e1Setup = e1 + stepSetup * 60 * 60 * 1000;

        const hasPrevOverlap = preventatives.some(p => 
          normalizeAssetId(p.assetId, envaseLinesCount) === normAssetId && 
          s1 < new Date(p.endDateTime).getTime() && 
          new Date(p.startDateTime).getTime() < e1Setup
        );

        const hasBatchOverlap = batches.some(ob => 
          ob.id !== b.id && 
          ob.steps.some((ost, ostIdx) => {
            if (ob.isContaminated && ostIdx === ob.contaminatedStepIndex) return false;
            if (normalizeAssetId(ost.assetId, envaseLinesCount) !== normAssetId) return false;
            const s2 = new Date(ost.startDateTime).getTime();
            const e2 = new Date(ost.endDateTime).getTime();
            const setup2 = getEffectiveSetupHours(setupTimes, ost.scaleType);
            const e2Setup = e2 + setup2 * 60 * 60 * 1000;
            return s1 < e2Setup && s2 < e1Setup;
          })
        );

        if (hasPrevOverlap || hasBatchOverlap) {
          list.push({
            batch: b,
            step: st,
            assetName: asset?.name || normAssetId,
            index: sIdx
          });
        }
      });
    });
    return list;
  }, [batches, preventatives, setupTimes, envaseLinesCount, fullAssetsList]);

  const [dismissedCollisionKey, setDismissedCollisionKey] = useState<string>('');
  const collisionSignature = React.useMemo(
    () => conflictingStepsList.map(c => `${c.batch.id}-${c.index}-${c.step.assetId}-${c.step.startDateTime}`).join('|'),
    [conflictingStepsList]
  );

  // Dynamic suggestions for deviation reasons
  const delaySuggestions = Array.from(new Set([
    'Mecânico',
    'Biológico',
    'Operacional',
    'Ajuste de Horário',
    'Atraso na liberação de laudo',
    'Manutenção corretiva',
    'Setup prolongado',
    'Mecânico (Falha Compressor/Agitador)',
    'Biológico (Mutação/Contaminação)',
    'Operacional (Falta Operador/Equipe)',
    ...deviations
      .filter(d => d.type === 'DELAY')
      .map(d => d.reason)
  ])).filter(Boolean);

  const swapSuggestions = Array.from(new Set([
    'Biológico',
    'Mecânico',
    'Operacional',
    'Biológico (Parâmetro fora do padrão)',
    'Mecânico (Vazamento/Sensor quebrado)',
    'Operacional (Logística do galpão/CIP)',
    'Troca de reator por CIP prolongado',
    'Reator indisponível',
    'Gargalo físico',
    ...deviations
      .filter(d => d.type === 'ROUTE_CHANGE')
      .map(d => d.reason)
  ])).filter(Boolean);

  const contaminationSuggestions = Array.from(new Set([
    'Biológico',
    'Mecânico',
    'Operacional',
    'Biológico (Fagos / Bactéria Competidora)',
    'Mecânico (Filtro HEPA quebrado / Vedação)',
    'Operacional (Falha de esterilização / Inoculadores)',
    'Contaminação por fagos',
    'Falha no filtro HEPA',
    'Falha operacional de inoculação',
    ...deviations
      .filter(d => d.type === 'CONTAMINATION')
      .map(d => d.reason)
  ])).filter(Boolean);

  // Month names helper for displaying month label in the summary card
  const MONTHS_LABEL_PT = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
  ];
  const activeMonthLabel = activeMonth !== null ? MONTHS_LABEL_PT[activeMonth] : null;

  // Compute per-product planned and unfeasible volume statistics (Memoized for high performance)
  const productVolumeSummary = React.useMemo(() => {
    return recipes.map(recipe => {
      const allProductBatches = batches.filter(b => b.productId === recipe.id);
      
      // Filter valid (non-contaminated) batches belonging to activeYear
      const yearBatches = allProductBatches.filter(b => {
        if (b.isContaminated) return false;
        const mainStep = getConclusiveStep(b, recipe);
        if (!mainStep) return false;
        const d = new Date(mainStep.startDateTime);
        return d.getFullYear() === activeYear;
      });

      const totalAccumulatedBatchesCount = yearBatches.length;
      const totalAccumulatedVolumeLiters = yearBatches.reduce((acc, b) => acc + getBatchYield(b, recipe, customAssets || envaseLinesCount), 0);

      // Valid batches whose conclusive step falls in the currently active month of activeYear
      const monthBatches = activeMonth !== null
        ? yearBatches.filter(b => {
            const endStep = getConclusiveStep(b, recipe);
            if (!endStep) return false;
            const d = new Date(endStep.startDateTime);
            return d.getMonth() === activeMonth;
          })
        : yearBatches;

      const monthBatchesCount = monthBatches.length;
      const monthVolumeLiters = monthBatches.reduce((acc, b) => acc + getBatchYield(b, recipe, customAssets || envaseLinesCount), 0);

      const anyBatchesInYear = allProductBatches.some(b => {
        const s = b.steps[0];
        return s && new Date(s.startDateTime).getFullYear() === activeYear;
      });

      const productErrors = (planningErrors || []).filter(e => e.productId === recipe.id || e.productName === recipe.name);
      const unfeasibleErrorCount = productErrors.filter(e => !e.canBypass).length;
      const unfeasibleVolumeLiters = unfeasibleErrorCount * recipe.yieldPerBatch;

      return {
        recipe,
        totalAccumulatedBatchesCount,
        totalAccumulatedVolumeLiters,
        monthBatchesCount,
        monthVolumeLiters,
        unfeasibleErrorCount,
        unfeasibleVolumeLiters,
        hasActivity: totalAccumulatedBatchesCount > 0 || anyBatchesInYear || unfeasibleErrorCount > 0
      };
    }).filter(item => item.hasActivity || batches.length === 0);
  }, [recipes, batches, activeYear, activeMonth, customAssets, envaseLinesCount, planningErrors]);

  const totalAccumulatedVolumeAll = productVolumeSummary.reduce((sum, p) => sum + p.totalAccumulatedVolumeLiters, 0);
  const totalMonthVolumeAll = productVolumeSummary.reduce((sum, p) => sum + p.monthVolumeLiters, 0);
  const totalUnfeasibleVolumeAll = productVolumeSummary.reduce((sum, p) => sum + p.unfeasibleVolumeLiters, 0);

  // Escape key exits Fullscreen Control Room Mode when no modal is open
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selectedBlock && !quickScheduleData && !showCropSeasonsModal) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, selectedBlock, quickScheduleData, showCropSeasonsModal]);

  // Clear hover card when opening modals or scrolling
  useEffect(() => {
    if (selectedBlock || quickScheduleData || showCropSeasonsModal) {
      setHoveredStepInfo(null);
    }
  }, [selectedBlock, quickScheduleData, showCropSeasonsModal]);

  // Real Period Utilization % per Asset and Scale Groups (Pillar 4)
  const assetUtilizationMap = React.useMemo(() => {
    const map: Record<string, number> = {};
    const tStartMs = timelineStart.getTime();
    const tEndMs = timelineEnd.getTime();
    const totalWindowHours = Math.max(1, (tEndMs - tStartMs) / 3600000);

    fullAssetsList.forEach(asset => {
      const normId = normalizeAssetId(asset.id, envaseLinesCount);
      const intervals: [number, number][] = [];

      batches.forEach(b => {
        b.steps.forEach((st, stIdx) => {
          if (b.isContaminated && stIdx === b.contaminatedStepIndex) return;
          if (normalizeAssetId(st.assetId, envaseLinesCount) !== normId) return;
          const s = new Date(st.startDateTime).getTime();
          const setupHrs = getEffectiveSetupHours(setupTimes, st.scaleType);
          const e = new Date(st.endDateTime).getTime() + setupHrs * 3600000;
          const cs = Math.max(tStartMs, s);
          const ce = Math.min(tEndMs, e);
          if (ce > cs) intervals.push([cs, ce]);
        });
      });

      preventatives.forEach(p => {
        if (normalizeAssetId(p.assetId, envaseLinesCount) !== normId) return;
        const s = new Date(p.startDateTime).getTime();
        const e = new Date(p.endDateTime).getTime();
        const cs = Math.max(tStartMs, s);
        const ce = Math.min(tEndMs, e);
        if (ce > cs) intervals.push([cs, ce]);
      });

      if (intervals.length === 0) {
        map[asset.id] = 0;
        return;
      }

      // Merge overlapping intervals so collisions aren't double-counted > 100%
      intervals.sort((a, b) => a[0] - b[0]);
      let busyMs = 0;
      let [curS, curE] = intervals[0];
      for (let i = 1; i < intervals.length; i++) {
        const [nS, nE] = intervals[i];
        if (nS <= curE) {
          curE = Math.max(curE, nE);
        } else {
          busyMs += curE - curS;
          curS = nS;
          curE = nE;
        }
      }
      busyMs += curE - curS;

      const pct = Math.min(100, Math.max(0, Math.round((busyMs / 3600000 / totalWindowHours) * 100)));
      map[asset.id] = pct;
    });

    return map;
  }, [fullAssetsList, batches, preventatives, setupTimes, timelineStart, timelineEnd, envaseLinesCount]);

  const scaleGroups = React.useMemo(() => {
    const groupsMap = new Map<ScaleType, Asset[]>();
    fullAssetsList.forEach(a => {
      const existing = groupsMap.get(a.scaleType) || [];
      existing.push(a);
      groupsMap.set(a.scaleType, existing);
    });

    return Array.from(groupsMap.entries()).map(([scaleType, assets]) => {
      const customLabel = customScaleLabels?.[scaleType];
      const label = customLabel || (
        scaleType === '3000_5000L' ? 'Tanques 3.000L / 5.000L' :
        scaleType === 'Envase' ? 'Linhas de Envase' :
        scaleType === 'Erlenmeyer' ? 'Inóculo — Erlenmeyer' :
        scaleType === 'Balão' ? 'Inóculo — Balões' :
        `Biorreatores ${scaleType}`
      );
      const sumUtil = assets.reduce((acc, a) => acc + (assetUtilizationMap[a.id] || 0), 0);
      const avgUtilization = assets.length > 0 ? Math.round(sumUtil / assets.length) : 0;
      const isExpanded = visibleScales[scaleType] !== false;
      return {
        scaleType,
        label,
        assets,
        avgUtilization,
        isExpanded
      };
    });
  }, [fullAssetsList, customScaleLabels, assetUtilizationMap, visibleScales]);

  // Drag-to-Scroll handlers on timeline scroller
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, textarea, a')) return;
    if (!timelineContentRef.current) return;

    isDraggingCanvasRef.current = true;
    didDragRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollLeftRef.current = timelineContentRef.current.scrollLeft;
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingCanvasRef.current || !timelineContentRef.current) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) > 5) {
      if (!didDragRef.current) {
        didDragRef.current = true;
        setIsGrabbing(true);
        setHoveredStepInfo(null);
      }
      timelineContentRef.current.scrollLeft = dragStartScrollLeftRef.current - dx;
    }
  };

  const handleCanvasMouseUpOrLeave = () => {
    if (isDraggingCanvasRef.current) {
      isDraggingCanvasRef.current = false;
      setIsGrabbing(false);
    }
  };

  const ganttWorkspaceJsx = (
    <div className="space-y-3" id="gantt-root">
      {/* Control bar / header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white px-4 py-3.5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-center justify-between lg:justify-start gap-3">
          <div className="flex items-center gap-2.5">
            <div className="bg-indigo-600 text-white rounded-lg p-2 shrink-0 shadow-xs">
              <Calendar size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-bold text-slate-800 uppercase tracking-widest">Cronograma Industrial APS</h2>
                {isFullscreen && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    Sala de Controle
                  </span>
                )}
              </div>
              <p className="text-[11px] font-mono font-bold text-slate-400">
                Janela: {formatShortDate(timelineStart.toISOString())} a {formatShortDate(timelineEnd.toISOString())}
              </p>
            </div>
          </div>

          {/* View Mode Segment Switcher */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchViewMode('days')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer ${
                viewMode === 'days'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Info size={13} className={viewMode === 'days' ? 'text-indigo-200' : ''} />
              Vista Diária
            </button>
            <button
              type="button"
              onClick={() => handleSwitchViewMode('weeks')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer ${
                viewMode === 'weeks'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Calendar size={13} className={viewMode === 'weeks' ? 'text-indigo-200' : ''} />
              Vista Semanal
            </button>
          </div>
        </div>

        {/* Navigation panel */}
        <div className="flex flex-wrap items-center gap-2.5 justify-end">
          {/* SEARCH BAR (Excel-like Localizador de Lote / OP) */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0 shadow-2xs">
            <div className="relative flex items-center">
              <Search size={14} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setSearchQuery(searchInput);
                    if (e.shiftKey) handleJumpToMatch(currentMatchIndex - 1);
                    else handleJumpToMatch(currentMatchIndex + 1);
                  }
                }}
                placeholder="Pesquisar OP, Lote, Produto..."
                className="pl-8 pr-7 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500 w-44 sm:w-56"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSearchQuery('');
                    setHighlightedBatchId(null);
                    setHighlightedStepIndex(null);
                    setShowSearchDropdown(false);
                  }}
                  className="absolute right-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Limpar pesquisa"
                >
                  <X size={12} />
                </button>
              )}

              {/* Quick Search Matches Dropdown Menu */}
              {searchQuery.trim() !== '' && showSearchDropdown && searchResults.length > 0 && (
                <div className="absolute top-full left-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-fadeIn">
                  <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    <span>Lotes Encontrados ({searchResults.length})</span>
                    <button onClick={() => setShowSearchDropdown(false)} className="hover:text-slate-800 cursor-pointer p-0.5">
                      <X size={12} />
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {searchResults.slice(0, 8).map((res, rIdx) => {
                      const isCurrent = rIdx === currentMatchIndex;
                      const stepStartFormatted = formatFullDate(res.step.startDateTime);
                      const opTag = res.step.opNumber || res.batch.lotNumber;
                      return (
                        <button
                          key={`${res.batch.id}-${res.stepIndex}`}
                          type="button"
                          onClick={() => {
                            handleJumpToMatch(rIdx);
                            setShowSearchDropdown(false);
                          }}
                          className={`w-full p-2.5 text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                            isCurrent ? 'bg-indigo-50/90 font-bold border-l-4 border-indigo-600' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg shrink-0 mt-0.5">
                            <Search size={13} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-extrabold text-xs text-slate-800 font-mono truncate">{opTag}</span>
                              <span className="text-[9px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded font-mono border border-slate-200 shrink-0">
                                {res.step.scaleType}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-600 truncate font-semibold mt-0.5">{res.recipeName}</p>
                            <p className="text-[9px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                              <Calendar size={10} /> {stepStartFormatted}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {searchQuery.trim() !== '' && (
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-600 pl-1 pr-1">
                {searchResults.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowSearchDropdown(!showSearchDropdown)}
                      className="font-mono text-indigo-700 font-extrabold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 whitespace-nowrap cursor-pointer hover:bg-indigo-100"
                      title="Ver lista de resultados"
                    >
                      {currentMatchIndex + 1}/{searchResults.length}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleJumpToMatch(currentMatchIndex - 1)}
                      className="p-1 hover:bg-slate-200 rounded text-slate-600 transition-colors cursor-pointer"
                      title="Anterior (Shift + Enter)"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleJumpToMatch(currentMatchIndex + 1)}
                      className="p-1 hover:bg-slate-200 rounded text-slate-600 transition-colors cursor-pointer"
                      title="Próximo (Enter)"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </>
                ) : (
                  <span className="text-rose-600 font-mono text-[10px] bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 whitespace-nowrap">
                    0 resultados
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Zoom controls */}
          <div className="flex items-center gap-1 border-r border-slate-200 pr-2.5">
            <span className="text-[10px] font-black text-slate-400 uppercase mr-0.5">Zoom:</span>
            <button
              type="button"
              onClick={() => setZoomLevel(prev => Math.max(30, prev - 20))}
              className="px-2 py-1 bg-slate-50 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded text-xs font-bold transition-all cursor-pointer"
              title="Diminuir Zoom"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel(prev => Math.min(250, prev + 20))}
              className="px-2 py-1 bg-slate-50 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded text-xs font-bold transition-all cursor-pointer"
              title="Aumentar Zoom"
            >
              +
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => navigateTimeline('prev')}
              className="p-1.5 bg-white border border-slate-200 hover:border-slate-400 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center shadow-2xs"
              title={viewMode === 'weeks' ? "Voltar 2 semanas" : "Voltar 1 semana"}
            >
              <ChevronLeft size={15} />
            </button>
            
            <button
              onClick={handleScrollToToday}
              className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-200 text-slate-700 border border-slate-200 hover:border-slate-400 rounded-lg text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
              title="Ir para a data e hora atual no calendário"
            >
              <MapPin size={12} className="text-indigo-500" />
              Hoje ({String(now.getDate()).padStart(2, '0')}/{String(now.getMonth() + 1).padStart(2, '0')})
            </button>

            <button
              onClick={() => navigateTimeline('next')}
              className="p-1.5 bg-white border border-slate-200 hover:border-slate-400 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center shadow-2xs"
              title={viewMode === 'weeks' ? "Avançar 2 semanas" : "Avançar 1 semana"}
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Multi-Year & Crop Season Selector */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-tight px-1 flex items-center gap-1">
              <Layers size={11} className="text-indigo-500" /> Safra:
            </span>
            <select
              value={activeYear}
              onChange={(e) => handleSelectYear(parseInt(e.target.value, 10))}
              className="bg-white text-slate-900 font-mono font-extrabold text-xs px-2 py-1 rounded-lg border border-slate-300 focus:outline-none cursor-pointer shadow-2xs"
            >
              {availableYears.map(y => (
                <option key={y} value={y}>
                  Safra {y} {y < now.getFullYear() ? '(Histórico)' : y === now.getFullYear() ? '(Ativa)' : '(Futura)'}
                </option>
              ))}
            </select>

            {activeYear < now.getFullYear() && (
              <span className="text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded flex items-center gap-1" title="Ano encerrado em modo histórico de auditoria">
                <Lock size={10} /> Audit
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowCropSeasonsModal(true)}
              className="px-2 py-1 bg-white hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg border border-slate-200 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
              title="Ver comparativo plurianual entre Safras"
            >
              <BarChart3 size={12} className="text-indigo-600" />
              <span>Safras</span>
            </button>
          </div>

          {/* Fullscreen Control Room Mode Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen(prev => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs shrink-0 ${
              isFullscreen
                ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500'
            }`}
            title={isFullscreen ? 'Sair do modo Sala de Controle (Esc)' : 'Expandir Gantt em Tela Cheia (Sala de Controle)'}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            <span>{isFullscreen ? 'Sair Tela Cheia' : 'Sala de Controle'}</span>
          </button>
        </div>
      </div>

      {/* ULTRA-COMPACT SLIM PCP VOLUME SUMMARY BAR + SINGLE-ROW MONTH PILLS (1st Fold Optimization) */}
      <div className="bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Product Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 font-mono mr-0.5">
              {activeMonthLabel ? `Volume (${activeMonthLabel} / Safra):` : 'Volume Safra:'}
            </span>
            {productVolumeSummary.map(({ recipe, totalAccumulatedBatchesCount, totalAccumulatedVolumeLiters, monthBatchesCount, monthVolumeLiters, unfeasibleErrorCount, unfeasibleVolumeLiters }) => {
              const colorOb = COLOR_OPTIONS.find(o => o.value === recipe.color) || COLOR_OPTIONS[0];

              return (
                <div 
                  key={recipe.id} 
                  className="flex items-center gap-2 px-2.5 py-1 bg-slate-50 border border-slate-200/80 rounded-lg text-slate-700 font-medium hover:border-slate-300 transition-all shadow-2xs"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${colorOb.bg} border ${colorOb.border} shrink-0`}></span>
                  <span className="font-bold text-slate-800">{recipe.name}:</span>

                  {activeMonthLabel ? (
                    <div className="flex items-center gap-1.5 font-mono">
                      <span className="text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded text-[11px]" title={`Programado no mês de ${activeMonthLabel}`}>
                        {activeMonthLabel}: {monthVolumeLiters.toLocaleString('pt-BR')} L <span className="text-[9px] opacity-80 font-normal">({monthBatchesCount})</span>
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="text-emerald-600 font-bold text-[11px]" title="Total Geral Acumulado na Safra">
                        Safra: {totalAccumulatedVolumeLiters.toLocaleString('pt-BR')} L <span className="text-[9px] text-slate-400 font-normal">({totalAccumulatedBatchesCount})</span>
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 font-mono">
                      <span className="font-bold text-emerald-600 text-[11px]">
                        {totalAccumulatedVolumeLiters.toLocaleString('pt-BR')} L
                      </span>
                      <span className="text-[10px] text-slate-400">({totalAccumulatedBatchesCount} {totalAccumulatedBatchesCount === 1 ? 'lote' : 'lotes'})</span>
                    </div>
                  )}

                  {unfeasibleVolumeLiters > 0 ? (
                    <span className="text-[9px] font-bold bg-rose-100 text-rose-700 border border-rose-200 px-1.5 py-0.5 rounded ml-0.5 flex items-center gap-1" title={`${unfeasibleErrorCount} lote(s) não foi possível programar por falta de rota/capacidade`}>
                      <AlertTriangle size={10} /> -{unfeasibleVolumeLiters.toLocaleString('pt-BR')} L
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.5 rounded ml-0.5 flex items-center gap-0.5">
                      <Check size={10} /> 100%
                    </span>
                  )}

                  {/* Trash button for surgical deletion of this product in this month */}
                  {onDeleteCampaignBatches && (monthBatchesCount > 0 || (activeMonth === null && totalAccumulatedBatchesCount > 0)) && (
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const targetM = activeMonth !== null ? activeMonth : 'all';
                        const mText = activeMonthLabel ? `no mês de ${activeMonthLabel}` : 'em toda a safra';
                        const bCount = activeMonth !== null ? monthBatchesCount : totalAccumulatedBatchesCount;
                        const volText = (activeMonth !== null ? monthVolumeLiters : totalAccumulatedVolumeLiters).toLocaleString('pt-BR');
                        const accepted = await confirmAction({
                          title: `Excluir Lotes de ${recipe.name}`,
                          description: `Tem certeza que deseja excluir os ${bCount} lote(s) (${volText} L) do produto "${recipe.name}" ${mText}?`,
                          confirmLabel: 'Excluir Lotes',
                          variant: 'danger'
                        });
                        if (accepted) {
                          onDeleteCampaignBatches(recipe.id, targetM);
                          notify(`${bCount} lote(s) de ${recipe.name} removidos ${mText}.`, 'info', 'Lotes desprogramados');
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-100/80 rounded-md transition-colors cursor-pointer ml-0.5 shrink-0"
                      title={activeMonthLabel ? `Excluir lotes de ${recipe.name} no mês de ${activeMonthLabel}` : `Excluir todos os lotes de ${recipe.name}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right: Total Summary */}
          <div className="flex items-center gap-2.5 font-mono text-xs shrink-0 ml-auto">
            {activeMonthLabel && (
              <span className="text-indigo-700 font-medium bg-indigo-50 border border-indigo-200/60 px-2 py-0.5 rounded-lg text-[11px]">
                {activeMonthLabel}: <strong className="font-extrabold">{totalMonthVolumeAll.toLocaleString('pt-BR')} L</strong>
              </span>
            )}
            <span className="text-slate-500 font-medium">
              Safra {activeYear}: <strong className="text-slate-900 font-extrabold text-sm">{totalAccumulatedVolumeAll.toLocaleString('pt-BR')} L</strong>
            </span>
            {totalUnfeasibleVolumeAll > 0 && (
              <span className="text-rose-700 font-bold bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-lg text-[11px] flex items-center gap-1">
                <AlertTriangle size={11} /> Não Programado: {totalUnfeasibleVolumeAll.toLocaleString('pt-BR')} L
              </span>
            )}
          </div>
        </div>

        {/* Sleek Single-Row Month Pill Navigation */}
        <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 font-mono shrink-0 mr-1">
            Meses ({activeYear}):
          </span>
          <button
            type="button"
            onClick={() => setActiveMonth(null)}
            className={`px-2.5 py-1 rounded-lg border text-[10px] font-extrabold uppercase tracking-wider transition-all cursor-pointer shrink-0 ${
              activeMonth === null
                ? 'bg-indigo-600 border-indigo-500 text-white shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
            }`}
            title="Visualizar todos os 12 meses contínuos da safra"
          >
            Ano Todo
          </button>
          {MONTHS_PT.map((mName, mIdx) => {
            const stats = getMonthlyStats(mIdx);
            const isSelected = activeMonth === mIdx;
            const hasActivity = stats.batchesCount > 0 || stats.prevCount > 0;

            return (
              <button
                key={mIdx}
                type="button"
                onClick={() => handleSelectMonth(mIdx)}
                className={`px-2.5 py-1 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isSelected
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm font-black'
                    : hasActivity
                    ? 'bg-indigo-50/50 hover:bg-indigo-50 border-indigo-200/80 text-indigo-900 font-bold'
                    : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-500 font-semibold'
                }`}
                title={`${mName} ${activeYear}: ${stats.batchesCount} lote(s), ${stats.prevCount} preventiva(s)`}
              >
                <span className="text-[10px] uppercase tracking-wider">{mName.slice(0, 3)}</span>
                {hasActivity && (
                  <span className={`text-[9px] font-mono px-1 rounded leading-tight ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
                  }`}>
                    {stats.batchesCount}
                    {stats.prevCount > 0 ? `+${stats.prevCount}P` : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Gantt Interactive Area */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col" id="gantt-board">
        {/* Shaded legend and Filter scale bar */}
        <div className="flex flex-col xl:flex-row bg-slate-50 text-xs border-b border-slate-200 px-4 py-2.5 gap-2.5 xl:items-center justify-between select-none">
          {/* Dynamic Legend from Active Recipes */}
          <div className="flex flex-wrap items-center gap-3">
            {recipes.map(r => {
              const colorOb = COLOR_OPTIONS.find(o => o.value === r.color) || COLOR_OPTIONS[0];
              return (
                <span key={r.id} className="flex items-center gap-1.5 font-semibold text-slate-700 text-[11px]">
                  <span className={`w-2.5 h-2.5 rounded-full ${colorOb.bg} inline-block shadow-2xs`}></span> {r.name}
                </span>
              );
            })}
            <span className="flex items-center gap-1.5 font-semibold text-slate-700 text-[11px]">
              <span
                className="w-3.5 h-2.5 rounded-xs border border-amber-500/70 inline-block"
                style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #1c1917, #1c1917 3px, #44403c 3px, #44403c 6px)' }}
              ></span>
              Preventivas
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-slate-400 font-medium border-l border-slate-200 pl-2.5">
              <Hand size={11} /> Arraste para navegar • Clique no vazio para programar
            </span>
          </div>

          {/* Scale Filters & Row Customization */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1 mr-1">
              <Eye size={12} /> Escalas:
            </span>
            {scaleGroups.map(({ scaleType: scale, isExpanded: active, avgUtilization }) => {
              const customLabel = customScaleLabels?.[scale];
              const label = customLabel || (scale === '3000_5000L' ? 'Tanques 3kL/5kL' : scale === 'Envase' ? 'Envase' : scale);

              let scaleBadgeColor = active ? 'bg-indigo-900 text-indigo-100 border-indigo-700' : 'bg-slate-100 text-slate-400 border-slate-200 opacity-65';
              if (scale === 'Erlenmeyer') scaleBadgeColor = active ? 'bg-teal-900 text-teal-100 border-teal-700' : 'bg-slate-100 text-slate-400 border-slate-200 opacity-65';
              else if (scale === 'Balão') scaleBadgeColor = active ? 'bg-sky-900 text-sky-100 border-sky-700' : 'bg-slate-100 text-slate-400 border-slate-200 opacity-65';
              else if (scale === '100L') scaleBadgeColor = active ? 'bg-orange-950 text-orange-100 border-orange-700' : 'bg-slate-100 text-slate-400 border-slate-200 opacity-65';
              else if (scale === '500L') scaleBadgeColor = active ? 'bg-amber-900 text-amber-100 border-amber-700' : 'bg-slate-100 text-slate-400 border-slate-200 opacity-65';
              else if (scale === '3000_5000L') scaleBadgeColor = active ? 'bg-purple-900 text-purple-100 border-purple-700' : 'bg-slate-100 text-slate-400 border-slate-200 opacity-65';
              else if (scale === 'Envase') scaleBadgeColor = active ? 'bg-rose-900 text-rose-100 border-rose-700' : 'bg-slate-100 text-slate-400 border-slate-200 opacity-65';

              return (
                <button
                  key={scale}
                  type="button"
                  onClick={() => setVisibleScales(prev => ({ ...prev, [scale]: prev[scale] === false ? true : false }))}
                  className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs ${scaleBadgeColor}`}
                  title={`Clique para expandir/recolher a escala ${label} (Ocupação média: ${avgUtilization}%)`}
                >
                  <span>{label}</span>
                  <span className="text-[9px] font-mono opacity-80">{avgUtilization}%</span>
                </button>
              );
            })}
          </div>

          <div className="text-[10px] text-indigo-600 bg-indigo-50 border border-indigo-200/50 font-bold px-2.5 py-0.5 rounded-lg flex items-center gap-1.5 xl:self-center self-start shrink-0">
            <span className="animate-ping w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            <span>Agora: {formatFullDate(now.toISOString())}</span>
          </div>
        </div>

        <div className="flex overflow-hidden relative">
          
          {/* Pinned Left Sidebar: Grouped Production Assets + Real Period Utilization % */}
          <div className="w-68 bg-slate-900 text-slate-200 shrink-0 border-r border-slate-800 z-10 select-none flex flex-col" id="gantt-sidebar">
            {/* Top Header Spacer matching 68px timeline header (32px weeks + 36px days) */}
            <div className="h-[68px] bg-slate-950 border-b border-slate-800 sticky top-0 flex items-center justify-between px-3.5">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                <Activity size={12} className="text-cyan-400" /> Ativos da Planta
              </span>
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-500">
                Ocupação
              </span>
            </div>

            {/* Grouped Rows list of assets */}
            <div className="break-words">
              {scaleGroups.map((group) => {
                const groupAvg = group.avgUtilization;
                const avgBadgeClass = groupAvg >= 85
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  : groupAvg >= 60
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';

                return (
                  <React.Fragment key={group.scaleType}>
                    {/* Synchronized h-8 Scale Group Header Row */}
                    <button
                      type="button"
                      onClick={() => setVisibleScales(prev => ({ ...prev, [group.scaleType]: !group.isExpanded }))}
                      className="w-full h-8 px-3 bg-slate-950/90 hover:bg-slate-950 border-b border-slate-800 flex items-center justify-between text-left cursor-pointer transition-colors"
                      title={group.isExpanded ? `Recolher ${group.label}` : `Expandir ${group.label}`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {group.isExpanded ? (
                          <ChevronDown size={13} className="text-cyan-400 shrink-0" />
                        ) : (
                          <ChevronRight size={13} className="text-slate-500 shrink-0" />
                        )}
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-300 truncate">
                          {group.label}
                        </span>
                        <span className="text-[9px] font-mono text-slate-500 shrink-0">
                          ({group.assets.length})
                        </span>
                      </div>
                      <span className={`text-[9px] font-mono font-extrabold px-1.5 py-0.5 rounded border shrink-0 ${avgBadgeClass}`}>
                        {groupAvg}%
                      </span>
                    </button>

                    {/* Asset Rows (only when group is expanded) */}
                    {group.isExpanded && group.assets.map((asset) => {
                      const utilPct = assetUtilizationMap[asset.id] || 0;
                      const barColor = utilPct >= 85
                        ? 'bg-rose-500'
                        : utilPct >= 60
                        ? 'bg-amber-400'
                        : utilPct > 0
                        ? 'bg-emerald-400'
                        : 'bg-slate-700';

                      const pctTextColor = utilPct >= 85
                        ? 'text-rose-300'
                        : utilPct >= 60
                        ? 'text-amber-300'
                        : utilPct > 0
                        ? 'text-emerald-300'
                        : 'text-slate-500';

                      let scaleBadgeColor = 'bg-slate-800 text-slate-400 border-slate-700';
                      if (asset.scaleType === 'Erlenmeyer') scaleBadgeColor = 'bg-teal-900/40 text-teal-300 border-teal-800';
                      else if (asset.scaleType === 'Balão') scaleBadgeColor = 'bg-sky-900/40 text-sky-300 border-sky-800';
                      else if (asset.scaleType === '100L') scaleBadgeColor = 'bg-orange-900/40 text-orange-300 border-orange-800';
                      else if (asset.scaleType === '500L') scaleBadgeColor = 'bg-amber-900/40 text-amber-300 border-amber-800';
                      else if (asset.scaleType === '3000_5000L') scaleBadgeColor = 'bg-purple-900/40 text-purple-300 border-purple-800';
                      else if (asset.scaleType === 'Envase') scaleBadgeColor = 'bg-rose-900/40 text-rose-300 border-rose-800';

                      const isHoveredAsset = hoveredStepInfo?.asset.id === asset.id;

                      return (
                        <div
                          key={asset.id}
                          className={`h-12 px-3.5 flex flex-col justify-center text-xs border-b border-slate-800/70 transition-colors ${
                            isHoveredAsset ? 'bg-slate-800/95' : 'bg-slate-900 hover:bg-slate-800/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-slate-200 tracking-tight text-[11px] truncate" title={asset.name}>
                              {asset.name}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`text-[9px] font-mono font-extrabold ${pctTextColor}`} title={`Taxa de ocupação de ${asset.name} no período visível`}>
                                {utilPct}%
                              </span>
                              <span className={`px-1 rounded text-[8px] font-mono uppercase font-bold border ${scaleBadgeColor}`}>
                                {asset.scaleType === '3000_5000L' ? (asset.capacityLiters === 3000 ? '3kL' : '5kL') : asset.scaleType === 'Envase' ? 'Env.' : asset.scaleType}
                              </span>
                            </div>
                          </div>
                          {/* Micro Utilization Bar */}
                          <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-1.5">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                              style={{ width: `${utilPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Right Scrollable Timeline Container (with Drag-to-Scroll) */}
          <div 
            ref={timelineContentRef} 
            className={`flex-1 overflow-x-auto relative ${isGrabbing ? 'cursor-grabbing select-none' : ''}`}
            id="gantt-timeline-scroller"
            onScroll={handleScroll}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUpOrLeave}
            onMouseLeave={handleCanvasMouseUpOrLeave}
          >
            {/* TIMELINE HEADERS */}
            <div className="sticky top-0 z-20 border-b border-slate-800 shadow-2xs select-none" style={{ width: `${totalDays * dayWidth}px` }}>
              {/* Row 1: Weeks */}
              <div className="flex h-8 bg-slate-950 border-b border-slate-800/90">
                {(Object.entries(weeksMap) as [string, { weekNum: number; days: Date[] }][]).map(([key, value]) => {
                  const width = value.days.length * dayWidth;
                  return (
                    <div
                      key={key}
                      className="h-full border-r border-slate-800 flex items-center justify-center text-slate-300 font-bold uppercase tracking-wider text-[10px]"
                      style={{ width: `${width}px` }}
                    >
                      Semana {value.weekNum}
                    </div>
                  );
                })}
              </div>

              {/* Row 2: Days */}
              <div className="flex h-9 bg-slate-900 text-white divide-x divide-slate-800">
                {daysArray.map((day, idx) => {
                  const dayOfWeek = day.getDay();
                  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                  const isToday =
                    day.getDate() === now.getDate() &&
                    day.getMonth() === now.getMonth() &&
                    day.getFullYear() === now.getFullYear();

                  const bgClass = isToday
                    ? 'bg-indigo-950 text-cyan-300 font-bold'
                    : isWeekend
                    ? 'bg-slate-800/80 text-amber-200/90 font-semibold'
                    : 'bg-slate-900 text-slate-200';

                  const isCompact = zoomLevel < 75;

                  return (
                    <div
                      key={idx}
                      className={`h-full flex flex-col justify-center items-center leading-tight shrink-0 text-center ${bgClass}`}
                      style={{ width: `${dayWidth}px` }}
                    >
                      <span className="text-[9px] capitalize font-mono text-slate-400">
                        {day.toLocaleDateString('pt-BR', { weekday: isCompact ? 'narrow' : 'short' })}
                      </span>
                      <span className={`${isCompact ? 'text-[9px] font-black' : 'text-[11px] font-extrabold'} tracking-tight`}>
                        {day.getDate()}{!isCompact && `/${String(day.getMonth() + 1).padStart(2, '0')}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* GRID CANVAS & BLOCKS (Native Dual-Mode Obsidian / Crystal Canvas) */}
            <div 
              className={`relative ${
                tintedGlass
                  ? 'bg-[#080d1a]'
                  : 'bg-slate-50'
              }`}
              style={{ width: `${totalDays * dayWidth}px` }}
              id="gantt-rows-container"
            >
              {/* Draw Vertical shading guidelines for weekend columns and calendar days */}
              <div className="absolute inset-y-0 left-0 flex pointer-events-none z-0">
                {daysArray.map((day, idx) => {
                  const dayOfWeek = day.getDay();
                  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                  const isMonday = dayOfWeek === 1;

                  const borderClass = (viewMode === 'weeks' && isMonday)
                    ? (tintedGlass ? 'border-r-2 border-indigo-400/25' : 'border-r-2 border-indigo-400/40')
                    : (tintedGlass ? 'border-r border-white/[0.06]' : 'border-r border-slate-200/70');

                  const weekendBg = isWeekend
                    ? (tintedGlass ? 'bg-white/[0.025]' : 'bg-slate-200/35')
                    : 'bg-transparent';

                  return (
                    <div
                      key={idx}
                      className={`h-full shrink-0 ${borderClass} ${weekendBg}`}
                      style={{ width: `${dayWidth}px` }}
                    />
                  );
                })}
              </div>

              {/* Draw Current Time Virtual Marker Line */}
              {isTodayVisible && (
                <div 
                  className="absolute inset-y-0 w-0.5 bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.75)] z-20 pointer-events-none"
                  style={{ left: `${todayLinePos}px` }}
                  title={`Data e hora atual: ${formatFullDate(now.toISOString())}`}
                >
                  <div className="absolute top-0 -translate-x-1/2 bg-rose-600 text-white px-1.5 py-0.5 rounded text-[8px] font-black tracking-widest uppercase shadow-md leading-none whitespace-nowrap">
                    AGORA ({formatShortDate(now.toISOString())})
                  </div>
                </div>
              )}

              {/* Synchronized Grouped Rows & Asset Rows matching #gantt-sidebar height 1:1 */}
              {scaleGroups.map((group) => (
                <React.Fragment key={group.scaleType}>
                  {/* Synchronized h-8 Scale Group Band across Timeline */}
                  <div
                    onClick={() => {
                      if (didDragRef.current) {
                        didDragRef.current = false;
                        return;
                      }
                      setVisibleScales(prev => ({ ...prev, [group.scaleType]: !group.isExpanded }));
                    }}
                    className={`h-8 relative z-[1] flex items-center px-3 cursor-pointer border-b transition-colors ${
                      tintedGlass
                        ? 'bg-slate-900/75 hover:bg-slate-900/95 border-white/[0.08]'
                        : 'bg-slate-200/60 hover:bg-slate-200/90 border-slate-300/70'
                    }`}
                  >
                    <span className={`sticky left-3 text-[9px] font-mono font-bold uppercase tracking-widest select-none ${
                      tintedGlass ? 'text-slate-400' : 'text-slate-600'
                    }`}>
                      {group.label} • {group.assets.length} ativo(s) • Média {group.avgUtilization}%
                      {!group.isExpanded && ' (recolhido — clique para expandir)'}
                    </span>
                  </div>

                  {/* Asset Timeline Rows when expanded */}
                  {group.isExpanded && group.assets.map((asset) => {
                    const normRowAssetId = normalizeAssetId(asset.id, envaseLinesCount);
                    return (
                      <div
                        key={asset.id}
                        id={`gantt-asset-row-${normRowAssetId}`}
                        className={`h-12 relative flex items-center z-0 group border-b transition-colors ${
                          isGrabbing ? 'cursor-grabbing' : 'cursor-crosshair'
                        } ${
                          tintedGlass
                            ? 'border-white/[0.06] hover:bg-cyan-500/[0.06]'
                            : 'border-slate-200/80 hover:bg-indigo-50/50'
                        }`}
                        onClick={(e) => {
                          if (didDragRef.current) {
                            didDragRef.current = false;
                            return;
                          }
                          if ((e.target as HTMLElement).closest('button')) return;

                          const rect = e.currentTarget.getBoundingClientRect();
                          const clickX = e.clientX - rect.left;
                          const clickedHoursFromStart = clickX / hourWidth;
                          const clickedMs = timelineStart.getTime() + clickedHoursFromStart * 60 * 60 * 1000;
                          const clickedDate = new Date(clickedMs);
                          clickedDate.setMinutes(clickedDate.getMinutes() >= 30 ? 30 : 0, 0, 0);

                          const defaultRecipe = recipes[0]?.id || '';
                          setQuickScheduleData({
                            asset,
                            clickedDate,
                            recipeId: defaultRecipe,
                            anchorMode: 'clicked_asset',
                            opNumber: `OP-${Math.floor(1000 + Math.random() * 9000)}`
                          });
                        }}
                      >
                        {/* PREVENTIVE BLOCKS (Industrial Engineering Hazard Stripes, non-pulsing) */}
                        {preventatives
                          .filter(p => isAssetMatch(p.assetId, asset.id, envaseLinesCount))
                          .map((prev) => {
                            const start = new Date(prev.startDateTime);
                            const end = new Date(prev.endDateTime);

                            if (end <= timelineStart || start >= timelineEnd) return null;

                            const vStart = start < timelineStart ? timelineStart : start;
                            const vEnd = end > timelineEnd ? timelineEnd : end;

                            const leftHours = (vStart.getTime() - timelineStart.getTime()) / (1000 * 60 * 60);
                            const durHours = (vEnd.getTime() - vStart.getTime()) / (1000 * 60 * 60);

                            const leftPx = leftHours * hourWidth;
                            const widthPx = durHours * hourWidth;

                            return (
                              <button
                                key={prev.id}
                                onClick={() => setSelectedBlock({ type: 'preventative', preventative: prev, asset })}
                                className={`absolute h-[36px] rounded-lg text-amber-300 border border-amber-500/60 z-20 flex items-center gap-1.5 justify-start px-2.5 py-0.5 hover:brightness-110 hover:shadow-md transition-all text-left cursor-pointer overflow-hidden ${
                                  hoveredStepInfo ? 'opacity-40' : ''
                                }`}
                                style={{
                                  left: `${leftPx}px`,
                                  width: `${Math.max(widthPx, 6)}px`,
                                  backgroundImage: 'repeating-linear-gradient(-45deg, #1c1917, #1c1917 7px, #292524 7px, #292524 14px)'
                                }}
                                title={`MANUTENÇÃO PREVENTIVA: ${prev.description}\n${formatFullDate(prev.startDateTime)} até ${formatFullDate(prev.endDateTime)}`}
                              >
                                <Lock size={11} className="text-amber-400 shrink-0" />
                                <div className="truncate text-[9px] uppercase tracking-wider font-extrabold font-mono w-full">
                                  PREVENTIVA: {prev.description}
                                </div>
                              </button>
                            );
                          })}

                        {/* BATCH STEP BLOCKS (Specular APS Bars + Cascade Route Highlight + Coupled Setup/CIP Tail) */}
                        {batches.flatMap((batch) => {
                          const recipe = recipes.find(r => r.id === batch.productId);
                          const recipeColorOb = COLOR_OPTIONS.find(o => o.value === recipe?.color) || COLOR_OPTIONS[0];
                          const isHoveredCascadeBatch = hoveredStepInfo?.batch.id === batch.id;
                          const isDimmedByOtherHover = Boolean(hoveredStepInfo && hoveredStepInfo.batch.id !== batch.id);

                          return batch.steps
                            .map((step, stepIdx) => ({ step, stepIdx, batch, recipe, recipeColorOb }))
                            .filter(({ step }) => isAssetMatch(step.assetId, asset.id, envaseLinesCount))
                            .flatMap(({ step, stepIdx, batch, recipe, recipeColorOb }) => {
                              const start = new Date(step.startDateTime);
                              const end = new Date(step.endDateTime);
                              const stepSetup = getEffectiveSetupHours(setupTimes, step.scaleType);

                              const blocks: React.ReactNode[] = [];

                              // Render Main Step Execution Block
                              if (!(end <= timelineStart || start >= timelineEnd)) {
                                const vStart = start < timelineStart ? timelineStart : start;
                                const vEnd = end > timelineEnd ? timelineEnd : end;

                                const leftHours = (vStart.getTime() - timelineStart.getTime()) / (1000 * 60 * 60);
                                const durHours = (vEnd.getTime() - vStart.getTime()) / (1000 * 60 * 60);

                                const leftPx = leftHours * hourWidth;
                                const widthPx = durHours * hourWidth;

                                const e1Setup = end.getTime() + stepSetup * 60 * 60 * 1000;

                                const hasPrevOverlap = preventatives.some(p => 
                                  normalizeAssetId(p.assetId, envaseLinesCount) === normalizeAssetId(asset.id, envaseLinesCount) && 
                                  start.getTime() < new Date(p.endDateTime).getTime() && 
                                  new Date(p.startDateTime).getTime() < e1Setup
                                );

                                const hasBatchOverlap = batches.some(b => 
                                  b.id !== batch.id && 
                                  b.steps.some((st, stIdx) => {
                                    if (b.isContaminated && stIdx === b.contaminatedStepIndex) return false;
                                    if (normalizeAssetId(st.assetId, envaseLinesCount) !== normalizeAssetId(asset.id, envaseLinesCount)) return false;
                                    const s2 = new Date(st.startDateTime).getTime();
                                    const e2 = new Date(st.endDateTime).getTime();
                                    const setup2 = getEffectiveSetupHours(setupTimes, st.scaleType);
                                    const e2Setup = e2 + setup2 * 60 * 60 * 1000;
                                    return start.getTime() < e2Setup && s2 < e1Setup;
                                  })
                                );

                                const displayConflict = hasPrevOverlap || hasBatchOverlap;
                                const isStepContaminated = Boolean(batch.isContaminated && stepIdx === batch.contaminatedStepIndex);
                                const isStepColliding = !isStepContaminated && displayConflict;
                                const isHighlightedMatch = highlightedBatchId === batch.id && highlightedStepIndex === stepIdx;

                                const calculatedBgClass = isStepContaminated
                                  ? 'bg-slate-700 border-slate-800 text-slate-300'
                                  : isStepColliding
                                  ? 'bg-rose-600 border-rose-400 text-white ring-2 ring-rose-400/70'
                                  : `${recipeColorOb.bg} ${recipeColorOb.border} text-white`;

                                const cascadeStateClass = isHighlightedMatch
                                  ? 'ring-4 ring-rose-500 border-2 border-white shadow-2xl scale-[1.03] z-40'
                                  : isHoveredCascadeBatch
                                  ? 'ring-2 ring-white shadow-[0_0_20px_rgba(56,189,248,0.45)] brightness-110 -translate-y-0.5 z-30'
                                  : isDimmedByOtherHover
                                  ? 'opacity-30 z-10'
                                  : 'hover:shadow-md hover:-translate-y-0.5 z-10';

                                const extraStyles: React.CSSProperties = {
                                  boxShadow: isStepContaminated
                                    ? undefined
                                    : 'inset 0 1px 0 rgba(255,255,255,0.35), 0 4px 10px -2px rgba(0,0,0,0.35)'
                                };
                                if (isStepContaminated) {
                                  extraStyles.backgroundImage = 'repeating-linear-gradient(45deg, #334155, #334155 8px, #475569 8px, #475569 16px)';
                                } else {
                                  extraStyles.backgroundImage = 'linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(0,0,0,0.12) 100%)';
                                }

                                const startTimeFormatted = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}h`;

                                blocks.push(
                                  <button
                                    key={`${batch.id}-${stepIdx}`}
                                    id={`gantt-step-block-${batch.id}-${stepIdx}`}
                                    onClick={() => {
                                      if (didDragRef.current) return;
                                      setHoveredStepInfo(null);
                                      setSelectedBlock({ 
                                        type: 'batch-step', 
                                        batch, 
                                        product: recipe, 
                                        stepIndex: stepIdx,
                                        asset
                                      });
                                    }}
                                    onMouseEnter={(e) => {
                                      if (isDraggingCanvasRef.current) return;
                                      setHoveredStepInfo({
                                        batch,
                                        step,
                                        stepIndex: stepIdx,
                                        recipe,
                                        asset,
                                        setupHours: stepSetup,
                                        isConflict: isStepColliding,
                                        clientX: e.clientX,
                                        clientY: e.clientY
                                      });
                                    }}
                                    onMouseMove={(e) => {
                                      if (isDraggingCanvasRef.current) return;
                                      setHoveredStepInfo(prev => prev && prev.batch.id === batch.id && prev.stepIndex === stepIdx
                                        ? { ...prev, clientX: e.clientX, clientY: e.clientY }
                                        : prev
                                      );
                                    }}
                                    onMouseLeave={() => {
                                      setHoveredStepInfo(prev => (prev && prev.batch.id === batch.id && prev.stepIndex === stepIdx ? null : prev));
                                    }}
                                    className={`absolute h-[38px] ${stepSetup > 0 ? 'rounded-l-lg rounded-r-xs' : 'rounded-lg'} border transition-all duration-150 text-left px-2 py-1 flex flex-col justify-center cursor-pointer overflow-visible ${calculatedBgClass} ${cascadeStateClass}`}
                                    style={{
                                      left: `${leftPx}px`,
                                      width: `${Math.max(widthPx, 6)}px`,
                                      ...extraStyles
                                    }}
                                  >
                                    {/* High-visibility search match pin */}
                                    {isHighlightedMatch && (
                                      <div className="absolute -top-2.5 -right-2 z-50 pointer-events-none flex items-center justify-center">
                                        <span className="relative flex h-5 w-5 items-center justify-center">
                                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
                                          <span className="relative inline-flex rounded-full h-5 w-5 bg-rose-600 border-2 border-white text-white items-center justify-center shadow-xl">
                                            <Search size={10} />
                                          </span>
                                        </span>
                                      </div>
                                    )}

                                    <div className="flex items-center justify-between w-full gap-1 overflow-hidden">
                                      <span className="font-black text-[9px] tracking-tight leading-none font-mono truncate drop-shadow-2xs">
                                        [{step.durationHours}h] {batch.lotNumber} <span className="text-amber-200 font-extrabold ml-0.5">• {startTimeFormatted}</span>
                                      </span>
                                      {isHighlightedMatch ? (
                                        <span className="text-[8px] bg-rose-600 text-white font-mono font-black px-1.5 py-0.5 rounded-full flex items-center gap-0.5 shadow-md shrink-0 border border-white">
                                          LOCALIZADO
                                        </span>
                                      ) : isStepContaminated ? (
                                        <span className="text-[8px] bg-slate-950/90 text-rose-400 rounded font-bold px-1 select-none font-mono shrink-0 flex items-center gap-0.5">
                                          <Ban size={8} /> CONTAM.
                                        </span>
                                      ) : isStepColliding ? (
                                        <span className="text-[8px] bg-amber-300 text-slate-950 rounded font-black px-1 select-none font-mono shrink-0 flex items-center gap-0.5">
                                          <AlertTriangle size={8} /> COLISÃO
                                        </span>
                                      ) : null}
                                    </div>
                                    <div className="text-[10px] font-extrabold truncate w-full tracking-tight opacity-95 drop-shadow-2xs">
                                      {recipe?.name || 'Bio-Lote'}
                                    </div>
                                  </button>
                                );
                              }

                              // Render Coupled Setup / CIP Tail right after the step ends
                              if (stepSetup > 0 && !(batch.isContaminated && stepIdx === batch.contaminatedStepIndex)) {
                                const setupStart = end;
                                const setupEnd = new Date(setupStart.getTime() + stepSetup * 60 * 60 * 1000);

                                if (!(setupEnd <= timelineStart || setupStart >= timelineEnd)) {
                                  const vSetupStart = setupStart < timelineStart ? timelineStart : setupStart;
                                  const vSetupEnd = setupEnd > timelineEnd ? timelineEnd : setupEnd;

                                  const setupLeftHours = (vSetupStart.getTime() - timelineStart.getTime()) / (1000 * 60 * 60);
                                  const setupDurHours = (vSetupEnd.getTime() - vSetupStart.getTime()) / (1000 * 60 * 60);

                                  const setupLeftPx = setupLeftHours * hourWidth;
                                  const setupWidthPx = setupDurHours * hourWidth;

                                  blocks.push(
                                    <div
                                      key={`${batch.id}-${stepIdx}-setup`}
                                      className={`absolute h-[32px] rounded-r-md border-y border-r flex items-center justify-center font-mono font-extrabold text-[8px] uppercase select-none pointer-events-none transition-opacity duration-150 overflow-hidden ${
                                        tintedGlass
                                          ? 'border-cyan-400/35 text-cyan-200/80'
                                          : 'border-slate-400/60 text-slate-600'
                                      } ${
                                        isHoveredCascadeBatch
                                          ? 'z-25 opacity-100 ring-1 ring-cyan-300/60'
                                          : isDimmedByOtherHover
                                          ? 'opacity-20 z-[5]'
                                          : 'opacity-85 z-[9]'
                                      }`}
                                      style={{
                                        left: `${setupLeftPx}px`,
                                        width: `${Math.max(setupWidthPx, 3)}px`,
                                        backgroundImage: tintedGlass
                                          ? 'repeating-linear-gradient(-45deg, rgba(14, 116, 144, 0.28), rgba(14, 116, 144, 0.28) 4px, rgba(15, 23, 42, 0.55) 4px, rgba(15, 23, 42, 0.55) 8px)'
                                          : 'repeating-linear-gradient(-45deg, rgba(203, 213, 225, 0.65), rgba(203, 213, 225, 0.65) 4px, rgba(241, 245, 249, 0.85) 4px, rgba(241, 245, 249, 0.85) 8px)'
                                      }}
                                    >
                                      {setupWidthPx >= 36 ? `CIP ${stepSetup}h` : ''}
                                    </div>
                                  );
                                }
                              }

                              return blocks;
                            });
                        })}

                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {isFullscreen && typeof document !== 'undefined' ? (
        <>
          <div className="p-4 rounded-xl border border-slate-200 bg-white text-xs text-slate-500 flex items-center justify-between">
            <span>Cronograma expandido em modo <strong>Sala de Controle (Tela Cheia)</strong>.</span>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
            >
              Restaurar Visualização
            </button>
          </div>
          {createPortal(
            <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
              <div
                id="bacterial-gantt-root"
                className={`fixed inset-0 z-[9970] overflow-y-auto p-3 sm:p-5 font-sans ${
                  tintedGlass
                    ? 'bg-[#060913] text-slate-100'
                    : 'bg-[#eef2f7] text-slate-900'
                }`}
              >
                <main className="max-w-[1920px] mx-auto">
                  {ganttWorkspaceJsx}
                </main>
              </div>
            </div>,
            document.body
          )}
        </>
      ) : (
        ganttWorkspaceJsx
      )}

      {/* INSTANT RICH HOVER CARD (Pillar 3) */}
      {hoveredStepInfo && !selectedBlock && !quickScheduleData && typeof document !== 'undefined' && (() => {
        const { batch, step, stepIndex, recipe, asset, setupHours, isConflict, clientX, clientY } = hoveredStepInfo;
        const colorOb = COLOR_OPTIONS.find(o => o.value === recipe?.color) || COLOR_OPTIONS[0];
        const isContam = Boolean(batch.isContaminated && stepIndex === batch.contaminatedStepIndex);
        const batchYieldLiters = isContam ? 0 : getBatchYield(batch, recipe, customAssets || envaseLinesCount);
        const stageOp = step.opNumber || `${batch.lotNumber}-${step.scaleType}`;

        const maxLeft = typeof window !== 'undefined' ? window.innerWidth - 332 : clientX + 16;
        const maxTop = typeof window !== 'undefined' ? window.innerHeight - 235 : clientY + 16;
        const left = Math.max(12, Math.min(clientX + 16, maxLeft));
        const top = Math.max(12, Math.min(clientY + 18, maxTop));

        return createPortal(
          <div
            className="fixed z-[10010] pointer-events-none w-80 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-2xl font-sans transition-opacity duration-75"
            style={{
              left: `${left}px`,
              top: `${top}px`,
              background: tintedGlass
                ? 'linear-gradient(155deg, rgba(15, 23, 42, 0.96) 0%, rgba(8, 13, 26, 0.98) 100%)'
                : 'linear-gradient(155deg, rgba(255, 255, 255, 0.98) 0%, rgba(248, 250, 252, 0.96) 100%)',
              borderColor: tintedGlass ? 'rgba(255, 255, 255, 0.16)' : '#cbd5e1',
              color: tintedGlass ? '#f8fafc' : '#0f172a'
            }}
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b" style={{ borderColor: tintedGlass ? 'rgba(255,255,255,0.1)' : '#e2e8f0' }}>
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-3 h-3 rounded-full ${colorOb.bg} shrink-0 shadow-xs`} />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate leading-tight">
                    {recipe?.name || 'Bio-Lote'}
                  </p>
                  <p className={`text-[10px] font-mono font-bold ${tintedGlass ? 'text-cyan-300' : 'text-indigo-600'}`}>
                    Lote {batch.lotNumber} • Estágio {stepIndex + 1}/{batch.steps.length}
                  </p>
                </div>
              </div>
              <span className={`text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-md border shrink-0 ${
                isContam
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : isConflict
                  ? 'bg-amber-400 text-slate-950 border-amber-500'
                  : tintedGlass
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}>
                {isContam ? 'CONTAM.' : isConflict ? 'COLISÃO' : `${batchYieldLiters.toLocaleString('pt-BR')} L`}
              </span>
            </div>

            <div className="py-2 space-y-1.5 text-[10px]">
              <div className="flex items-center justify-between gap-2">
                <span className={tintedGlass ? 'text-slate-400 font-semibold' : 'text-slate-500 font-semibold'}>Equipamento:</span>
                <span className="font-bold truncate">{asset.name} ({step.scaleType})</span>
              </div>
              <div className="flex items-center justify-between gap-2 font-mono">
                <span className={tintedGlass ? 'text-slate-400 font-sans font-semibold' : 'text-slate-500 font-sans font-semibold'}>OP da Etapa:</span>
                <span className="font-extrabold">{stageOp}</span>
              </div>
              {step.parentOpNumber && (
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className={tintedGlass ? 'text-slate-400 font-sans font-semibold' : 'text-slate-500 font-sans font-semibold'}>OP Consumida:</span>
                  <span className={tintedGlass ? 'text-emerald-300 font-bold' : 'text-emerald-700 font-bold'}>{step.parentOpNumber}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 font-mono">
                <span className={tintedGlass ? 'text-slate-400 font-sans font-semibold' : 'text-slate-500 font-sans font-semibold'}>Entrada:</span>
                <span className="font-bold">{formatFullDate(step.startDateTime)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 font-mono">
                <span className={tintedGlass ? 'text-slate-400 font-sans font-semibold' : 'text-slate-500 font-sans font-semibold'}>Saída:</span>
                <span className="font-bold">{formatFullDate(step.endDateTime)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 font-mono">
                <span className={tintedGlass ? 'text-slate-400 font-sans font-semibold' : 'text-slate-500 font-sans font-semibold'}>Processo + CIP:</span>
                <span className="font-extrabold">{step.durationHours}h + {setupHours}h Setup</span>
              </div>
            </div>

            <div className={`pt-1.5 border-t text-[9px] font-semibold flex items-center justify-between ${
              tintedGlass ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-500'
            }`}>
              <span>Rota completa destacada no Gantt</span>
              <span className={tintedGlass ? 'text-cyan-300 font-bold' : 'text-indigo-600 font-bold'}>Clique para intervir</span>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* INSPECTION OVERLAY PANEL MODAL / DETAIL DRAWER */}
      {selectedBlock && typeof document !== 'undefined' && createPortal(
        <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[9999] p-4 font-sans" id="details-modal">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              {/* Header */}
              <div className={`px-6 py-4 border-b text-white flex justify-between items-center shrink-0 ${
                selectedBlock.type === 'preventative' 
                  ? 'bg-stone-950' 
                  : (COLOR_OPTIONS.find(o => o.value === selectedBlock.product?.color)?.bg || 'bg-slate-900')
              }`}>
                <div>
                  <span className="text-[10px] font-black tracking-widest uppercase opacity-75">
                    {selectedBlock.type === 'preventative' ? 'Janela de Bloqueio Físico' : 'Ficha de Produção - PCP'}
                  </span>
                  <h3 className="font-bold text-base">
                    {selectedBlock.type === 'preventative' 
                      ? selectedBlock.preventative?.description 
                      : `${selectedBlock.batch?.lotNumber} - ${selectedBlock.product?.name}`
                    }
                  </h3>
                </div>
                <button 
                  onClick={() => setSelectedBlock(null)}
                  className="text-white bg-white/10 hover:bg-white/20 rounded px-2 py-1 text-xs font-semibold cursor-pointer"
                >
                  Fechar
                </button>
              </div>

              {/* Body */}
              <div className="p-6 space-y-4 text-xs text-slate-700 overflow-y-auto flex-1">
                
                {selectedBlock.type === 'batch-step' && selectedBlock.batch && selectedBlock.stepIndex !== undefined && (
                  <div className="space-y-4">
                    
                    {/* Process details */}
                    <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest block">Lote O.P.</span>
                        {isEditingLotNumber ? (
                          <div className="flex items-center gap-1 mt-1">
                            <input
                              type="text"
                              value={editedLotNumber}
                              onChange={(e) => setEditedLotNumber(e.target.value)}
                              className="px-2 py-1 bg-white border border-indigo-400 rounded font-mono font-bold text-xs text-slate-900 w-full focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              placeholder="Nova OP/Lote"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={handleSaveLotNumber}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold transition-colors cursor-pointer shrink-0 flex items-center gap-0.5"
                              title="Salvar novo número da OP"
                            >
                              <Check size={12} /> Salvar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-sm font-bold text-slate-800 font-mono">{selectedBlock.batch.lotNumber}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditedLotNumber(selectedBlock.batch!.lotNumber);
                                setIsEditingLotNumber(true);
                              }}
                              className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                              title="Editar número da Ordem de Produção (OP)"
                            >
                              <Edit3 size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest block">Fórmula Ativa & Volume do Lote</span>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-sm font-bold text-slate-800">{selectedBlock.product?.name}</span>
                          {selectedBlock.batch.isContaminated ? (
                            <span className="text-[10px] font-mono font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                              0 L (Contaminado)
                            </span>
                          ) : (
                            <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded" title="Volume real gerado determinado pela capacidade do reator alocado">
                              {getBatchYield(selectedBlock.batch, selectedBlock.product, customAssets || envaseLinesCount).toLocaleString('pt-BR')} L
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Active step details */}
                    <div className="space-y-3">
                      <h4 className="font-bold text-slate-700 text-xs border-b border-slate-100 pb-1 uppercase tracking-wider">Status do Estágio Atual</h4>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-medium">
                        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                          <span className="text-[9px] uppercase font-bold text-slate-400 block">Equipamento / Instalação</span>
                          <span className="font-bold text-slate-800 text-xs">{selectedBlock.asset?.name}</span>
                        </div>

                        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                          <span className="text-[9px] uppercase font-bold text-slate-400 block">Duração Estimada</span>
                          <span className="font-bold font-mono text-slate-800 text-xs">
                            {selectedBlock.batch.steps[selectedBlock.stepIndex].durationHours} horas
                          </span>
                        </div>
                      </div>

                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[9px] uppercase font-bold text-slate-400 block">Horário Entrada / Inoculação</span>
                          <span className="font-bold text-slate-800 text-[11px] font-mono">
                            {formatFullDate(selectedBlock.batch.steps[selectedBlock.stepIndex].startDateTime)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[9px] uppercase font-bold text-slate-400 block">Horário Saída / Transferência</span>
                          <span className="font-bold text-slate-800 text-[11px] font-mono">
                            {formatFullDate(selectedBlock.batch.steps[selectedBlock.stepIndex].endDateTime)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Complete recipe track mapping */}
                    <div className="space-y-2">
                      <h4 className="font-bold text-slate-700 text-xs border-b border-slate-100 pb-1 uppercase tracking-wider">Metas da Rota do Lote</h4>
                      <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                        {selectedBlock.batch.steps.map((st, i) => {
                          const isCurrent = i === selectedBlock.stepIndex;
                          const assetName = fullAssetsList.find(a => a.id === normalizeAssetId(st.assetId, envaseLinesCount))?.name || st.assetId || 'N/A';

                          return (
                            <div
                              key={i}
                              className={`flex flex-col gap-1 p-2 rounded text-[10px] ${
                                isCurrent 
                                  ? 'bg-slate-900 text-white font-bold shadow-xs' 
                                  : 'bg-slate-50 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono font-bold">Estágio {i + 1}: {st.scaleType}</span>
                                <span className="font-bold">{assetName} ({st.durationHours}h)</span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between font-mono text-[9px] border-t border-slate-200/40 pt-1 mt-0.5 gap-2">
                                <span className={isCurrent ? "text-amber-300 font-extrabold" : "text-indigo-600 font-bold"}>
                                  OP Etapa: <strong>{st.opNumber || `${selectedBlock.batch?.lotNumber || ''}-${st.scaleType}`}</strong>
                                </span>
                                {st.parentOpNumber && (
                                  <span className={`flex items-center gap-1 ${isCurrent ? "text-emerald-300 font-medium" : "text-slate-500 font-medium"}`} title="Ordem da etapa anterior consumida/empenhada nesta escala">
                                    <Link2 size={10} /> Consumiu: {st.parentOpNumber}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* GESTÃO DE DESVIOS E INTERVENÇÕES EM TEMPO REAL */}
                    <div className="mt-4 border-t border-slate-200 pt-4 space-y-4">
                      <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5 bg-slate-50 p-2 rounded">
                        <Sliders size={14} className="text-slate-600 animate-pulse" />
                        Intervenções & Gestão de Desvios (PCP)
                      </h4>

                      {selectedBlock.batch.isContaminated ? (
                        <div className="p-3 bg-slate-100 rounded-xl border border-slate-300 space-y-2 text-slate-700">
                          <div className="flex items-center gap-1.5 text-rose-600 font-extrabold text-[10px] uppercase tracking-widest">
                            <Ban size={13} /> Lote Interrompido por Contaminação
                          </div>
                          <p className="text-[10px] leading-relaxed">
                            Este lote foi congelado no estágio <span className="font-bold">{selectedBlock.batch.steps[selectedBlock.batch.contaminatedStepIndex ?? 0]?.scaleType}</span>.
                          </p>
                          <div className="text-[9px] font-mono bg-slate-200/50 p-2 rounded leading-normal border border-slate-200">
                            <strong>Motivo:</strong> {selectedBlock.batch.contaminationReason}<br />
                            <strong>Observações:</strong> {selectedBlock.batch.contaminationNotes}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex gap-1.5 justify-center border-b border-slate-100 pb-3 font-mono">
                            <button 
                              type="button"
                              onClick={() => setDeviationMode(deviationMode === 'delay' ? 'none' : 'delay')}
                              className={`flex-1 px-2.5 py-2 rounded-lg font-bold text-[9px] uppercase border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                deviationMode === 'delay' 
                                  ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm' 
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Timer size={12} /> Ajustar Horário
                            </button>
                            <button 
                              type="button"
                              onClick={() => setDeviationMode(deviationMode === 'route-swap' ? 'none' : 'route-swap')}
                              className={`flex-1 px-2.5 py-2 rounded-lg font-bold text-[9px] uppercase border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                deviationMode === 'route-swap' 
                                  ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm' 
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowLeftRight size={12} /> Trocar Vaso
                            </button>
                            <button 
                              type="button"
                              onClick={() => setDeviationMode(deviationMode === 'contamination' ? 'none' : 'contamination')}
                              className={`flex-1 px-2.5 py-2 rounded-lg font-bold text-[9px] uppercase border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                deviationMode === 'contamination' 
                                  ? 'bg-rose-600 text-white border-rose-700 shadow-sm' 
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Biohazard size={12} /> Contaminar
                            </button>
                          </div>

                          {deviationMode === 'delay' && (
                            <div className="space-y-3 p-3.5 bg-amber-50/50 rounded-xl border border-amber-200 text-xs animate-fadeIn">
                              <span className="font-extrabold text-amber-800 uppercase text-[9px] tracking-wide flex items-center gap-1">
                                <Timer size={12} /> Ajustar Horário / Registrar Atraso
                              </span>
                              
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Novo Início da Etapa</label>
                                  <input 
                                    type="datetime-local"
                                    value={delayInputStart}
                                    onChange={(e) => {
                                      setDelayInputStart(e.target.value);
                                      const orig = new Date(selectedBlock.batch!.steps[selectedBlock.stepIndex!].startDateTime).getTime();
                                      const next = new Date(e.target.value).getTime();
                                      setDelayHoursSecas(Number(((next - orig) / (1000 * 60 * 60)).toFixed(1)));
                                    }}
                                    className="w-full mt-1 px-2 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-slate-800"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Somar/Subtrair Horas (Secas)</label>
                                  <input 
                                    type="number"
                                    step="0.5"
                                    value={delayHoursSecas}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setDelayHoursSecas(val);
                                      const orig = new Date(selectedBlock.batch!.steps[selectedBlock.stepIndex!].startDateTime);
                                      const next = new Date(orig.getTime() + val * 60 * 60 * 1000);
                                      setDelayInputStart(formatToDateTimeInput(next));
                                    }}
                                    className="w-full mt-1 px-2 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-center text-slate-800"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Motivo Principal do Desvio</label>
                                <input 
                                  type="text"
                                  list="suggested-reasons-delay"
                                  value={deviationReason}
                                  onChange={(e) => setDeviationReason(e.target.value)}
                                  placeholder="Digite ou selecione o motivo do desvio..."
                                  className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-300 rounded font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-amber-500"
                                />
                                <datalist id="suggested-reasons-delay">
                                  {delaySuggestions.map((sug, idx) => (
                                    <option key={idx} value={sug} />
                                  ))}
                                </datalist>
                              </div>

                              <div>
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Notas Explicativas / Justificativa</label>
                                <textarea
                                  value={deviationNotes}
                                  onChange={(e) => setDeviationNotes(e.target.value)}
                                  placeholder="Descreva os detalhes da alteração (campo obrigatório)..."
                                  className="w-full mt-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded min-h-16 text-slate-700"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={handleApplyDelay}
                                disabled={!deviationReason || !deviationNotes.trim()}
                                className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold py-2 rounded-lg text-xs transition-colors cursor-pointer"
                              >
                                Aplicar Deslocamento (+ Efeito Cascata)
                              </button>
                            </div>
                          )}

                          {deviationMode === 'route-swap' && (
                            <div className="space-y-3 p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-200 text-xs animate-fadeIn">
                              <span className="font-extrabold text-indigo-900 uppercase text-[9px] tracking-wide flex items-center gap-1">
                                <ArrowLeftRight size={12} /> Troca de Rota / Realocação de Vaso
                              </span>

                              <div>
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Escolha Novo Equipamento Compatível ({selectedBlock.batch.steps[selectedBlock.stepIndex].scaleType})</label>
                                <select 
                                  value={swapAssetId}
                                  onChange={(e) => setSwapAssetId(e.target.value)}
                                  className="w-full mt-1 px-2 py-1.5 bg-white border border-slate-300 rounded font-semibold text-slate-700 cursor-pointer font-mono"
                                >
                                  {getCompatibleAssetsForScale(
                                    fullAssetsList,
                                    selectedBlock.batch!.steps[selectedBlock.stepIndex!].scaleType
                                  ).map(a => {
                                    const overlap = isAssetBusy(
                                      a.id, 
                                      selectedBlock.batch!.steps[selectedBlock.stepIndex!].startDateTime, 
                                      selectedBlock.batch!.steps[selectedBlock.stepIndex!].endDateTime, 
                                      selectedBlock.batch!.id,
                                      selectedBlock.batch!.steps[selectedBlock.stepIndex!].scaleType
                                    );
                                    return (
                                      <option key={a.id} value={a.id}>
                                        {a.name} {overlap ? '(OCUPADO)' : '(DISPONÍVEL)'}
                                      </option>
                                    );
                                  })}
                                </select>
                              </div>

                              <div>
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Motivo Principal da Alteração</label>
                                <input 
                                  type="text"
                                  list="suggested-reasons-swap"
                                  value={deviationReason}
                                  onChange={(e) => setDeviationReason(e.target.value)}
                                  placeholder="Digite ou selecione o motivo da troca de ativo..."
                                  className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-300 rounded font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                                <datalist id="suggested-reasons-swap">
                                  {swapSuggestions.map((sug, idx) => (
                                    <option key={idx} value={sug} />
                                  ))}
                                </datalist>
                              </div>

                              <div>
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Notas Explicativas / Justificativa</label>
                                <textarea
                                  value={deviationNotes}
                                  onChange={(e) => setDeviationNotes(e.target.value)}
                                  placeholder="Insira o motivo operacional da mudança de ativo..."
                                  className="w-full mt-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded min-h-16 text-slate-700"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={handleApplyRouteSwap}
                                disabled={!deviationReason || !deviationNotes.trim()}
                                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2 rounded-lg text-xs transition-colors cursor-pointer"
                              >
                                Confirmar Troca de Rota Operacional
                              </button>
                            </div>
                          )}

                          {deviationMode === 'contamination' && (
                            <div className="space-y-3 p-3.5 bg-rose-50/70 rounded-xl border border-rose-200 text-xs animate-fadeIn text-slate-800">
                              <span className="font-extrabold text-rose-900 uppercase text-[9px] tracking-wide flex items-center gap-1">
                                <Biohazard size={12} /> Declarar Contaminação do Lote
                              </span>
                              <p className="text-[10px] text-rose-600 leading-relaxed font-semibold">
                                Atenção: Ao registrar contaminação, este lote será <strong className="text-rose-700">congelado definitivamente no estágio atual</strong>. Todas as etapas posteriores agendadas em reatores/envase serão deletadas imediatamente, abrindo espaço para novos agendamentos da planta!
                              </p>

                              <div>
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Origem da Contaminação</label>
                                <input 
                                  type="text"
                                  list="suggested-reasons-contamination"
                                  value={deviationReason}
                                  onChange={(e) => setDeviationReason(e.target.value)}
                                  placeholder="Digite ou selecione a causa..."
                                  className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-300 rounded font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500"
                                />
                                <datalist id="suggested-reasons-contamination">
                                  {contaminationSuggestions.map((sug, idx) => (
                                    <option key={idx} value={sug} />
                                  ))}
                                </datalist>
                              </div>

                              <div>
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Estudo de Causa / Anotações</label>
                                <textarea
                                  value={deviationNotes}
                                  onChange={(e) => setDeviationNotes(e.target.value)}
                                  placeholder="Ações corretivas emergenciais e detalhes..."
                                  className="w-full mt-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded min-h-16 text-slate-700"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={handleApplyContamination}
                                disabled={!deviationReason || !deviationNotes.trim()}
                                className="w-full bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2 rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                              >
                                <Biohazard size={14} /> Interromper e Declarar Contaminação
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions inside modal */}
                    <div className="pt-4 border-t border-slate-200 flex justify-between items-center gap-2">
                      <span className="text-[9px] text-slate-400 font-bold font-mono">
                        Ref: {selectedBlock.batch.id.slice(0, 8)}
                      </span>
                      <button
                        onClick={async () => {
                          const lotNum = selectedBlock.batch?.lotNumber || '';
                          const accepted = await confirmAction({
                            title: `Desprogramar Lote ${lotNum}`,
                            description: `Deseja realmente apagar e desprogramar todas as etapas do lote ${lotNum} do cronograma?`,
                            confirmLabel: 'Desprogramar Lote',
                            variant: 'danger'
                          });
                          if (accepted) {
                            onDeleteBatch(selectedBlock.batch?.id || '');
                            setSelectedBlock(null);
                            notify(`Lote ${lotNum} removido do cronograma.`, 'info', 'Lote desprogramado');
                          }
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <Trash2 size={12} /> Desprogramar Lote Completo
                      </button>
                    </div>
                  </div>
                )}

                {selectedBlock.type === 'preventative' && selectedBlock.preventative && (
                  <div className="space-y-4">
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Ativo Bloqueado</span>
                        <span className="text-sm font-extrabold text-slate-800">{selectedBlock.asset?.name}</span>
                      </div>

                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Motivo / Descrição</span>
                        <span className="text-xs font-semibold text-slate-700 tracking-tight block mt-1 uppercase">
                          {selectedBlock.preventative.description}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200 font-mono">
                      <div>
                        <span className="text-[9px] font-bold text-slate-400 font-sans block">Início da Manutenção</span>
                        <span className="font-bold text-slate-800 text-[11px]">
                          {formatFullDate(selectedBlock.preventative.startDateTime)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold text-slate-400 font-sans block">Final da Manutenção</span>
                        <span className="font-bold text-slate-800 text-[11px]">
                          {formatFullDate(selectedBlock.preventative.endDateTime)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex justify-end">
                      <button
                        onClick={async () => {
                          const assetLabel = selectedBlock.asset?.name || 'ativo';
                          const accepted = await confirmAction({
                            title: `Liberar ${assetLabel}`,
                            description: `Deseja encerrar e remover o bloqueio de manutenção preventiva em "${assetLabel}"?`,
                            confirmLabel: 'Liberar Equipamento',
                            variant: 'warning'
                          });
                          if (accepted) {
                            onDeletePreventative(selectedBlock.preventative?.id || '');
                            setSelectedBlock(null);
                            notify(`Bloqueio preventivo removido de ${assetLabel}.`, 'success', 'Equipamento liberado');
                          }
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 bg-stone-900 text-amber-400 border border-stone-800 hover:bg-stone-800 rounded-lg font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} /> Liberar Vaso (Liberar Ativo)
                      </button>
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* FLOATING ACTION ALARMS FOR DELAY COLLISIONS */}
      {conflictingStepsList.length > 0 && dismissedCollisionKey !== collisionSignature && typeof document !== 'undefined' && createPortal(
        <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
          <div 
            className="fixed bottom-6 right-6 z-[9990] max-w-sm bg-rose-50 border-2 border-rose-500 rounded-2xl p-4 shadow-2xl font-sans" 
            id="collision-floating-alert"
          >
            <div className="flex items-start gap-3">
              <div className="bg-rose-500 text-white rounded-lg p-1.5 shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-extrabold text-xs text-rose-800 uppercase tracking-wider">Colisão de Agendamento por Atraso</h4>
                  <button
                    type="button"
                    onClick={() => setDismissedCollisionKey(collisionSignature)}
                    className="text-rose-500 hover:text-rose-800 hover:bg-rose-200/70 p-1 rounded-lg transition-colors cursor-pointer shrink-0 -mt-1 -mr-1"
                    title="Fechar aviso"
                    aria-label="Fechar aviso de colisão"
                  >
                    <X size={15} />
                  </button>
                </div>
                <p className="text-[10px] text-rose-600 leading-normal font-semibold">
                  O realinhamento/delay de lotes gerou sobreposição com outros lotes ou manutenções:
                </p>
                <div className="max-h-32 overflow-y-auto space-y-1.5 pt-1 pr-1 border-t border-rose-200 mt-1">
                  {conflictingStepsList.map((c, i) => (
                    <div key={i} className="text-[9px] font-mono text-rose-700 bg-rose-100/50 p-2 rounded border border-rose-200">
                      Lote <span className="font-extrabold">{c.batch.lotNumber}</span> • {c.step.scaleType}<br />
                      no Ativo <span className="font-extrabold text-rose-800">{c.assetName}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* QUICK SCHEDULE MODAL ON TIMELINE CLICK */}
      {quickScheduleData && typeof document !== 'undefined' && (() => {
        const recipe = recipes.find(r => r.id === quickScheduleData.recipeId) || recipes[0];
        if (!recipe) return null;

        const anchorTargetDate = quickScheduleData.customStartStr 
          ? new Date(quickScheduleData.customStartStr) 
          : quickScheduleData.clickedDate;

        let inoculationStartDate: Date;
        if (quickScheduleData.anchorMode === 'inoculation') {
          inoculationStartDate = anchorTargetDate;
        } else if (quickScheduleData.anchorMode === 'envase') {
          inoculationStartDate = getInoculationDateForAnchoredScale(recipe, 'Envase', anchorTargetDate, 0);
        } else {
          inoculationStartDate = getInoculationDateForAnchoredScale(recipe, quickScheduleData.asset.scaleType, anchorTargetDate, 0);
        }

        const pad = (n: number) => String(n).padStart(2, '0');
        const inoculationIsoStr = `${inoculationStartDate.getFullYear()}-${pad(inoculationStartDate.getMonth() + 1)}-${pad(inoculationStartDate.getDate())}T${pad(inoculationStartDate.getHours())}:${pad(inoculationStartDate.getMinutes())}`;

        const anchoredStepIndex = quickScheduleData.anchorMode === 'clicked_asset'
          ? recipe.steps.findIndex(s => s.scaleType === quickScheduleData.asset.scaleType || areScalesCompatible(s.scaleType, quickScheduleData.asset.scaleType))
          : -1;

        const manualAllocMap = anchoredStepIndex >= 0
          ? { [String(anchoredStepIndex)]: quickScheduleData.asset.id }
          : undefined;

        const previewSteps = calculateProductionTimeline(
          recipe,
          inoculationIsoStr,
          0,
          batches,
          preventatives,
          manualAllocMap,
          undefined,
          setupTimes,
          envaseLinesCount,
          customAssets
        );

        const conflictingPreviewIndices = previewSteps
          .map((st, idx) =>
            isAssetBusy(
              normalizeAssetId(st.assetId, envaseLinesCount),
              st.startDateTime,
              st.endDateTime,
              '',
              st.scaleType
            ) ? idx : -1
          )
          .filter(idx => idx >= 0);

        const handleConfirmSchedule = async () => {
          if (conflictingPreviewIndices.length > 0) {
            const ok = await confirmAction({
              title: 'Colisão de Ocupação Detectada',
              description: `Atenção: ${conflictingPreviewIndices.length} etapa(s) desta rota colidem com lotes ou preventivas já programados (incluindo Setup/CIP). Deseja forçar o encaixe mesmo assim?`,
              confirmLabel: 'Forçar Encaixe',
              variant: 'warning'
            });
            if (!ok) return;
          }

          const newBatchId = `batch-${Date.now()}`;
          const newBatchNumber = quickScheduleData.opNumber.trim() || `OP-${Math.floor(1000 + Math.random() * 9000)}`;

          const stepsWithOps = assignStepOpNumbers(previewSteps, newBatchNumber);

          const newBatch: Batch = {
            id: newBatchId,
            productId: recipe.id,
            lotNumber: newBatchNumber,
            startDateTime: previewSteps[0].startDateTime,
            transferIntervalHours: 0,
            steps: stepsWithOps
          };

          onUpdateBatches([...batches, newBatch]);
          setQuickScheduleData(null);
          notify(`Lote ${newBatchNumber} (${recipe.name}) programado diretamente no Gantt.`, 'success', 'Lote encaixado');
        };

        return createPortal(
          <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in font-sans">
              <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="bg-slate-900 text-white p-4 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-indigo-600 rounded-lg text-white">
                      <Sparkles size={18} />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm tracking-tight flex items-center gap-1.5">
                        Programar Lote a partir do Gantt
                      </h3>
                      <span className="text-[10px] text-slate-400 font-mono">
                        Vaso Selecionado: <strong className="text-amber-300 font-bold">{quickScheduleData.asset.name}</strong> ({quickScheduleData.asset.scaleType})
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickScheduleData(null)}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Body */}
                <div className="p-5 space-y-4 overflow-y-auto text-xs text-slate-700 flex-1">
                  {/* Product Selection */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Selecione a Fórmula / Produto
                    </label>
                    <select
                      value={quickScheduleData.recipeId}
                      onChange={(e) => setQuickScheduleData(prev => prev ? { ...prev, recipeId: e.target.value } : null)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      {recipes.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.name} (Rendimento: {r.yieldPerBatch.toLocaleString('pt-BR')} L)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* OP Number input */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Número da Ordem (OP)
                      </label>
                      <input
                        type="text"
                        value={quickScheduleData.opNumber}
                        onChange={(e) => setQuickScheduleData(prev => prev ? { ...prev, opNumber: e.target.value } : null)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500"
                        placeholder="ex: OP-9040"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Data/Hora Clicada
                      </label>
                      <input
                        type="datetime-local"
                        value={quickScheduleData.customStartStr || formatToDateTimeInput(quickScheduleData.clickedDate)}
                        onChange={(e) => setQuickScheduleData(prev => prev ? { ...prev, customStartStr: e.target.value } : null)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl font-mono font-bold text-slate-800 text-[11px]"
                      />
                    </div>
                  </div>

                  {/* Anchor Mode Options */}
                  <div className="space-y-1.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Modo de Encaixe e Calibração da Cascata
                    </label>
                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 text-[11px]">
                        <input
                          type="radio"
                          name="anchorMode"
                          checked={quickScheduleData.anchorMode === 'clicked_asset'}
                          onChange={() => setQuickScheduleData(prev => prev ? { ...prev, anchorMode: 'clicked_asset' } : null)}
                          className="text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          Ancorar etapa no vaso clicado (<strong className="text-indigo-700">{quickScheduleData.asset.name}</strong>)
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 text-[11px]">
                        <input
                          type="radio"
                          name="anchorMode"
                          checked={quickScheduleData.anchorMode === 'inoculation'}
                          onChange={() => setQuickScheduleData(prev => prev ? { ...prev, anchorMode: 'inoculation' } : null)}
                          className="text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          Iniciar Inoculação (Erlenmeyer) neste horário
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 text-[11px]">
                        <input
                          type="radio"
                          name="anchorMode"
                          checked={quickScheduleData.anchorMode === 'envase'}
                          onChange={() => setQuickScheduleData(prev => prev ? { ...prev, anchorMode: 'envase' } : null)}
                          className="text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          Concluir/Iniciar Envase neste horário (Cálculo Regressivo)
                        </span>
                      </label>
                    </div>
                  </div>

                  {conflictingPreviewIndices.length > 0 && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-700 font-semibold flex items-center gap-2">
                      <AlertTriangle size={14} className="shrink-0 text-rose-600" />
                      <span>
                        Atenção: {conflictingPreviewIndices.length} etapa(s) desta rota colidem com ocupações ou preventivas existentes neste horário.
                      </span>
                    </div>
                  )}

                  {/* Live Cascade Preview */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Clock size={12} /> Prévia da Rota em Cascata ({previewSteps.length} Estágios)
                      </span>
                      <span className="text-[10px] font-mono text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded">
                        Inoculação: {formatShortDate(previewSteps[0].startDateTime)}
                      </span>
                    </div>

                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {previewSteps.map((st, idx) => {
                        const isAnchoredStep = idx === anchoredStepIndex;
                        const hasStepConflict = conflictingPreviewIndices.includes(idx);
                        const assetName = fullAssetsList.find(a => a.id === normalizeAssetId(st.assetId, envaseLinesCount))?.name || 'Automático';

                        return (
                          <div
                            key={idx}
                            className={`p-2 rounded-lg text-[10px] flex items-center justify-between font-mono ${
                              hasStepConflict
                                ? 'bg-rose-50 border border-rose-300 text-rose-800 font-bold'
                                : isAnchoredStep
                                ? 'bg-indigo-900 text-white font-extrabold shadow-sm ring-1 ring-indigo-400'
                                : 'bg-slate-50 border border-slate-200 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold">{st.scaleType}</span>
                              {isAnchoredStep && (
                                <span className="bg-amber-400 text-slate-950 text-[8px] font-black uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                  <MapPin size={9} /> Vaso Clicado
                                </span>
                              )}
                              {hasStepConflict && (
                                <span className="bg-rose-600 text-white text-[8px] font-black uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                  <AlertTriangle size={9} /> Ocupado
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              <span>{assetName}</span>
                              <span className={isAnchoredStep && !hasStepConflict ? 'text-amber-200' : 'text-slate-500'}>
                                {formatShortDate(st.startDateTime)} ➔ {formatShortDate(st.endDateTime)} ({st.durationHours}h)
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuickScheduleData(null)}
                    className="px-4 py-2 text-slate-600 font-semibold hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>

                  <button
                    type="button"
                    onClick={handleConfirmSchedule}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <Sparkles size={15} /> Confirmar e Encaixar Lote no Gantt
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* CROP SEASONS MULTI-YEAR COMPARISON MODAL */}
      {showCropSeasonsModal && typeof document !== 'undefined' && createPortal(
        <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[9999] p-4 font-sans" id="crop-seasons-modal">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 size={20} className="text-indigo-400" />
                  <h3 className="font-bold text-base">Comparativo Plurianual de Safras (Histórico & Futuro)</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCropSeasonsModal(false)}
                  className="text-slate-400 hover:text-white p-1 rounded transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                <p className="text-xs text-slate-600 font-medium">
                  Consolidado histórico de volume válido produzido e quantidade de lotes sequenciados em cada Safra Industrial:
                </p>

                <div className="space-y-3">
                  {availableYears.map(yr => {
                    const yearBatches = batches.filter(b => {
                      if (b.isContaminated) return false;
                      const rec = recipes.find(r => r.id === b.productId);
                      const mainStep = getConclusiveStep(b, rec);
                      if (!mainStep) return false;
                      const d = new Date(mainStep.startDateTime);
                      return d.getFullYear() === yr;
                    });

                    const isCurrent = yr === now.getFullYear();
                    const isPast = yr < now.getFullYear();
                    const totalVol = yearBatches.reduce((acc, b) => {
                      const rec = recipes.find(r => r.id === b.productId);
                      return acc + getBatchYield(b, rec, customAssets || envaseLinesCount);
                    }, 0);

                    return (
                      <div key={yr} className={`p-4 rounded-xl border flex items-center justify-between transition-all ${
                        isCurrent
                          ? 'bg-indigo-50/70 border-indigo-300 shadow-2xs'
                          : isPast
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-emerald-50/50 border-emerald-200'
                      }`}>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm font-mono text-slate-800">Safra {yr}</span>
                            {isCurrent && (
                              <span className="px-2 py-0.5 bg-indigo-600 text-white rounded text-[10px] font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" /> Safra Ativa
                              </span>
                            )}
                            {isPast && (
                              <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold flex items-center gap-1">
                                <Lock size={10} /> Encerrada
                              </span>
                            )}
                            {!isCurrent && !isPast && (
                              <span className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-bold flex items-center gap-1">
                                <Sparkles size={10} /> Futura
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-medium text-slate-500">
                            {yearBatches.length} lote(s) válidos programados
                          </span>
                        </div>

                        <div className="text-right font-mono">
                          <span className="text-base font-extrabold text-slate-900 block">
                            {totalVol.toLocaleString('pt-BR')} L
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectYear(yr);
                              setShowCropSeasonsModal(false);
                            }}
                            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-900 hover:underline cursor-pointer"
                          >
                            Abrir Safra no Gantt &rarr;
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowCropSeasonsModal(false)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export default React.memo(GanttTimeline);
