'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTenant } from '@/context/tenant-context';
import { ProductRecipe, Batch, Preventative, COLOR_OPTIONS, ScaleType, ShiftConfig, PlanningErrorLog, Shift, DeviationLog } from './types';
import { INITIAL_RECIPES, INITIAL_PREVENTATIVES, INITIAL_DEVIATIONS, getInitialBatches } from './data/mockData';
import {
  generateAutomaticPlanning,
  calculateProductionTimeline,
  formatFullDate,
  StartTimeSuggestion,
  ProductSuggestionDetail,
  getInoculationDateFromEnvaseStart,
  getBatchYield,
  assignStepOpNumbers,
  getConclusiveStep,
  getEffectiveSetupHours
} from './utils/timeline';
import GanttTimeline from './components/GanttTimeline';
import BatchForm from './components/BatchForm';
import ProductForm from './components/ProductForm';
import PreventativeForm from './components/PreventativeForm';
import IndustrialAssetsManager from './components/IndustrialAssetsManager';
import { AlertTriangle, Calendar, PlayCircle, Layers, ShieldX, AlertOctagon, CheckCircle, Database, RefreshCw, XCircle, Trash2, Clock, CalendarDays, Sliders, ChevronUp, ChevronDown, X, CloudCheck } from 'lucide-react';
import { getAssetsPool, normalizeAssetId, FactoryScaleCounts, DEFAULT_SCALE_COUNTS, Asset } from './types';
import { getSafeStorage, setSafeStorage, removeSafeStorage } from './utils/storage';
import { useTenantStorage } from '@/hooks/use-tenant-storage';

const DEFAULT_SCALE_LABELS_MAP: Record<ScaleType, string> = {
  'Erlenmeyer': 'Rotas Erlenmeyer',
  'Balão': 'Rotas Balão',
  '100L': 'Biorreatores 100L',
  '500L': 'Biorreatores 500L',
  '3000_5000L': 'Biorreatores 3.000L / 5.000L',
  'Envase': 'Linhas de Envase / Máquinas'
};

export default function BacterialGanttModule() {
  const { currentTenant } = useTenant();

  // Tabs: 'gantt' | 'batch' | 'product' | 'preventatives' | 'deviations'
  const [activeTab, setActiveTab] = useState<'gantt' | 'batch' | 'product' | 'preventatives' | 'deviations'>('gantt');
  const [tintedGlass, setTintedGlass] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('aptis_tinted_glass_mode');
    if (saved !== null) {
      setTintedGlass(saved === 'true');
    }
    const handleModeChange = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      setTintedGlass(customEvent.detail);
    };
    window.addEventListener('aptis-glass-mode-change', handleModeChange);
    return () => window.removeEventListener('aptis-glass-mode-change', handleModeChange);
  }, []);

  // Core application states loaded from Supabase multi-tenant persistence with instant local cache
  const [recipes, setRecipes] = useTenantStorage<ProductRecipe[]>('bacterial-gantt', 'recipes', INITIAL_RECIPES);
  const [batches, setBatches] = useTenantStorage<Batch[]>('bacterial-gantt', 'batches', getInitialBatches);
  const [preventatives, setPreventatives] = useTenantStorage<Preventative[]>('bacterial-gantt', 'preventatives', INITIAL_PREVENTATIVES);
  const [deviations, setDeviations] = useTenantStorage<DeviationLog[]>('bacterial-gantt', 'deviations', INITIAL_DEVIATIONS);
  const [scaleCounts, setScaleCounts] = useTenantStorage<FactoryScaleCounts>('bacterial-gantt', 'scale_counts', DEFAULT_SCALE_COUNTS);
  const [customScalesList, setCustomScalesList] = useTenantStorage<string[]>('bacterial-gantt', 'custom_scales_list', []);
  const [customScaleLabels, setCustomScaleLabels] = useTenantStorage<Record<ScaleType, string>>('bacterial-gantt', 'custom_scale_labels', DEFAULT_SCALE_LABELS_MAP);
  const [focusDateRequest, setFocusDateRequest] = useState<{ dateIso: string; token: number } | null>(null);

  const [envaseLinesCount, setEnvaseLinesCount] = useState<number>(3);

  useEffect(() => {
    const dynamicEnvase = customAssets.filter(a => a.scaleType === 'Envase').length;
    setEnvaseLinesCount(dynamicEnvase > 0 ? dynamicEnvase : (scaleCounts.envaseCount || 3));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scaleCounts.envaseCount]);

  const handleUpdateScaleCount = (scale: keyof FactoryScaleCounts, delta: number) => {
    setScaleCounts(prev => {
      const current = prev[scale] || 0;
      const nextVal = Math.max(0, Math.min(30, current + delta));
      return { ...prev, [scale]: nextVal };
    });
  };

  const [customAssets, setCustomAssets] = useTenantStorage<Asset[]>('bacterial-gantt', 'custom_assets', () => getAssetsPool(scaleCounts));

  useEffect(() => {
    const dynamicEnvase = customAssets.filter(a => a.scaleType === 'Envase').length;
    if (dynamicEnvase > 0 && dynamicEnvase !== envaseLinesCount) {
      setEnvaseLinesCount(dynamicEnvase);
    }
  }, [customAssets, envaseLinesCount]);

  const handleUpdateAsset = (id: string, name: string, capacityLiters?: number) => {
    setCustomAssets(prev => prev.map(a => a.id === id ? { ...a, name, capacityLiters: capacityLiters !== undefined ? capacityLiters : a.capacityLiters } : a));
  };

  const handleAddAsset = (scaleType: ScaleType, name?: string, capacityLiters?: number) => {
    setCustomAssets(prev => {
      const existingIds = new Set(prev.map(a => a.id));
      const findUniqueId = (prefix: string, startNum: number, padLen = 0): { id: string; num: number } => {
        let n = startNum;
        while (true) {
          const numStr = padLen > 0 ? String(n).padStart(padLen, '0') : String(n);
          const candidate = `${prefix}${numStr}`;
          if (!existingIds.has(candidate)) {
            return { id: candidate, num: n };
          }
          n++;
        }
      };

      let newId = `${scaleType.toLowerCase().replace(/[^a-z0-9]/g, '-')}-custom-${Date.now()}`;
      let seqNum = prev.filter(a => a.scaleType === scaleType).length + 1;
      let defaultCap = capacityLiters;

      if (scaleType === '3000_5000L') {
        const found = findUniqueId('B', 11, 2);
        newId = found.id;
        seqNum = found.num;
        defaultCap = defaultCap || 5000;
      } else if (scaleType === '500L') {
        const found = findUniqueId('B', 6, 2);
        newId = found.id;
        seqNum = found.num;
        defaultCap = defaultCap || 500;
      } else if (scaleType === '100L') {
        const found = findUniqueId('B', 1, 2);
        newId = found.id;
        seqNum = found.num;
        defaultCap = defaultCap || 100;
      } else if (scaleType === 'Envase') {
        const found = findUniqueId('envase-m', 1, 0);
        newId = found.id;
        seqNum = found.num;
      } else if (scaleType === 'Erlenmeyer') {
        const found = findUniqueId('erlen-r', 0, 0);
        newId = found.id;
        seqNum = found.num;
      } else if (scaleType === 'Balão') {
        const found = findUniqueId('balao-r', 1, 0);
        newId = found.id;
        seqNum = found.num;
      } else {
        const cleanPrefix = `${scaleType.toLowerCase().replace(/[^a-z0-9]/g, '-')}-`;
        const found = findUniqueId(cleanPrefix, 1, 2);
        newId = found.id;
        seqNum = found.num;
      }

      const defaultName =
        name ||
        (scaleType === 'Envase'
          ? `Envase - Máquina ${seqNum}`
          : scaleType === 'Erlenmeyer'
          ? `Erlen - Rota ${seqNum}`
          : scaleType === 'Balão'
          ? `Balão - Rota ${seqNum}`
          : `${newId} (${defaultCap ? (defaultCap >= 1000 ? `${defaultCap / 1000}kL` : `${defaultCap}L`) : 'Novo'})`);

      const newAsset: Asset = {
        id: newId,
        name: defaultName,
        scaleType,
        categoryLabel:
          scaleType === 'Envase'
            ? 'Linha de Envase'
            : scaleType === '3000_5000L'
            ? 'Tanques 3000L/5000L'
            : `Escala ${scaleType}`,
        capacityLiters: defaultCap
      };

      return [...prev, newAsset];
    });
  };

  const handleDeleteAsset = (id: string) => {
    setCustomAssets(prev => prev.filter(a => a.id !== id));
  };

  const handleResetAssets = () => {
    setScaleCounts(DEFAULT_SCALE_COUNTS);
    const defaultPool = getAssetsPool(DEFAULT_SCALE_COUNTS);
    setCustomAssets(defaultPool);
    setCustomScalesList([]);
    setCustomScaleLabels(DEFAULT_SCALE_LABELS_MAP);
    removeSafeStorage('pcp_custom_assets');
  };

  const [setupTimes, setSetupTimes] = useTenantStorage<Record<ScaleType, number>>('bacterial-gantt', 'setup_times', {
    'Erlenmeyer': 0,
    'Balão': 0,
    '100L': 4,
    '500L': 6,
    '3000_5000L': 8,
    'Envase': 4
  });
  const [shiftConfig, setShiftConfig] = useTenantStorage<ShiftConfig>('bacterial-gantt', 'shifts', {
    shifts: [
      { id: 'sh-1', name: '1º Turno (Seg a Sex)', startHour: '06:00', endHour: '14:00', workDays: [1, 2, 3, 4, 5] },
      { id: 'sh-2', name: '1º Turno (Ter a Sáb)', startHour: '06:00', endHour: '14:00', workDays: [2, 3, 4, 5, 6] },
      { id: 'sh-3', name: '2º Turno (Seg a Sex)', startHour: '14:00', endHour: '22:00', workDays: [1, 2, 3, 4, 5] }
    ]
  });
  const [planningErrors, setPlanningErrors] = useState<PlanningErrorLog[]>([]);
  const [planningModeTab, setPlanningModeTab] = useState<'single' | 'mix'>('single');
  const [mixConfig, setMixConfig] = useState<Record<string, { enabled: boolean; volume: number; priority: number }>>({});
  
  const [pendingShiftBypassModalData, setPendingShiftBypassModalData] = useState<{
    outOfShiftBatches: Batch[];
    errors: PlanningErrorLog[];
  } | null>(null);

  const [showConfigPanels, setShowConfigPanels] = useState<boolean>(() => {
    const saved = getSafeStorage('pcp_show_config_panels');
    return saved !== null ? saved === 'true' : true;
  });

  // Start Time Optimization states
  const [showAnalyseModal, setShowAnalyseModal] = useState<boolean>(false);
  const [isAnalysing, setIsAnalysing] = useState<boolean>(false);
  const [analyseResults, setAnalyseResults] = useState<StartTimeSuggestion[]>([]);
  const [analyseMetaVolume, setAnalyseMetaVolume] = useState<number>(0);
  const [restrictToMonth, setRestrictToMonth] = useState<boolean>(false);
  const [useLeadTimePlanning, setUseLeadTimePlanning] = useState<boolean>(false);
  const [hasRunAnalysis, setHasRunAnalysis] = useState<boolean>(false);
  const [analyseProgress, setAnalyseProgress] = useState<number>(0);

  // OP Naming Strategy States
  const [opNamingMode, setOpNamingMode] = useState<'auto' | 'prefix' | 'custom_list'>('auto');
  const [opPrefixInput, setOpPrefixInput] = useState<string>('');
  const [customOpListInput, setCustomOpListInput] = useState<string>('');



  useEffect(() => {
    setSafeStorage('pcp_show_config_panels', String(showConfigPanels));
  }, [showConfigPanels]);

  // Multi-shift management handlers
  const handleUpdateShift = (id: string, updatedFields: Partial<Shift>) => {
    setShiftConfig(prev => {
      const updatedShifts = prev.shifts.map(sh => (sh.id === id ? { ...sh, ...updatedFields } : sh));
      return { shifts: updatedShifts };
    });
  };

  const handleAddShift = () => {
    const newId = 'sh-' + Date.now();
    const newShift = {
      id: newId,
      name: `Turno ${shiftConfig.shifts.length + 1}`,
      startHour: '08:00',
      endHour: '16:00',
      workDays: [1, 2, 3, 4, 5]
    };
    setShiftConfig(prev => ({ shifts: [...prev.shifts, newShift] }));
  };

  const handleDeleteShift = (id: string) => {
    if (shiftConfig.shifts.length <= 1) {
      alert('Atenção: Mantenha pelo menos um turno configurado para operação.');
      return;
    }
    setShiftConfig(prev => ({ shifts: prev.shifts.filter(sh => sh.id !== id) }));
  };



  // Helper to get today's datetime formatted as YYYY-MM-DDTHH:mm
  const getTodayDateTimeStr = (defaultHourStr = '08:00') => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}T${defaultHourStr}`;
  };

  // Planner trigger inputs
  const [targetVolume, setTargetVolume] = useState<number>(15000);
  const [plannerRecipeId, setPlannerRecipeId] = useState<string>('');
  const [plannerStart, setPlannerStart] = useState<string>(() => getTodayDateTimeStr('08:00'));

  // Update default planner recipe when recipes list loads
  useEffect(() => {
    if (recipes.length > 0 && (!plannerRecipeId || !recipes.some(r => r.id === plannerRecipeId))) {
      setPlannerRecipeId(recipes[0].id);
    }
  }, [recipes, plannerRecipeId]);

  useEffect(() => {
    if (recipes.length > 0) {
      setMixConfig(prev => {
        const next = { ...prev };
        recipes.forEach((r, idx) => {
          if (!next[r.id]) {
            next[r.id] = {
              enabled: false,
              volume: r.yieldPerBatch * 3,
              priority: idx + 1
            };
          }
        });
        return next;
      });
    }
  }, [recipes]);

  // Multi-tenant persistence handlers (backed automatically by useTenantStorage -> Supabase)
  const handleSaveRecipe = (updatedRecipe: ProductRecipe) => {
    setRecipes(prev => {
      const idx = prev.findIndex(r => r.id === updatedRecipe.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedRecipe;
        return copy;
      } else {
        return [...prev, updatedRecipe];
      }
    });
  };

  const handleDeleteRecipe = (id: string) => {
    setRecipes(prev => prev.filter(r => r.id !== id));
    setBatches(prev => prev.filter(b => b.productId !== id));
  };

  const handleAddBatch = (newBatch: Batch) => {
    setBatches(prev => [newBatch, ...prev]);
    setFocusDateRequest({ dateIso: newBatch.startDateTime, token: Date.now() });
    setActiveTab('gantt');
  };

  const handleDeleteBatch = React.useCallback((id: string) => {
    setBatches(prev => prev.filter(b => b.id !== id));
  }, [setBatches]);

  const handleAddPreventative = (newPrev: Preventative) => {
    setPreventatives(prev => [...prev, newPrev]);
  };

  const handleDeletePreventative = React.useCallback((id: string) => {
    setPreventatives(prev => prev.filter(p => p.id !== id));
  }, [setPreventatives]);

  const handleClearAllBatches = () => {
    if (confirm('Atenção: Deseja deletar COMPLETAMENTE todos os lotes do cronograma corrente para uma replanificação do zero?')) {
      setBatches([]);
      setPlanningErrors([]);
    }
  };

  const handleClearAllData = () => {
    if (confirm('Atenção: Isso restaurará todos os dados originais de fábrica do PCP para esta conta. Deseja continuar?')) {
      if (confirm('Você tem certeza absoluta? Essa ação não pode ser desfeita e irá sobrescrever os dados ativos da fábrica.')) {
        setRecipes(INITIAL_RECIPES);
        setPreventatives(INITIAL_PREVENTATIVES);
        setBatches(getInitialBatches());
        setDeviations([]);
        setScaleCounts(DEFAULT_SCALE_COUNTS);
        setCustomAssets(getAssetsPool(DEFAULT_SCALE_COUNTS));
        setCustomScalesList([]);
        setCustomScaleLabels(DEFAULT_SCALE_LABELS_MAP);
        setEnvaseLinesCount(DEFAULT_SCALE_COUNTS.envaseCount);
        setSetupTimes({
          'Erlenmeyer': 0,
          'Balão': 0,
          '100L': 4,
          '500L': 6,
          '3000_5000L': 8,
          'Envase': 4
        });
        setShiftConfig({
          shifts: [
            { id: 'sh-1', name: '1º Turno (Seg a Sex)', startHour: '06:00', endHour: '14:00', workDays: [1, 2, 3, 4, 5] },
            { id: 'sh-2', name: '1º Turno (Ter a Sáb)', startHour: '06:00', endHour: '14:00', workDays: [2, 3, 4, 5, 6] },
            { id: 'sh-3', name: '2º Turno (Seg a Sex)', startHour: '14:00', endHour: '22:00', workDays: [1, 2, 3, 4, 5] }
          ]
        });
        setPlanningErrors([]);
        setActiveTab('gantt');
      }
    }
  };

  const handleAutoPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanningErrors([]);

    const recipe = recipes.find(r => r.id === plannerRecipeId);
    if (!recipe) {
      alert('Por favor, selecione uma receita de produto válida.');
      return;
    }

    if (targetVolume <= 0) {
      alert('Insira uma meta de volume maior que zero.');
      return;
    }

    let adjustedStart = plannerStart;
    if (useLeadTimePlanning) {
      const preferredEnvaseStart = new Date(plannerStart);
      const inoculationDate = getInoculationDateFromEnvaseStart(recipe, preferredEnvaseStart, 0);
      const pad = (n: number) => String(n).padStart(2, '0');
      adjustedStart = `${inoculationDate.getFullYear()}-${pad(inoculationDate.getMonth() + 1)}-${pad(inoculationDate.getDate())}T${pad(inoculationDate.getHours())}:${pad(inoculationDate.getMinutes())}`;
    }

    let customOps: string[] | undefined = undefined;
    if (opNamingMode === 'custom_list' && customOpListInput.trim()) {
      customOps = customOpListInput.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    }
    const prefix = opNamingMode === 'prefix' ? opPrefixInput : undefined;

    const result = generateAutomaticPlanning(
      recipe,
      targetVolume,
      adjustedStart,
      batches,
      preventatives,
      shiftConfig,
      setupTimes,
      envaseLinesCount,
      customOps,
      prefix,
      customAssets
    );

    let inShiftToSave = result.scheduledBatches;
    let outOfShiftToSave = result.outOfShiftBatches;
    let errorsToSave = result.errors;

    if (useLeadTimePlanning) {
      const targetDate = new Date(plannerStart);
      const monthIndex = targetDate.getMonth();
      const year = targetDate.getFullYear();
      const targetMonthStartMs = new Date(year, monthIndex, 1, 0, 0, 0).getTime();
      const targetMonthEndMs = new Date(year, monthIndex + 1, 0, 23, 59, 59).getTime();

      const filterByMonth = (batchList: Batch[]) => batchList.filter(b => {
        const endStep = getConclusiveStep(b, recipe);
        if (!endStep) return false;
        const stepStartMs = new Date(endStep.startDateTime).getTime();
        const stepEndMs = new Date(endStep.endDateTime).getTime();
        return stepEndMs >= targetMonthStartMs && stepStartMs <= targetMonthEndMs;
      });

      inShiftToSave = filterByMonth(result.scheduledBatches);
      outOfShiftToSave = filterByMonth(result.outOfShiftBatches);

      errorsToSave = result.errors.filter(err => {
        if (!err.startDateTime) return true;
        const errStartMs = new Date(err.startDateTime).getTime();
        return errStartMs >= targetMonthStartMs && errStartMs <= targetMonthEndMs;
      });
    }

    if (inShiftToSave.length > 0) {
      setBatches(prev => [...prev, ...inShiftToSave]);
    }

    if (outOfShiftToSave.length > 0) {
      setPendingShiftBypassModalData({
        outOfShiftBatches: outOfShiftToSave,
        errors: errorsToSave
      });
    }

    if (errorsToSave.length > 0) {
      setPlanningErrors(errorsToSave);
    } else {
      setPlanningErrors([]);
    }

    setFocusDateRequest({
      dateIso: inShiftToSave[0]?.startDateTime || plannerStart,
      token: Date.now()
    });
  };

  const handleAutoPlanMix = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanningErrors([]);

    const selectedItems = Object.entries(mixConfig)
      .map(([productId, cfg]) => {
        const config = cfg as { enabled: boolean; volume: number; priority: number };
        return {
          productId,
          enabled: config?.enabled || false,
          volume: config?.volume || 0,
          priority: config?.priority || 1
        };
      })
      .filter(item => item.enabled && item.volume > 0);

    if (selectedItems.length === 0) {
      alert('Selecione pelo menos um produto do mix com volume maior que zero.');
      return;
    }

    const sortedItems = [...selectedItems].sort((a, b) => a.priority - b.priority);

    let activePool = [...batches];
    let allInShiftBatches: Batch[] = [];
    let allOutOfShiftBatches: Batch[] = [];
    let allErrors: PlanningErrorLog[] = [];

    let adjustedStart = plannerStart;
    if (useLeadTimePlanning && sortedItems.length > 0) {
      const firstRecipe = recipes.find(r => r.id === sortedItems[0].productId);
      if (firstRecipe) {
        const preferredEnvaseStart = new Date(plannerStart);
        const inoculationDate = getInoculationDateFromEnvaseStart(firstRecipe, preferredEnvaseStart, 0);
        const pad = (n: number) => String(n).padStart(2, '0');
        adjustedStart = `${inoculationDate.getFullYear()}-${pad(inoculationDate.getMonth() + 1)}-${pad(inoculationDate.getDate())}T${pad(inoculationDate.getHours())}:${pad(inoculationDate.getMinutes())}`;
      }
    }

    let currentCampaignStart = adjustedStart;

    let customOpsList: string[] = [];
    if (opNamingMode === 'custom_list' && customOpListInput.trim()) {
      customOpsList = customOpListInput.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    }
    const globalPrefix = opNamingMode === 'prefix' ? opPrefixInput : undefined;

    let globalBatchOffset = 0;

    sortedItems.forEach((mixItem) => {
      const recipe = recipes.find(r => r.id === mixItem.productId);
      if (!recipe) return;

      const batchesNeededForThisProduct = Math.ceil(mixItem.volume / recipe.yieldPerBatch);

      let productCustomOps: string[] | undefined = undefined;
      if (opNamingMode === 'custom_list' && customOpsList.length > 0) {
        productCustomOps = customOpsList.slice(globalBatchOffset, globalBatchOffset + batchesNeededForThisProduct);
      }

      let productPrefix: string | undefined = undefined;
      if (opNamingMode === 'prefix' && globalPrefix && globalPrefix.trim()) {
        const cleanPrefix = globalPrefix.trim();
        const matchNumber = cleanPrefix.match(/^(.*?)(\d+)$/);
        if (matchNumber) {
          const prefixText = matchNumber[1];
          const startNum = parseInt(matchNumber[2], 10) + globalBatchOffset;
          const padLen = matchNumber[2].length;
          productPrefix = `${prefixText}${String(startNum).padStart(padLen, '0')}`;
        } else {
          productPrefix = `${cleanPrefix}-${globalBatchOffset + 1}`;
        }
      }

      const result = generateAutomaticPlanning(
        recipe,
        mixItem.volume,
        currentCampaignStart,
        activePool,
        preventatives,
        shiftConfig,
        setupTimes,
        envaseLinesCount,
        productCustomOps,
        productPrefix,
        customAssets
      );

      const totalScheduledForThisProduct = result.scheduledBatches.length + result.outOfShiftBatches.length;
      globalBatchOffset += totalScheduledForThisProduct > 0 ? totalScheduledForThisProduct : batchesNeededForThisProduct;

      let inShiftToSave = result.scheduledBatches;
      let outOfShiftToSave = result.outOfShiftBatches;

      if (useLeadTimePlanning) {
        const targetDate = new Date(plannerStart);
        const monthIndex = targetDate.getMonth();
        const year = targetDate.getFullYear();
        const targetMonthStartMs = new Date(year, monthIndex, 1, 0, 0, 0).getTime();
        const targetMonthEndMs = new Date(year, monthIndex + 1, 0, 23, 59, 59).getTime();

        const filterByMonth = (batchList: Batch[]) => batchList.filter(b => {
          const endStep = getConclusiveStep(b, recipe);
          if (!endStep) return false;
          const stepStartMs = new Date(endStep.startDateTime).getTime();
          const stepEndMs = new Date(endStep.endDateTime).getTime();
          return stepEndMs >= targetMonthStartMs && stepStartMs <= targetMonthEndMs;
        });

        inShiftToSave = filterByMonth(result.scheduledBatches);
        outOfShiftToSave = filterByMonth(result.outOfShiftBatches);

        const filteredErrors = result.errors.filter(err => {
          if (!err.startDateTime) return true;
          const errStartMs = new Date(err.startDateTime).getTime();
          return errStartMs >= targetMonthStartMs && errStartMs <= targetMonthEndMs;
        });
        allErrors.push(...filteredErrors);
      } else {
        if (result.errors.length > 0) {
          allErrors.push(...result.errors);
        }
      }

      if (inShiftToSave.length > 0) {
        allInShiftBatches.push(...inShiftToSave);
        activePool.push(...inShiftToSave);
      }

      if (outOfShiftToSave.length > 0) {
        allOutOfShiftBatches.push(...outOfShiftToSave);
        activePool.push(...outOfShiftToSave);
      }

      const allResBatches = [...result.scheduledBatches, ...result.outOfShiftBatches];
      if (allResBatches.length > 0) {
        const lastScheduledBatch = allResBatches[allResBatches.length - 1];
        const nextStartMs = new Date(lastScheduledBatch.startDateTime).getTime() + 60 * 60 * 1000;
        const pad = (n: number) => String(n).padStart(2, '0');
        const d = new Date(nextStartMs);
        currentCampaignStart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }
    });

    if (allInShiftBatches.length > 0) {
      setBatches(prev => [...prev, ...allInShiftBatches]);
    }

    if (allOutOfShiftBatches.length > 0) {
      setPendingShiftBypassModalData({
        outOfShiftBatches: allOutOfShiftBatches,
        errors: allErrors
      });
    }

    if (allErrors.length > 0) {
      setPlanningErrors(allErrors);
    } else {
      setPlanningErrors([]);
    }

    setFocusDateRequest({
      dateIso: allInShiftBatches[0]?.startDateTime || plannerStart,
      token: Date.now()
    });
  };

  const handleBypassErrorScheduling = (err: PlanningErrorLog) => {
    const recipe = recipes.find(r => r.id === err.productId);
    if (!recipe) {
      alert('Produto associado não encontrado.');
      return;
    }

    const startDateTime = err.startDateTime || getTodayDateTimeStr('08:00');

    try {
      const candidateSteps = calculateProductionTimeline(
        recipe,
        startDateTime,
        0,
        batches,
        preventatives,
        undefined,
        undefined,
        setupTimes,
        envaseLinesCount,
        customAssets
      );

      const stepsWithOps = assignStepOpNumbers(candidateSteps, err.lotNumber);

      const newBatch: Batch = {
        id: `bypass-batch-${recipe.id}-${Date.now()}`,
        lotNumber: err.lotNumber,
        productId: recipe.id,
        startDateTime: startDateTime,
        transferIntervalHours: 0,
        steps: stepsWithOps
      };

      setBatches(prev => [newBatch, ...prev]);
      setPlanningErrors(prev => prev.filter(e => e.id !== err.id));
    } catch (e: any) {
      alert(`Falha no sequenciamento físico: ${e.message || 'Colisão de recursos em reatores.'}`);
    }
  };

  const handleAddDeviationLog = React.useCallback((log: DeviationLog) => {
    setDeviations(prev => [log, ...prev]);
  }, [setDeviations]);

  const handleDeleteDeviation = React.useCallback((id: string) => {
    setDeviations(prev => prev.filter(d => d.id !== id));
  }, [setDeviations]);

  const handleClearAllDeviations = () => {
    if (confirm('Deseja realmente limpar permanentemente todo o histórico de desvios operacionais?')) {
      setDeviations([]);
      removeSafeStorage('pcp_deviations');
    }
  };

  const handleUpdateBatches = React.useCallback((updatedBatches: Batch[]) => {
    setBatches(updatedBatches);
  }, [setBatches]);

  const handleDeleteCampaignBatches = React.useCallback((productId: string | 'all', monthIndex: number | 'all') => {
    const batchesToDelete = batches.filter(b => {
      if (productId !== 'all' && b.productId !== productId) return false;

      if (monthIndex !== 'all') {
        const recipe = recipes.find(r => r.id === b.productId);
        const endStep = getConclusiveStep(b, recipe);
        if (!endStep) return false;
        const d = new Date(endStep.startDateTime);
        if (d.getMonth() !== monthIndex) return false;
      }

      return true;
    });

    if (batchesToDelete.length === 0) {
      alert('Nenhum lote encontrado para os critérios selecionados.');
      return;
    }

    const idsToDelete = new Set(batchesToDelete.map(b => b.id));
    setBatches(prev => prev.filter(b => !idsToDelete.has(b.id)));
  }, [batches, recipes, setBatches]);

  const performAnalysis = async (restrictValue: boolean) => {
    let items: { recipe: ProductRecipe; targetVolume: number }[] = [];
    
    if (planningModeTab === 'single') {
      const recipe = recipes.find(r => r.id === plannerRecipeId);
      if (!recipe) return;
      if (targetVolume <= 0) return;
      items.push({ recipe, targetVolume });
    } else {
      const selectedItems = Object.entries(mixConfig)
        .map(([productId, cfg]) => {
          const config = cfg as { enabled: boolean; volume: number; priority: number };
          return {
            productId,
            enabled: config?.enabled || false,
            volume: config?.volume || 0,
            priority: config?.priority || 1
          };
        })
        .filter(item => item.enabled && item.volume > 0)
        .sort((a, b) => a.priority - b.priority);

      selectedItems.forEach(item => {
        const recipe = recipes.find(r => r.id === item.productId);
        if (recipe) items.push({ recipe, targetVolume: item.volume });
      });
    }

    setIsAnalysing(true);
    setAnalyseResults([]);
    setAnalyseProgress(0);

    // Yield control once to let loading UI display
    await new Promise(r => setTimeout(r, 50));

    try {
      const startDate = new Date(plannerStart);
      const year = startDate.getFullYear();
      const monthIndex = startDate.getMonth();

      const targetMonthStartMs = new Date(year, monthIndex, 1, 0, 0, 0).getTime();
      const targetMonthEndMs = new Date(year, monthIndex + 1, 0, 23, 59, 59).getTime();
      
      let leadTimeHours = 0;
      if (items.length > 0) {
        const recipe = items[0].recipe;
        for (let i = 0; i < recipe.steps.length - 1; i++) {
          leadTimeHours += recipe.steps[i].durationHours;
        }
        leadTimeHours += (recipe.steps.length - 2) * 2; // buffer transfer
      }
      if (leadTimeHours <= 0) leadTimeHours = 96;

      const sweepStartMs = restrictValue 
        ? targetMonthStartMs - leadTimeHours * 60 * 60 * 1000 
        : targetMonthStartMs;

      const testPoints: Date[] = [];
      let currentTest = new Date(sweepStartMs);
      currentTest.setMinutes(0, 0, 0);
      if (currentTest.getHours() % 4 !== 0) {
        currentTest.setHours(currentTest.getHours() + (4 - (currentTest.getHours() % 4)));
      }

      while (currentTest.getTime() <= targetMonthEndMs) {
        testPoints.push(new Date(currentTest.getTime()));
        currentTest.setHours(currentTest.getHours() + 4);
      }

      const formatLocal = (d: Date): string => {
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };

      const suggestions: StartTimeSuggestion[] = [];
      const chunkSize = 25; // Process 25 points per chunk for ultra-fast performance
      
      for (let i = 0; i < testPoints.length; i += chunkSize) {
        const chunk = testPoints.slice(i, i + chunkSize);
        
        for (const point of chunk) {
          const startStr = formatLocal(point);
          let activePool = [...batches];
          let totalVolumeScheduled = 0;
          let totalBatchesScheduled = 0;
          let totalErrors: PlanningErrorLog[] = [];
          let maxEndMs = new Date(startStr).getTime();
          const productDetails: ProductSuggestionDetail[] = [];
          
          let currentCampaignStart = startStr;
          
          for (const item of items) {
            const result = generateAutomaticPlanning(
              item.recipe,
              item.targetVolume,
              currentCampaignStart,
              activePool,
              preventatives,
              shiftConfig,
              setupTimes,
              envaseLinesCount,
              undefined,
              undefined,
              customAssets
            );
            
            let batchesToCount = result.scheduledBatches;
            if (restrictValue) {
               batchesToCount = result.scheduledBatches.filter(b => {
                 const endStep = getConclusiveStep(b, item.recipe);
                 if (!endStep) return false;
                 const stepStartMs = new Date(endStep.startDateTime).getTime();
                 const stepEndMs = new Date(endStep.endDateTime).getTime();
                 return stepEndMs >= targetMonthStartMs && stepStartMs <= targetMonthEndMs;
               });
            }

            const itemScheduledVol = batchesToCount.reduce(
              (acc, b) => acc + getBatchYield(b, item.recipe, customAssets || envaseLinesCount),
              0
            );
            productDetails.push({
              recipeId: item.recipe.id,
              recipeName: item.recipe.name,
              color: item.recipe.color,
              targetVolume: item.targetVolume,
              scheduledVolume: itemScheduledVol,
              batchesScheduledCount: batchesToCount.length,
              yieldPerBatch: item.recipe.yieldPerBatch
            });
            
            if (batchesToCount.length > 0) {
               totalBatchesScheduled += batchesToCount.length;
               totalVolumeScheduled += itemScheduledVol;
               activePool.push(...batchesToCount);
               
               batchesToCount.forEach(b => {
                 b.steps.forEach(s => {
                   const t = new Date(s.endDateTime).getTime();
                   if (t > maxEndMs) maxEndMs = t;
                 });
               });
            }
            
            if (result.errors.length > 0) {
               const filteredErrors = result.errors.filter(err => {
                 if (!err.startDateTime) return true;
                 const errStartMs = new Date(err.startDateTime).getTime();
                 return !restrictValue || (errStartMs >= targetMonthStartMs && errStartMs <= targetMonthEndMs);
               });
               totalErrors.push(...filteredErrors);
            }

            const allResBatches = [...result.scheduledBatches, ...result.outOfShiftBatches];
            if (allResBatches.length > 0) {
               const lastScheduledBatch = allResBatches[allResBatches.length - 1];
               const nextStartMs = new Date(lastScheduledBatch.startDateTime).getTime() + 60 * 60 * 1000;
               currentCampaignStart = formatLocal(new Date(nextStartMs));
            }
          }
          
          if (totalBatchesScheduled > 0) {
            const endStr = formatLocal(new Date(maxEndMs));
            const requiresBypass = totalErrors.some(e => e.canBypass);
            
            suggestions.push({
              startDateTime: startStr,
              endDateTime: endStr,
              volumeScheduled: totalVolumeScheduled,
              batchesScheduledCount: totalBatchesScheduled,
              hasErrors: totalErrors.length > 0,
              errorsCount: totalErrors.length,
              requiresBypass,
              errors: totalErrors,
              productDetails
            });
          }
        }

        // Update progress
        const progressPercent = Math.round((Math.min(i + chunkSize, testPoints.length) / testPoints.length) * 100);
        setAnalyseProgress(progressPercent);

        // Yield execution to prevent "Page Unresponsive" dialog
        await new Promise(r => setTimeout(r, 0));
      }

      suggestions.sort((a, b) => {
        if (b.volumeScheduled !== a.volumeScheduled) {
          return b.volumeScheduled - a.volumeScheduled;
        }
        if (a.errorsCount !== b.errorsCount) {
          return a.errorsCount - b.errorsCount;
        }
        return new Date(a.endDateTime).getTime() - new Date(b.endDateTime).getTime();
      });
      
      const uniqueSuggestions: StartTimeSuggestion[] = [];
      const seenStarts = new Set<string>();
      
      for (const sug of suggestions) {
        if (!seenStarts.has(sug.startDateTime)) {
          seenStarts.add(sug.startDateTime);
          uniqueSuggestions.push(sug);
          if (uniqueSuggestions.length >= 5) break;
        }
      }

      setAnalyseResults(uniqueSuggestions);
    } catch (err) {
      console.error("Erro na varredura de início do PCP:", err);
    } finally {
      setIsAnalysing(false);
    }
  };

  const handleAnalyseBestStart = () => {
    let items: { recipe: ProductRecipe; targetVolume: number }[] = [];
    
    if (planningModeTab === 'single') {
      const recipe = recipes.find(r => r.id === plannerRecipeId);
      if (!recipe) {
        alert('Por favor, selecione uma receita de produto válida.');
        return;
      }
      if (targetVolume <= 0) {
        alert('Insira uma meta de volume maior que zero.');
        return;
      }
      items.push({ recipe, targetVolume });
      setAnalyseMetaVolume(targetVolume);
    } else {
      const selectedItems = Object.entries(mixConfig)
        .map(([productId, cfg]) => {
          const config = cfg as { enabled: boolean; volume: number; priority: number };
          return {
            productId,
            enabled: config?.enabled || false,
            volume: config?.volume || 0,
            priority: config?.priority || 1
          };
        })
        .filter(item => item.enabled && item.volume > 0);

      if (selectedItems.length === 0) {
        alert('Selecione pelo menos um produto do mix com volume maior que zero.');
        return;
      }

      let mixTotalVolume = 0;
      selectedItems.forEach(item => {
        mixTotalVolume += item.volume;
      });
      setAnalyseMetaVolume(mixTotalVolume);
    }

    setAnalyseResults([]);
    setHasRunAnalysis(false);
    setAnalyseProgress(0);
    setShowAnalyseModal(true);
  };

  const handleToggleRestrict = (checked: boolean) => {
    setRestrictToMonth(checked);
    setHasRunAnalysis(false);
    setAnalyseResults([]);
  };

  const handleApplySuggestion = (sug: StartTimeSuggestion) => {
    setPlannerStart(sug.startDateTime);
    setShowAnalyseModal(false);

    let items: { recipe: ProductRecipe; targetVolume: number }[] = [];
    if (planningModeTab === 'single') {
      const recipe = recipes.find(r => r.id === plannerRecipeId);
      if (recipe) items.push({ recipe, targetVolume });
    } else {
      const selectedItems = Object.entries(mixConfig)
        .map(([productId, cfg]) => {
          const config = cfg as { enabled: boolean; volume: number; priority: number };
          return {
            productId,
            enabled: config?.enabled || false,
            volume: config?.volume || 0,
            priority: config?.priority || 1
          };
        })
        .filter(item => item.enabled && item.volume > 0)
        .sort((a, b) => a.priority - b.priority);

      selectedItems.forEach(item => {
        const recipe = recipes.find(r => r.id === item.productId);
        if (recipe) items.push({ recipe, targetVolume: item.volume });
      });
    }

    let activePool = [...batches];
    let allNewBatches: Batch[] = [];
    let allOutOfShiftBatches: Batch[] = [];
    let allErrors: PlanningErrorLog[] = [];

    const targetDate = new Date(plannerStart);
    const monthIndex = targetDate.getMonth();
    const year = targetDate.getFullYear();
    const targetMonthStartMs = new Date(year, monthIndex, 1, 0, 0, 0).getTime();
    const targetMonthEndMs = new Date(year, monthIndex + 1, 0, 23, 59, 59).getTime();

    let customOpsList: string[] = [];
    if (opNamingMode === 'custom_list' && customOpListInput.trim()) {
      customOpsList = customOpListInput.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    }
    const globalPrefix = opNamingMode === 'prefix' ? opPrefixInput : undefined;
    let globalBatchOffset = 0;

    let currentCampaignStart = sug.startDateTime;

    items.forEach(item => {
      const batchesNeeded = Math.ceil(item.targetVolume / item.recipe.yieldPerBatch);
      let productCustomOps: string[] | undefined = undefined;
      if (opNamingMode === 'custom_list' && customOpsList.length > 0) {
        productCustomOps = customOpsList.slice(globalBatchOffset, globalBatchOffset + batchesNeeded);
      }

      let productPrefix: string | undefined = undefined;
      if (opNamingMode === 'prefix' && globalPrefix && globalPrefix.trim()) {
        const cleanPrefix = globalPrefix.trim();
        const matchNumber = cleanPrefix.match(/^(.*?)(\d+)$/);
        if (matchNumber) {
          const prefixText = matchNumber[1];
          const startNum = parseInt(matchNumber[2], 10) + globalBatchOffset;
          const padLen = matchNumber[2].length;
          productPrefix = `${prefixText}${String(startNum).padStart(padLen, '0')}`;
        } else {
          productPrefix = globalBatchOffset === 0 ? cleanPrefix : `${cleanPrefix}-${globalBatchOffset + 1}`;
        }
      }

      const result = generateAutomaticPlanning(
        item.recipe,
        item.targetVolume,
        currentCampaignStart,
        activePool,
        preventatives,
        shiftConfig,
        setupTimes,
        envaseLinesCount,
        productCustomOps,
        productPrefix,
        customAssets
      );

      const totalScheduledForItem = result.scheduledBatches.length + result.outOfShiftBatches.length;
      globalBatchOffset += totalScheduledForItem > 0 ? totalScheduledForItem : batchesNeeded;

      const filterByMonth = (batchList: Batch[]) => batchList.filter(b => {
        const endStep = getConclusiveStep(b, item.recipe);
        if (!endStep) return false;
        const stepStartMs = new Date(endStep.startDateTime).getTime();
        const stepEndMs = new Date(endStep.endDateTime).getTime();
        return stepEndMs >= targetMonthStartMs && stepStartMs <= targetMonthEndMs;
      });

      const batchesToSave = restrictToMonth ? filterByMonth(result.scheduledBatches) : result.scheduledBatches;
      const outOfShiftToSave = restrictToMonth ? filterByMonth(result.outOfShiftBatches) : result.outOfShiftBatches;

      if (batchesToSave.length > 0) {
        allNewBatches.push(...batchesToSave);
        activePool.push(...batchesToSave);
      }

      if (outOfShiftToSave.length > 0) {
        allOutOfShiftBatches.push(...outOfShiftToSave);
        activePool.push(...outOfShiftToSave);
      }
      
      if (result.errors.length > 0) {
        const filteredErrors = result.errors.filter(err => {
          if (!err.startDateTime) return true;
          const errStartMs = new Date(err.startDateTime).getTime();
          return !restrictToMonth || (errStartMs >= targetMonthStartMs && errStartMs <= targetMonthEndMs);
        });
        allErrors.push(...filteredErrors);
      }

      const allResBatches = [...result.scheduledBatches, ...result.outOfShiftBatches];
      if (allResBatches.length > 0) {
        const lastScheduledBatch = allResBatches[allResBatches.length - 1];
        const nextStartMs = new Date(lastScheduledBatch.startDateTime).getTime() + 60 * 60 * 1000;
        const pad = (n: number) => String(n).padStart(2, '0');
        const d = new Date(nextStartMs);
        currentCampaignStart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }
    });

    if (allNewBatches.length > 0) {
      setBatches(prev => [...prev, ...allNewBatches]);
    }

    if (allOutOfShiftBatches.length > 0) {
      setPendingShiftBypassModalData({
        outOfShiftBatches: allOutOfShiftBatches,
        errors: allErrors
      });
    }

    if (allErrors.length > 0) {
      setPlanningErrors(allErrors);
    } else {
      setPlanningErrors([]);
    }

    setFocusDateRequest({
      dateIso: allNewBatches[0]?.startDateTime || sug.startDateTime,
      token: Date.now()
    });
    setActiveTab('gantt');
    alert(`Planejamento gerado com sucesso para início em ${formatFullDate(sug.startDateTime)}!`);
  };

  // real-time analysis KPIs
  const totalBatchesCount = batches.length;
  const preventativesCount = preventatives.length;
  const formulasCount = recipes.length;

  // Calculate conflicting batches in active timeline taking setups and envaser counts into account
  const conflictBatchesCount = React.useMemo(() => {
    let count = 0;
    batches.forEach(b => {
      let hasBatchConflict = false;
      for (let sIdx = 0; sIdx < b.steps.length; sIdx++) {
        if (b.isContaminated && sIdx === b.contaminatedStepIndex) continue;
        const step = b.steps[sIdx];
        const stepSetup = getEffectiveSetupHours(setupTimes, step.scaleType);
        const end1Setup = new Date(step.endDateTime).getTime() + stepSetup * 60 * 60 * 1000;
        const start1 = new Date(step.startDateTime).getTime();
        const normAssetId = normalizeAssetId(step.assetId, envaseLinesCount);

        const overlapsWithBatch = batches.some(ob => 
          ob.id !== b.id && 
          ob.steps.some((ost, ostIdx) => {
            if (ob.isContaminated && ostIdx === ob.contaminatedStepIndex) return false;
            if (normalizeAssetId(ost.assetId, envaseLinesCount) !== normAssetId) return false;
            const ostSetup = getEffectiveSetupHours(setupTimes, ost.scaleType);
            const ostEndSetup = new Date(ost.endDateTime).getTime() + ostSetup * 60 * 60 * 1000;
            const ostStart = new Date(ost.startDateTime).getTime();
            return start1 < ostEndSetup && ostStart < end1Setup;
          })
        );

        const overlapsWithPrev = preventatives.some(p => {
          if (normalizeAssetId(p.assetId, envaseLinesCount) !== normAssetId) return false;
          const pStart = new Date(p.startDateTime).getTime();
          const pEnd = new Date(p.endDateTime).getTime();
          return start1 < pEnd && pStart < end1Setup;
        });

        if (overlapsWithBatch || overlapsWithPrev) {
          hasBatchConflict = true;
          break;
        }
      }
      if (hasBatchConflict) count++;
    });
    return count;
  }, [batches, preventatives, setupTimes, envaseLinesCount]);

  return (
    <div className="w-full space-y-6 pb-12 font-sans antialiased" id="bacterial-gantt-root">
      
      {/* HEADER EXECUTIVO PADRÃO APTIS ROUTINE (4 SUB-CÁPSULAS DE KPIS) */}
      <div
        className={`rounded-3xl p-6 transition-all duration-300 ${
          tintedGlass
            ? 'aptis-glass-dark text-white'
            : 'aptis-glass-light bg-white border border-slate-200/90 shadow-xs text-slate-900'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span
                className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                  tintedGlass
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                MÓDULO PCP & SEQUENCIAMENTO BIOLÓGICO
              </span>
              <span className={`text-xs font-medium ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
                Unidade: {currentTenant?.name || 'Aptis Tecnologia (Admin Master)'}
              </span>
            </div>
            <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${tintedGlass ? 'text-white' : 'text-slate-900'}`}>
              Aptis Sequenciador • Multiplicação Bacteriana & APS
            </h1>
            <p className={`text-xs sm:text-sm mt-1 max-w-3xl ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
              Sequenciamento inteligente de biorreatores, controle de setup/CIP, janelas de preventivas, rastreabilidade de OPs e otimização de mix.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowConfigPanels(prev => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                tintedGlass
                  ? 'bg-white/10 hover:bg-white/15 border-white/15 text-slate-200 hover:text-white'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
              }`}
              title="Ocultar / Exibir Painéis de Turnos e Capacidades"
            >
              <Sliders size={14} className={tintedGlass ? 'text-amber-300' : 'text-amber-600'} />
              {showConfigPanels ? 'Ocultar Painéis PCP' : 'Exibir Painéis PCP'}
            </button>

            <span
              className={`text-xs px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 border select-none ${
                tintedGlass
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
              title="Dados sincronizados automaticamente com o banco multi-tenant Aptis Cloud"
            >
              <CloudCheck size={14} />
              <span>Aptis Cloud Ativa</span>
            </span>

            <button
              onClick={handleClearAllData}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer border ${
                tintedGlass
                  ? 'bg-white/10 hover:bg-white/15 border-white/15 text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
              }`}
              title="Resetar dados para exemplo de fábrica padrão"
            >
              <Database size={14} /> Resetar Fábrica
            </button>

            <button
              onClick={() => setActiveTab('batch')}
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-blue-600/25 flex items-center gap-1.5 cursor-pointer"
            >
              <PlayCircle size={14} /> + Novo Lote
            </button>
          </div>
        </div>

        {/* 4 SUB-CÁPSULAS DE KPIS (Padrão Aptis Routine) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-6">
          <div
            className={`p-4 rounded-2xl transition-all ${
              tintedGlass
                ? 'aptis-glass-subcard'
                : 'bg-white/90 border border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold ${tintedGlass ? 'text-slate-300' : 'text-slate-500'}`}>
                Lotes Programados
              </span>
              <PlayCircle className={`w-4 h-4 ${tintedGlass ? 'text-cyan-400' : 'text-blue-500'}`} />
            </div>
            <div className={`text-2xl font-black font-mono mt-1.5 ${tintedGlass ? 'text-white' : 'text-slate-900'}`}>
              {totalBatchesCount}
            </div>
          </div>

          <div
            className={`p-4 rounded-2xl transition-all ${
              tintedGlass
                ? 'aptis-glass-subcard'
                : 'bg-white/90 border border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold ${tintedGlass ? 'text-emerald-300' : 'text-emerald-600'}`}>
                Fórmulas / Receitas
              </span>
              <Layers className={`w-4 h-4 ${tintedGlass ? 'text-emerald-400' : 'text-emerald-500'}`} />
            </div>
            <div className={`text-2xl font-black font-mono mt-1.5 ${tintedGlass ? 'text-emerald-400' : 'text-emerald-600'}`}>
              {formulasCount}
            </div>
          </div>

          <div
            className={`p-4 rounded-2xl transition-all ${
              tintedGlass
                ? 'aptis-glass-subcard'
                : 'bg-white/90 border border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold ${tintedGlass ? 'text-amber-300' : 'text-amber-600'}`}>
                Paradas de Preventiva
              </span>
              <ShieldX className={`w-4 h-4 ${tintedGlass ? 'text-amber-400' : 'text-amber-500'}`} />
            </div>
            <div className={`text-2xl font-black font-mono mt-1.5 ${tintedGlass ? 'text-amber-300' : 'text-amber-600'}`}>
              {preventativesCount}
            </div>
          </div>

          <div
            className={`p-4 rounded-2xl transition-all ${
              tintedGlass
                ? 'aptis-glass-subcard'
                : 'bg-white/90 border border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold ${
                conflictBatchesCount > 0
                  ? (tintedGlass ? 'text-rose-300' : 'text-rose-600')
                  : (tintedGlass ? 'text-slate-300' : 'text-slate-500')
              }`}>
                Lotes com Conflito
              </span>
              <AlertOctagon className={`w-4 h-4 ${
                conflictBatchesCount > 0 ? 'text-rose-400 animate-pulse' : 'text-slate-400'
              }`} />
            </div>
            <div className={`text-2xl font-black font-mono mt-1.5 ${
              conflictBatchesCount > 0
                ? (tintedGlass ? 'text-rose-400' : 'text-rose-600')
                : (tintedGlass ? 'text-emerald-400' : 'text-emerald-600')
            }`}>
              {conflictBatchesCount}
            </div>
          </div>
        </div>
      </div>

      {/* BARRA DE NAVEGAÇÃO ÓPTICA (APTIS-MENISCUS-TRACK) + CÁPSULA DE ATIVOS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="aptis-meniscus-track inline-flex items-center gap-1 p-1.5 rounded-2xl overflow-x-auto max-w-full" id="tabs-navigation-panel">
          <button
            onClick={() => setActiveTab('gantt')}
            className={`py-2 px-4 rounded-xl flex items-center gap-2 text-xs transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'gantt'
                ? 'aptis-pill-active text-white font-bold'
                : 'text-slate-300 hover:text-white font-medium'
            }`}
            id="tab-gantt"
          >
            <Calendar size={14} /> Gantt da Produção
          </button>

          <button
            onClick={() => setActiveTab('batch')}
            className={`py-2 px-4 rounded-xl flex items-center gap-2 text-xs transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'batch'
                ? 'aptis-pill-active text-white font-bold'
                : 'text-slate-300 hover:text-white font-medium'
            }`}
            id="tab-batch"
          >
            <PlayCircle size={14} /> Programar Novo Lote (PCP)
          </button>

          <button
            onClick={() => setActiveTab('product')}
            className={`py-2 px-4 rounded-xl flex items-center gap-2 text-xs transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'product'
                ? 'aptis-pill-active text-white font-bold'
                : 'text-slate-300 hover:text-white font-medium'
            }`}
            id="tab-product"
          >
            <Layers size={14} /> Fórmulas & Receitas
          </button>

          <button
            onClick={() => setActiveTab('preventatives')}
            className={`py-2 px-4 rounded-xl flex items-center gap-2 text-xs transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'preventatives'
                ? 'aptis-pill-active text-white font-bold'
                : 'text-slate-300 hover:text-white font-medium'
            }`}
            id="tab-preventatives"
          >
            <ShieldX size={14} /> Preventivas & Limpeza
          </button>

          <button
            onClick={() => setActiveTab('deviations')}
            className={`py-2 px-4 rounded-xl flex items-center gap-2 text-xs transition-all whitespace-nowrap relative cursor-pointer ${
              activeTab === 'deviations'
                ? 'aptis-pill-active text-white font-bold'
                : 'text-slate-300 hover:text-white font-medium'
            }`}
            id="tab-deviations"
          >
            <AlertTriangle size={14} className={deviations.length > 0 ? "text-rose-400 animate-pulse" : ""} /> 
            Desvios & Ocorrências
            {deviations.length > 0 && (
              <span className="ml-1 bg-rose-500 text-white text-[10px] font-black rounded-full h-4 min-w-4 px-1 flex items-center justify-center">
                {deviations.length}
              </span>
            )}
          </button>
        </div>

        {/* Cápsula de Status de Ativos da Planta */}
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs transition-all ${
            tintedGlass
              ? 'aptis-glass-dark text-white'
              : 'bg-white border border-slate-200/90 shadow-2xs text-slate-800'
          }`}
        >
          <Database className={`w-3.5 h-3.5 ${tintedGlass ? 'text-cyan-400' : 'text-cyan-600'}`} />
          <span className={`text-[10px] font-bold uppercase tracking-wider ${tintedGlass ? 'text-slate-400' : 'text-slate-500'}`}>
            ATIVOS DA PLANTA:
          </span>
          <span className={`font-bold font-mono ${tintedGlass ? 'text-cyan-300' : 'text-slate-900'}`}>
            {customAssets.length} Vasos / Linhas
          </span>
        </div>
      </div>

      {/* DASHBOARD CONTAINER WITH TABS */}
      <main className="flex-1 w-full space-y-6 flex flex-col justify-start">

        {/* TAB ACTIVE CONTENT RENDER */}
        <div className="flex-1 flex flex-col justify-start">
          {activeTab === 'gantt' && (
            <div className="space-y-6 flex flex-col justify-start">
              
              {/* HEADER DA SEÇÃO DE CONFIGURAÇÃO COM BOTÃO DE TOGGLE/MINIMIZAR */}
              <div className="flex justify-between items-center bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-xs shrink-0 select-none">
                <div className="flex items-center gap-2">
                  <Sliders size={14} className="text-slate-500" />
                  <span className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wider">Painéis de Configuração Operacional e Metas (PCP)</span>
                </div>
                <button
                  onClick={() => setShowConfigPanels(!showConfigPanels)}
                  className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-800 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer border border-slate-200 shadow-2xs"
                  title={showConfigPanels ? "Minimizar painéis de configuração" : "Expandir painéis de configuração"}
                >
                  {showConfigPanels ? (
                    <>
                      <ChevronUp size={14} /> Minimizar Painéis
                    </>
                  ) : (
                    <>
                      <ChevronDown size={14} /> Expandir Painéis
                    </>
                  )}
                </button>
              </div>

              {/* TRIPLE CONFIGURATION PANELS */}
              {showConfigPanels && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* PANEL 1: CONFIGURAÇÃO DE TURNOS OPERACIONAIS */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3" id="shifts-manager-header">
                      <div className="flex items-center gap-2">
                        <Clock size={16} className="text-amber-500" />
                        <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Escalas de Turnos Operacionais (PCP)</h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddShift}
                        className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded transition-colors cursor-pointer"
                        id="btn-add-new-shift"
                      >
                        + Novo Turno
                      </button>
                    </div>
                    
                    <div className="space-y-4 mt-4 max-h-[450px] overflow-y-auto pr-1" id="shifts-list-container">
                      {shiftConfig.shifts.map((sh) => (
                        <div key={sh.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3 relative">
                          {/* Name and delete */}
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={sh.name}
                              onChange={(e) => handleUpdateShift(sh.id, { name: e.target.value })}
                              className="bg-transparent border-b border-transparent hover:border-slate-300 focus:border-slate-500 text-xs font-bold text-slate-800 focus:outline-none py-0.5 px-1 truncate flex-1"
                              placeholder="Nome do turno..."
                            />
                            <button
                              type="button"
                              onClick={() => handleDeleteShift(sh.id)}
                              className="text-rose-600 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Excluir este turno"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          {/* Hours selectors */}
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Entrada</label>
                              <select
                                value={sh.startHour}
                                onChange={(e) => handleUpdateShift(sh.id, { startHour: e.target.value })}
                                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-mono font-bold text-slate-700 focus:outline-none"
                              >
                                {Array.from({ length: 24 }, (_, i) => {
                                  const h = String(i).padStart(2, '0') + ':00';
                                  return <option key={h} value={h}>{h} hs</option>;
                                })}
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Saída</label>
                              <select
                                value={sh.endHour}
                                onChange={(e) => handleUpdateShift(sh.id, { endHour: e.target.value })}
                                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-mono font-bold text-slate-700 focus:outline-none"
                              >
                                {Array.from({ length: 24 }, (_, i) => {
                                  const h = String(i).padStart(2, '0') + ':00';
                                  return <option key={h} value={h}>{h} hs</option>;
                                })}
                              </select>
                            </div>
                          </div>

                          {/* Workdays selector */}
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Escala de Trabalho</label>
                            <div className="flex gap-1">
                              {[
                                { index: 1, label: 'Seg' },
                                { index: 2, label: 'Ter' },
                                { index: 3, label: 'Qua' },
                                { index: 4, label: 'Qui' },
                                { index: 5, label: 'Sex' },
                                { index: 6, label: 'Sáb' },
                                { index: 0, label: 'Dom' }
                              ].map((d, dIdx) => {
                                const isActive = sh.workDays.includes(d.index);
                                return (
                                  <button
                                    key={dIdx}
                                    type="button"
                                    onClick={() => {
                                      const list = sh.workDays.includes(d.index)
                                        ? sh.workDays.filter(i => i !== d.index)
                                        : [...sh.workDays, d.index];
                                      handleUpdateShift(sh.id, { workDays: list.sort() });
                                    }}
                                    className={`flex-1 text-[10px] py-1 font-bold rounded border transition-all cursor-pointer ${
                                      isActive
                                        ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                                        : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-400'
                                    }`}
                                  >
                                    {d.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  <div className="pt-2 border-t border-slate-100 block">
                    <p className="text-[9px] text-slate-400 font-medium leading-normal">
                      *Reatores operam 24/7 de forma contínua. Inoculação, transferências internas e envase exigem turnos ativos de escala definida acima.
                    </p>
                  </div>
                </div>
                
                {/* PANEL 2: PLANEJAMENTO MENSAL POR META DE VOLUME */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <CalendarDays size={16} className="text-emerald-500" />
                    <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Planejamento Periódico por Meta de Volume</h3>
                  </div>
                  
                  {/* Selector de modo: Único ou Mix */}
                  <div className="flex border-b border-slate-100 pb-2 mb-3 gap-4 justify-between items-center">
                    <div className="flex gap-4">
                      <button
                        type="button"
                        onClick={() => setPlanningModeTab('single')}
                        className={`text-xs font-bold pb-1 cursor-pointer transition-all ${
                          planningModeTab === 'single'
                            ? 'text-indigo-600 border-b-2 border-indigo-600'
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        Lote Único
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlanningModeTab('mix')}
                        className={`text-xs font-bold pb-1 cursor-pointer transition-all ${
                          planningModeTab === 'mix'
                            ? 'text-indigo-600 border-b-2 border-indigo-600'
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        Mix de Produtos
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleAnalyseBestStart}
                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-[10px] font-black tracking-tight transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                      title="Encontrar a melhor data e horário de início no mês"
                    >
                      ⚡ Analisar Início
                    </button>
                  </div>

                  {planningModeTab === 'mix' ? (
                    <form onSubmit={handleAutoPlanMix} className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        {/* Data inicial do plano */}
                        <div className="space-y-1.5 col-span-2 sm:col-span-1">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Data Início da Campanha (Comum)</label>
                            <button
                              type="button"
                              onClick={() => setPlannerStart(getTodayDateTimeStr('08:00'))}
                              className="text-[9px] font-extrabold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-1.5 py-0.5 rounded cursor-pointer transition-colors"
                              title="Usar data de hoje"
                            >
                              📅 Hoje
                            </button>
                          </div>
                          <input
                            type="datetime-local"
                            value={plannerStart}
                            onChange={(e) => setPlannerStart(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700"
                            required
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1 flex items-end">
                          <span className="text-[10px] text-slate-400 leading-relaxed font-semibold">
                            *O motor PCP agendará sequencialmente os produtos marcados na ordem de prioridade definida abaixo.
                          </span>
                        </div>

                        {/* Checkbox de Ajuste de Lead-Time e Restrição ao Mês */}
                        <div className="col-span-2 flex items-center gap-2 bg-indigo-50/40 p-2.5 rounded-xl border border-indigo-100/60">
                          <input
                            type="checkbox"
                            id="use-lead-time-mix"
                            checked={useLeadTimePlanning}
                            onChange={(e) => setUseLeadTimePlanning(e.target.checked)}
                            className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                          <label htmlFor="use-lead-time-mix" className="text-[10px] font-black text-slate-700 cursor-pointer select-none">
                            Ajustar início pelo Lead-Time (antecipa Erlen para envasar na data escolhida e restringe ao mês útil)
                          </label>
                        </div>
                      </div>

                      {/* Lista de Produtos do Mix */}
                      <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                        {recipes.map((r) => {
                          const config = mixConfig[r.id] || { enabled: false, volume: r.yieldPerBatch * 3, priority: 1 };
                          return (
                            <div key={r.id} className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                              {/* Habilitado */}
                              <input
                                type="checkbox"
                                checked={config.enabled}
                                onChange={(e) => setMixConfig(prev => ({
                                  ...prev,
                                  [r.id]: { ...prev[r.id], enabled: e.target.checked }
                                }))}
                                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />

                              {/* Nome do Produto */}
                              <div className="flex-1 min-w-0">
                                <p className="font-bold truncate text-slate-700">{r.name}</p>
                                <p className="text-[9px] text-slate-400 font-mono">Rend: {r.yieldPerBatch.toLocaleString('pt-BR')} L/Lote</p>
                              </div>

                              {/* Volume (apenas habilitado se checkbox estiver ativo) */}
                              <div className="w-28 flex items-center gap-1">
                                <input
                                  type="number"
                                  placeholder="Volume"
                                  disabled={!config.enabled}
                                  value={config.volume}
                                  onChange={(e) => setMixConfig(prev => ({
                                    ...prev,
                                    [r.id]: { ...prev[r.id], volume: Math.max(0, parseInt(e.target.value) || 0) }
                                  }))}
                                  className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded text-center font-mono text-[11px] disabled:bg-slate-100 disabled:text-slate-400 font-bold"
                                />
                                <span className="text-[9px] text-slate-400 font-bold">L</span>
                              </div>

                              {/* Prioridade/Sequência */}
                              <div className="w-16">
                                <select
                                  disabled={!config.enabled}
                                  value={config.priority}
                                  onChange={(e) => setMixConfig(prev => ({
                                    ...prev,
                                    [r.id]: { ...prev[r.id], priority: parseInt(e.target.value) || 1 }
                                  }))}
                                  className="w-full px-1 py-1 bg-white border border-slate-200 rounded text-center text-[11px] font-bold text-slate-700 disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
                                >
                                  {Array.from({ length: recipes.length }, (_, i) => (
                                    <option key={i + 1} value={i + 1}>
                                      {i + 1}º
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* GESTÃO E ESTRATÉGIA DE OPs DO CLIENTE / ERP */}
                      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">
                            Estratégia de Numeração de OPs (ERP)
                          </label>
                          <span className="text-[9px] text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                            🧬 Rastreabilidade por Escala
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1 text-xs">
                          <button
                            type="button"
                            onClick={() => setOpNamingMode('auto')}
                            className={`py-1.5 px-1 rounded-lg text-[9px] font-bold transition-all cursor-pointer ${
                              opNamingMode === 'auto'
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            ⚙️ Auto (PRE-L001)
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpNamingMode('prefix')}
                            className={`py-1.5 px-1 rounded-lg text-[9px] font-bold transition-all cursor-pointer ${
                              opNamingMode === 'prefix'
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            🔢 OP Inicial
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpNamingMode('custom_list')}
                            className={`py-1.5 px-1 rounded-lg text-[9px] font-bold transition-all cursor-pointer ${
                              opNamingMode === 'custom_list'
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            📋 Colar OPs ERP
                          </button>
                        </div>

                        {opNamingMode === 'prefix' && (
                          <div className="pt-1 animate-fadeIn">
                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Número / Prefixo Inicial da OP</label>
                            <input
                              type="text"
                              value={opPrefixInput}
                              onChange={(e) => setOpPrefixInput(e.target.value)}
                              placeholder="Ex: OP-9040 (gerará OP-9040, OP-9041...)"
                              className="w-full mt-1 px-2.5 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-xs text-slate-800"
                            />
                          </div>
                        )}

                        {opNamingMode === 'custom_list' && (
                          <div className="pt-1 animate-fadeIn">
                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Lista de OPs do ERP (uma por linha ou vírgula)</label>
                            <textarea
                              value={customOpListInput}
                              onChange={(e) => setCustomOpListInput(e.target.value)}
                              placeholder="Colar OPs exatas do cliente:&#10;OP-1024&#10;OP-1029&#10;OP-1055"
                              className="w-full mt-1 px-2.5 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] text-slate-800 min-h-14"
                            />
                          </div>
                        )}
                      </div>

                      {/* Botões de Ações do Mix */}
                      <div className="flex gap-2 pt-2">
                        <button
                          type="submit"
                          className="flex-1 flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2 rounded-lg transition-colors shadow-xs cursor-pointer h-9"
                          title="Gerar Sequenciamento de Mix de Produtos"
                        >
                          <RefreshCw size={12} /> Gerar Mix
                        </button>
                        <button
                          type="button"
                          onClick={handleClearAllBatches}
                          className="flex items-center justify-center bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 p-2 rounded-lg transition-colors cursor-pointer h-9"
                          title="Apagar TODOS os lotes cadastrados"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleAutoPlan} className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        {/* Product select */}
                        <div className="space-y-1.5 col-span-2 sm:col-span-1">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Selecionar Produto</label>
                          <select
                            value={plannerRecipeId}
                            onChange={(e) => setPlannerRecipeId(e.target.value)}
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:outline-none"
                            required
                          >
                            {recipes.map(r => (
                              <option key={r.id} value={r.id}>
                                {r.name} (Rend: {r.yieldPerBatch?.toLocaleString('pt-BR') || '3.000'}L)
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Meta volume */}
                        <div className="space-y-1.5 col-span-2 sm:col-span-1">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Meta Mensal (L / Doses)</label>
                          <div className="relative">
                            <input
                              type="number"
                              min="1"
                              value={targetVolume}
                              onChange={(e) => setTargetVolume(Math.max(1, parseInt(e.target.value) || 1))}
                              className="w-full pl-3 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-700"
                              required
                            />
                            <span className="absolute right-2.5 top-1.5 text-[10px] uppercase font-bold text-slate-400 pointer-events-none">Litros</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        {/* Data inicial do plano */}
                        <div className="space-y-1.5 col-span-2 sm:col-span-1">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Data Início da Campanha</label>
                            <button
                              type="button"
                              onClick={() => setPlannerStart(getTodayDateTimeStr('08:00'))}
                              className="text-[9px] font-extrabold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-1.5 py-0.5 rounded cursor-pointer transition-colors"
                              title="Usar data de hoje"
                            >
                              📅 Hoje
                            </button>
                          </div>
                          <input
                            type="datetime-local"
                            value={plannerStart}
                            onChange={(e) => setPlannerStart(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700"
                            required
                          />
                        </div>

                        {/* Checkbox de Ajuste de Lead-Time e Restrição ao Mês */}
                        <div className="col-span-2 sm:col-span-1 flex items-center gap-2 bg-indigo-50/40 p-2.5 rounded-xl border border-indigo-100/60">
                          <input
                            type="checkbox"
                            id="use-lead-time-single"
                            checked={useLeadTimePlanning}
                            onChange={(e) => setUseLeadTimePlanning(e.target.checked)}
                            className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                          <label htmlFor="use-lead-time-single" className="text-[10px] font-black text-slate-700 cursor-pointer select-none">
                            Ajustar início pelo Lead-Time (antecipa Erlen para envasar na data escolhida e restringe ao mês útil)
                          </label>
                        </div>
                      </div>

                      {/* GESTÃO E ESTRATÉGIA DE OPs DO CLIENTE / ERP */}
                      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">
                            Estratégia de Numeração de OPs (ERP)
                          </label>
                          <span className="text-[9px] text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                            🧬 Rastreabilidade por Escala
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1 text-xs">
                          <button
                            type="button"
                            onClick={() => setOpNamingMode('auto')}
                            className={`py-1.5 px-1 rounded-lg text-[9px] font-bold transition-all cursor-pointer ${
                              opNamingMode === 'auto'
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            ⚙️ Auto (PRE-L001)
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpNamingMode('prefix')}
                            className={`py-1.5 px-1 rounded-lg text-[9px] font-bold transition-all cursor-pointer ${
                              opNamingMode === 'prefix'
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            🔢 OP Inicial
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpNamingMode('custom_list')}
                            className={`py-1.5 px-1 rounded-lg text-[9px] font-bold transition-all cursor-pointer ${
                              opNamingMode === 'custom_list'
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            📋 Colar OPs ERP
                          </button>
                        </div>

                        {opNamingMode === 'prefix' && (
                          <div className="pt-1 animate-fadeIn">
                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Número / Prefixo Inicial da OP</label>
                            <input
                              type="text"
                              value={opPrefixInput}
                              onChange={(e) => setOpPrefixInput(e.target.value)}
                              placeholder="Ex: OP-9040 (gerará OP-9040, OP-9041...)"
                              className="w-full mt-1 px-2.5 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-xs text-slate-800"
                            />
                          </div>
                        )}

                        {opNamingMode === 'custom_list' && (
                          <div className="pt-1 animate-fadeIn">
                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block">Lista de OPs do ERP (uma por linha ou vírgula)</label>
                            <textarea
                              value={customOpListInput}
                              onChange={(e) => setCustomOpListInput(e.target.value)}
                              placeholder="Colar OPs exatas do cliente:&#10;OP-1024&#10;OP-1029&#10;OP-1055"
                              className="w-full mt-1 px-2.5 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] text-slate-800 min-h-14"
                            />
                          </div>
                        )}
                      </div>

                        {/* Botões de Ações */}
                        <div className="flex items-end gap-2 col-span-2 sm:col-span-1">
                          <button
                            type="submit"
                            className="flex-1 flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2 rounded-lg transition-colors shadow-xs cursor-pointer h-9 shrink-0"
                            title="Gerar Sequenciamento de Planejamento Automático PCP"
                          >
                            <RefreshCw size={12} /> Gerar Planejamento
                          </button>
                          <button
                            type="button"
                            onClick={handleClearAllBatches}
                            className="flex items-center justify-center bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 p-2 rounded-lg transition-colors cursor-pointer h-9"
                            title="Apagar TODOS os lotes cadastrados"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                    </form>
                  )}
                </div>

                {/* PANEL 3: RESTRIÇÕES INDUSTRIAIS: SETUP/CIP E LINHAS DE ENVASE ATIVAS */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                      <Sliders size={16} className="text-slate-700" />
                      <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Configuração de Restrições Industriais</h3>
                    </div>

                    <div className="space-y-4 mt-4">
                      {/* Setup/CIP post batch timings per Equipment scale */}
                      <div className="space-y-3">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Tempos de Setup / Preparação (CIP) pós-lote</label>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          {Array.from(new Set([...Object.keys(setupTimes), ...customScalesList])).map((scKey) => {
                            const label = scKey === '3000_5000L' ? 'Tanque 3kL/5kL' : scKey === 'Envase' ? 'Envase' : `Biorr. ${scKey}`;
                            return (
                              <div key={scKey} className="flex flex-col gap-1">
                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tight">{label}</span>
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min="0"
                                    max="48"
                                    value={setupTimes[scKey as ScaleType] ?? 0}
                                    onChange={(e) => {
                                      const val = Math.max(0, parseInt(e.target.value) || 0);
                                      setSetupTimes(prev => ({ ...prev, [scKey]: val }));
                                    }}
                                    className="w-16 px-2 py-1 text-center bg-slate-50 border border-slate-200 rounded text-xs font-mono font-bold"
                                  />
                                  <span className="text-[10px] text-slate-400">h</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 block">
                    <p className="text-[9px] text-slate-400 font-medium leading-normal">
                      *O motor PCP do Gantt e do agendador automático respeitam e reservam o equipamento pós-conclusão pelo setup especificado.
                    </p>
                  </div>
                </div>

                {/* INDUSTRIAL ASSETS & NOMENCLATURE MANAGER FOR MULTI-CLIENT PLANTS */}
                <IndustrialAssetsManager
                  assets={customAssets}
                  scaleCounts={scaleCounts}
                  onUpdateAsset={handleUpdateAsset}
                  onAddAsset={handleAddAsset}
                  onDeleteAsset={handleDeleteAsset}
                  onResetAssets={handleResetAssets}
                  customScalesList={customScalesList}
                  onUpdateCustomScales={setCustomScalesList}
                  customScaleLabels={customScaleLabels}
                  onUpdateCustomScaleLabels={setCustomScaleLabels}
                  onDeleteScaleAssets={(scale) => setCustomAssets(prev => prev.filter(a => a.scaleType !== scale))}
                  tintedGlass={tintedGlass}
                />

              </div>
              )}

              {/* FINITE PLANNING ERROR LOG MESSAGES */}
              {planningErrors.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 md:p-5 space-y-2 animate-fadeIn" id="pcp-planning-errors">
                  <div className="flex items-center justify-between gap-2 text-rose-700 font-extrabold text-xs uppercase tracking-wider border-b border-rose-200/60 pb-2">
                    <div className="flex items-center gap-2">
                      <AlertOctagon size={16} />
                      <span>Gargalos PCP: {planningErrors.length} Lote(s) não puderam ser programados (Restrição de Turno/Capacidades)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPlanningErrors([])}
                      className="p-1 text-rose-500 hover:text-rose-900 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Fechar e dispensar aviso de gargalos"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <p className="text-[11px] text-rose-600 font-medium">
                    As metas de volume esbarraram na capacidade finita das rotas ou colidiram em períodos de manutenção/fora de turno útil sem possibilidade de antecipação (com Backward). Detalhamento dos erros:
                  </p>
                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1 divide-y divide-rose-100 font-mono text-[10px]">
                    {planningErrors.map((err, idx) => (
                      <div key={err.id} className="pt-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-rose-100 last:border-0 pb-2.5">
                        <div className="space-y-1">
                          <span className="font-bold text-rose-700 block md:inline mr-2">{idx+1}. Lote {err.lotNumber} ({err.productName}):</span>
                          <span className="text-rose-600 leading-normal font-sans text-xs">{err.reason}</span>
                        </div>
                        {err.canBypass && (
                          <button
                            type="button"
                            onClick={() => handleBypassErrorScheduling(err)}
                            className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white font-sans text-[10px] font-bold px-3 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <CheckCircle size={10} /> Autorizar e Agendar (Horas Extras)
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TIMELINE VIEW CARD */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <GanttTimeline
                  batches={batches}
                  preventatives={preventatives}
                  recipes={recipes}
                  onDeleteBatch={handleDeleteBatch}
                  onDeletePreventative={handleDeletePreventative}
                  onUpdateBatches={handleUpdateBatches}
                  onAddDeviationLog={handleAddDeviationLog}
                  setupTimes={setupTimes}
                  envaseLinesCount={envaseLinesCount}
                  scaleCounts={scaleCounts}
                  onUpdateScaleCount={handleUpdateScaleCount}
                  customAssets={customAssets}
                  deviations={deviations}
                  planningErrors={planningErrors}
                  onDeleteCampaignBatches={handleDeleteCampaignBatches}
                  focusDateRequest={focusDateRequest}
                  customScaleLabels={customScaleLabels}
                  tintedGlass={tintedGlass}
                />
              </div>

            </div>
          )}

          {activeTab === 'batch' && (
            <BatchForm
              recipes={recipes}
              existingBatches={batches}
              preventatives={preventatives}
              shiftConfig={shiftConfig}
              onAddBatch={handleAddBatch}
              envaseLinesCount={envaseLinesCount}
              setupTimes={setupTimes}
              customAssets={customAssets}
              tintedGlass={tintedGlass}
            />
          )}

          {activeTab === 'product' && (
            <ProductForm
              recipes={recipes}
              onSaveRecipe={handleSaveRecipe}
              onDeleteRecipe={handleDeleteRecipe}
              customAssets={customAssets}
              customScales={customScalesList}
              onUpdateCustomScales={setCustomScalesList}
              tintedGlass={tintedGlass}
            />
          )}

          {activeTab === 'preventatives' && (
            <PreventativeForm
              preventatives={preventatives}
              onAddPreventative={handleAddPreventative}
              onDeletePreventative={handleDeletePreventative}
              envaseLinesCount={envaseLinesCount}
              customAssets={customAssets}
            />
          )}

          {activeTab === 'deviations' && (
            <div className="space-y-6 animate-fadeIn" id="deviations-tab-panel">
              {/* STATUS INDICATORS FOR OPERATION REPORT */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700">
                    <Sliders size={18} />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total de Intervenções</span>
                    <span className="text-lg font-black text-slate-800">{deviations.length}</span>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-lg bg-rose-50 text-rose-600">
                    <AlertOctagon size={18} />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Lotes Contaminados</span>
                    <span className="text-lg font-black text-rose-600">
                      {deviations.filter(d => d.type === 'CONTAMINATION' || d.type === 'contaminação').length}
                    </span>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600">
                    <Clock size={18} />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Recálculos de Horas</span>
                    <span className="text-lg font-black text-amber-600">
                      {deviations.filter(d => d.type === 'DELAY' || d.type === 'atraso / reprogramado').length}
                    </span>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
                    <RefreshCw size={18} />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Mudanças de Ativo</span>
                    <span className="text-lg font-black text-indigo-600">
                      {deviations.filter(d => d.type === 'ROUTE_CHANGE' || d.type === 'troca de rota').length}
                    </span>
                  </div>
                </div>
              </div>

              {/* LOG ENTRIES MAIN LIST AREA */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3" id="deviations-log-header">
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider">Histórico de Ocorrências & Estudo de Causa (PCP)</h3>
                    <p className="text-[11px] text-slate-400 font-semibold font-mono">Registro cronológico de incidentes mecânicos, biológicos ou operacionais adaptativos</p>
                  </div>
                  {deviations.length > 0 && (
                    <button
                      onClick={handleClearAllDeviations}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg text-rose-600 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={13} /> Limpar Ocorrências
                    </button>
                  )}
                </div>

                {deviations.length === 0 ? (
                  <div className="py-12 text-center max-w-md mx-auto space-y-3">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto text-xl shadow-xs">
                      ✓
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold text-slate-800 uppercase tracking-widest">Nenhum Desvio Ativo</p>
                      <p className="text-[11px] text-slate-400 font-semibold leading-relaxed">
                        A planta biológica está operando perfeitamente dentro do planejado. Nenhuma contaminação ou desvio de rota foi relatado no momento.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 overflow-hidden">
                    {deviations.map((dev) => {
                      // Custom tags
                      let typeBadge = 'bg-slate-50 text-slate-700 border-slate-200';
                      let typeLabel: string = dev.type;
                      if (dev.type === 'CONTAMINATION' || dev.type === 'contaminação') {
                        typeBadge = 'bg-rose-50 text-rose-700 border-rose-200';
                        typeLabel = 'Contaminação';
                      } else if (dev.type === 'DELAY' || dev.type === 'atraso / reprogramado') {
                        typeBadge = 'bg-amber-50 text-amber-700 border-amber-200';
                        typeLabel = 'Ajuste de Horário';
                      } else if (dev.type === 'ROUTE_CHANGE' || dev.type === 'troca de rota') {
                        typeBadge = 'bg-indigo-50 text-indigo-700 border-indigo-200';
                        typeLabel = 'Troca de Rota';
                      }

                      const displayCategory = dev.category || dev.reason || 'Geral';
                      let categoryBadge = 'bg-slate-50 border border-slate-200 text-slate-700';
                      if (displayCategory === 'Biológico') categoryBadge = 'bg-teal-50 border border-teal-200 text-teal-800';
                      else if (displayCategory === 'Mecânico') categoryBadge = 'bg-cyan-50 border border-cyan-200 text-cyan-800';
                      else if (displayCategory === 'Operacional') categoryBadge = 'bg-slate-50 border border-slate-200 text-slate-700';

                      return (
                        <div key={dev.id} className="py-4 flex flex-col md:flex-row md:items-start justify-between gap-4 font-sans text-xs">
                          <div className="space-y-1.5 flex-1 pr-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${typeBadge}`}>
                                {typeLabel}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${categoryBadge}`}>
                                {displayCategory}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 font-bold">
                                {formatFullDate(dev.timestamp)}
                              </span>
                            </div>

                            <p className="text-[11px] font-mono block">
                              Lote de Produção: <strong className="text-slate-800">{dev.lotNumber}</strong> • Produto: <span className="font-bold">{dev.productName}</span>
                            </p>

                            <div className="bg-slate-50/70 p-3 rounded-lg border border-slate-200 leading-relaxed text-slate-600 max-w-4xl text-[11px]">
                              {dev.notes}
                            </div>
                          </div>

                          <div className="shrink-0 flex md:flex-col items-end gap-1.5 text-right font-mono text-[9px] text-slate-400">
                            <button
                              type="button"
                              onClick={() => handleDeleteDeviation(dev.id)}
                              className="px-2.5 py-1 text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer border border-rose-200 font-sans flex items-center gap-1 font-bold"
                              title="Excluir este desvio"
                            >
                              <Trash2 size={12} /> Excluir
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 py-4 px-4 text-center text-[11px] font-medium text-slate-400 shrink-0" id="global-footer">
        © 2026 Aptis Sequenciador • Planejamento e Controle de Produção de Lotes de Multiplicação Bacteriana • Aptis Industrial Suite
      </footer>

      {showAnalyseModal && typeof document !== 'undefined' && createPortal(
        <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
          <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center z-[9999] p-4 animate-fadeIn font-sans">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col">
              {/* Header */}
              <div className="p-6 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shadow-2xs">
                    <PlayCircle size={20} className="animate-pulse" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider">Otimizador de Início Mensal (APS)</h3>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                      Meta de volume analisada: <span className="font-bold text-slate-700">{analyseMetaVolume.toLocaleString('pt-BR')} L</span>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAnalyseModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <XCircle size={20} />
                </button>
              </div>

              {/* Toggle bar for Month boundary constraint */}
              <div className="px-6 py-3 bg-indigo-50/50 border-b border-slate-100 flex items-center justify-between shrink-0 select-none">
                <span className="text-[11px] text-slate-500 font-bold flex items-center gap-1.5">
                  <Sliders size={12} className="text-indigo-500" /> Restringir Produção ao Mês Selecionado:
                </span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restrictToMonth}
                    onChange={(e) => handleToggleRestrict(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                  <span className="ml-2 text-[10px] font-bold text-slate-700 uppercase tracking-tight">
                    {restrictToMonth ? 'Restringir ao Mês Ativo' : 'Sem Restrição (Campanha Completa)'}
                  </span>
                </label>
              </div>

              {/* Content */}
              <div className="p-6 overflow-y-auto flex-1 space-y-4">
                {isAnalysing ? (
                  <div className="flex flex-col items-center justify-center py-16 space-y-4">
                    <div className="w-12 h-12 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin"></div>
                    <div className="text-center space-y-2 w-full max-w-xs">
                      <p className="text-xs font-bold text-slate-700">Varrendo o calendário mensal... {analyseProgress}%</p>
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden shadow-2xs p-0.5">
                        <div className="bg-indigo-600 h-full rounded-full transition-all duration-300" style={{ width: `${analyseProgress}%` }}></div>
                      </div>
                      <p className="text-[10px] text-slate-400 font-medium">Simulando reatores, setups de CIP, escalas e preventivas em tempo real.</p>
                    </div>
                  </div>
                ) : !hasRunAnalysis ? (
                  <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
                    <div className="w-16 h-16 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center text-3xl shadow-2xs animate-bounce">
                      ⚡
                    </div>
                    <div className="space-y-1.5 max-w-md">
                      <h4 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider">Pronto para Iniciar a Varredura</h4>
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                        Ajuste os parâmetros de restrição mensal na barra acima. O otimizador simulará cenários ao longo do mês para encontrar as melhores datas de partida e otimizar setups de CIP e reatores sem travar a tela.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setHasRunAnalysis(true);
                        performAnalysis(restrictToMonth);
                      }}
                      className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-md hover:scale-[1.02] cursor-pointer"
                    >
                      Executar Análise de Cenários
                    </button>
                  </div>
                ) : (
                  <>
                    {analyseResults.length === 0 ? (
                      <div className="p-5 bg-rose-50 border border-rose-200 rounded-2xl text-center space-y-3">
                        <p className="text-xs font-bold text-rose-700">Nenhum ponto de início viável encontrado</p>
                        <p className="text-[10px] text-rose-600 leading-normal">
                          O volume solicitado ou as restrições físicas (capacidade dos ativos ou preventivas) impedem que qualquer lote seja concluído neste mês sob o cenário atual.
                        </p>
                        <button
                          onClick={() => {
                            setHasRunAnalysis(true);
                            performAnalysis(restrictToMonth);
                          }}
                          className="px-4 py-2 bg-white border border-rose-200 text-rose-700 text-xs font-bold rounded-lg transition-all shadow-2xs cursor-pointer hover:bg-rose-100/50"
                        >
                          Tentar Novamente
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3.5">
                        <div className="flex justify-between items-center mb-1">
                          <p className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400">Opções de Início Recomendadas:</p>
                          <button
                            onClick={() => {
                              setHasRunAnalysis(true);
                              performAnalysis(restrictToMonth);
                            }}
                            className="text-[10px] text-indigo-600 font-extrabold hover:underline cursor-pointer"
                          >
                            Recalcular Cenários
                          </button>
                        </div>
                        {analyseResults.map((sug, idx) => {
                          const percent = Math.min(100, Math.round((sug.volumeScheduled / analyseMetaVolume) * 100));
                          const isPerfect = percent === 100;
                          const missingVolume = Math.max(0, analyseMetaVolume - sug.volumeScheduled);

                          return (
                            <div
                              key={sug.startDateTime}
                              className={`p-4 border rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all hover:shadow-xs ${
                                idx === 0
                                  ? 'bg-indigo-50/20 border-indigo-200 shadow-2xs'
                                  : 'bg-slate-50/50 border-slate-200'
                              }`}
                            >
                              <div className="space-y-3 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                    idx === 0
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-200 text-slate-600'
                                  }`}>
                                    {idx === 0 ? '🏆 Opção Ideal' : `${idx + 1}ª Sugestão`}
                                  </span>

                                  {sug.requiresBypass ? (
                                    <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 flex items-center gap-0.5">
                                      ⚠️ Horas Extras ({sug.errorsCount})
                                    </span>
                                  ) : (
                                    <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                      ✅ Turno Padrão
                                    </span>
                                  )}
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-xs">
                                  <div>
                                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Início</span>
                                    <span className="font-bold text-slate-700">{formatFullDate(sug.startDateTime)}</span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Previsão Fim</span>
                                    <span className="font-bold text-slate-700">{formatFullDate(sug.endDateTime)}</span>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                                    <span>Volume Total Encaixado:</span>
                                    <span className={isPerfect ? 'text-emerald-600 font-mono' : 'text-slate-700 font-mono'}>
                                      {sug.volumeScheduled.toLocaleString('pt-BR')} L <span className="text-[9px] text-slate-400 font-normal">({percent}% da Meta de {analyseMetaVolume.toLocaleString('pt-BR')} L)</span>
                                    </span>
                                  </div>
                                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full transition-all duration-500 ${isPerfect ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                      style={{ width: `${percent}%` }}
                                    ></div>
                                  </div>
                                  {missingVolume > 0 && (
                                    <p className="text-[9px] font-semibold text-rose-500">
                                      *Faltariam {missingVolume.toLocaleString('pt-BR')} L para atingir a meta total neste período.
                                    </p>
                                  )}
                                </div>

                                {sug.productDetails && sug.productDetails.length > 0 && (
                                  <div className="mt-2.5 pt-2 border-t border-slate-200/80 space-y-1.5">
                                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 font-mono block">
                                      Detalhamento de Encaixe por Produto:
                                    </span>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                      {sug.productDetails.map(pDetail => {
                                        const pPercent = pDetail.targetVolume > 0 
                                          ? Math.min(100, Math.round((pDetail.scheduledVolume / pDetail.targetVolume) * 100))
                                          : 100;
                                        const colorOb = COLOR_OPTIONS.find(o => o.value === pDetail.color) || COLOR_OPTIONS[0];
                                        const pMissing = Math.max(0, pDetail.targetVolume - pDetail.scheduledVolume);

                                        return (
                                          <div key={pDetail.recipeId} className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200/80 text-[11px] shadow-2xs">
                                            <div className="flex items-center gap-1.5 truncate mr-2">
                                              <span className={`w-2 h-2 rounded-full ${colorOb.bg} border ${colorOb.border} shrink-0`}></span>
                                              <span className="font-bold text-slate-800 truncate">{pDetail.recipeName}</span>
                                            </div>
                                            <div className="text-right font-mono text-[10px] shrink-0">
                                              <div className="font-bold text-slate-700">
                                                {pDetail.scheduledVolume.toLocaleString('pt-BR')} L <span className="text-slate-400 font-normal">/ {pDetail.targetVolume.toLocaleString('pt-BR')} L</span>
                                              </div>
                                              {pMissing > 0 ? (
                                                <span className="text-[9px] font-bold text-rose-600">
                                                  Faltam: -{pMissing.toLocaleString('pt-BR')} L ({pPercent}%)
                                                </span>
                                              ) : (
                                                <span className="text-[9px] font-bold text-emerald-600">
                                                  ✓ 100% ({pDetail.batchesScheduledCount} {pDetail.batchesScheduledCount === 1 ? 'lote' : 'lotes'})
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>

                              <button
                                onClick={() => handleApplySuggestion(sug)}
                                className={`py-2 px-4 rounded-xl text-xs font-bold transition-all shadow-2xs hover:scale-[1.02] active:scale-[0.98] cursor-pointer shrink-0 md:self-center self-end ${
                                  idx === 0
                                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                    : 'bg-white border border-slate-300 hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                Aplicar e Agendar
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-slate-100 flex justify-end shrink-0 bg-slate-50">
                <button
                  onClick={() => setShowAnalyseModal(false)}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-2xs"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Pending Shift Bypass Interactive Confirmation Modal */}
      {pendingShiftBypassModalData && typeof document !== 'undefined' && createPortal(
        <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in font-sans">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
              {/* Header */}
              <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-amber-500/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-bold">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Conflito de Turnos Operacionais</h3>
                    <p className="text-[11px] text-amber-700 font-semibold">Lotes gerados fora da jornada padrão de trabalho</p>
                  </div>
                </div>
                <button
                  onClick={() => setPendingShiftBypassModalData(null)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Content Body */}
              <div className="p-5 space-y-4 overflow-y-auto">
                <div className="p-3 bg-amber-50 border border-amber-200/60 rounded-xl text-xs text-amber-900 leading-relaxed font-medium">
                  O otimizador identificou que <strong>{pendingShiftBypassModalData.outOfShiftBatches.length} lote(s)</strong> possuem etapas de inoculação ou envase em dias/horários fora dos turnos ativos da fábrica (ex: finais de semana ou horários não cadastrados).
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Lotes Sinalizados Fora do Turno:
                  </label>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {pendingShiftBypassModalData.outOfShiftBatches.map((b) => {
                      const recipe = recipes.find(r => r.id === b.productId);
                      const endStep = getConclusiveStep(b, recipe);
                      const err = pendingShiftBypassModalData.errors.find(e => e.lotNumber === b.lotNumber);

                      return (
                        <div key={b.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-xs">
                          <div className="flex items-center justify-between font-mono font-bold text-slate-800">
                            <span>{b.lotNumber} - {recipe?.name || 'Bio-Lote'}</span>
                            <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-sans font-bold">
                              Fora de Turno
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            <strong>Início Lote:</strong> {formatFullDate(b.startDateTime)}
                          </div>
                          {endStep && (
                            <div className="text-[11px] text-slate-600">
                              <strong>Previsão Etapa Final ({endStep.scaleType}):</strong> {formatFullDate(endStep.startDateTime)}
                            </div>
                          )}
                          {err && (
                            <div className="text-[10px] text-rose-600 font-semibold pt-1">
                              ⚠️ {err.reason}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="text-xs text-slate-600 font-semibold text-center pt-2">
                  Deseja incluir estes lotes no gráfico de Gantt (Horas Extras / Turno Flexível)?
                </p>
              </div>

              {/* Footer Buttons */}
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
                <button
                  onClick={() => setPendingShiftBypassModalData(null)}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-2xs"
                >
                  Não, Descartar Fora de Turno
                </button>
                <button
                  onClick={() => {
                    const toConfirm = pendingShiftBypassModalData.outOfShiftBatches;
                    const confirmedLots = new Set(toConfirm.map(b => b.lotNumber));
                    setBatches(prev => [...prev, ...toConfirm]);
                    setPlanningErrors(prev => prev.filter(e => !confirmedLots.has(e.lotNumber)));
                    if (toConfirm.length > 0) {
                      setFocusDateRequest({ dateIso: toConfirm[0].startDateTime, token: Date.now() });
                    }
                    setPendingShiftBypassModalData(null);
                  }}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <span>Sim, Programar Lotes no Gantt</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
