'use client';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Asset, ScaleType, FactoryScaleCounts } from '../types';
import { Edit3, Plus, Trash2, RotateCcw, Check, Sliders, ShieldCheck, ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSequenciadorFeedback } from './PremiumFeedback';

interface IndustrialAssetsManagerProps {
  assets: Asset[];
  scaleCounts: FactoryScaleCounts;
  onUpdateAsset: (id: string, name: string, capacityLiters?: number) => void;
  onAddAsset: (scaleType: ScaleType, name?: string, capacityLiters?: number) => void;
  onDeleteAsset: (id: string) => void;
  onResetAssets: () => void;
  customScalesList?: string[];
  onUpdateCustomScales?: (scales: string[]) => void;
  customScaleLabels?: Record<ScaleType, string>;
  onUpdateCustomScaleLabels?: (labels: Record<ScaleType, string>) => void;
  onDeleteScaleAssets?: (scale: ScaleType) => void;
  tintedGlass?: boolean;
}

const DEFAULT_SCALE_LABELS: Record<ScaleType, string> = {
  'Erlenmeyer': 'Rotas Erlenmeyer',
  'Balão': 'Rotas Balão',
  '100L': 'Biorreatores 100L',
  '500L': 'Biorreatores 500L',
  '3000_5000L': 'Biorreatores 3.000L / 5.000L',
  'Envase': 'Linhas de Envase / Máquinas'
};

const BASE_SCALE_TYPES: ScaleType[] = ['Erlenmeyer', 'Balão', '100L', '500L', '3000_5000L', 'Envase'];

function IndustrialAssetsManager({
  assets,
  onUpdateAsset,
  onAddAsset,
  onDeleteAsset,
  onResetAssets,
  customScalesList: propCustomScales = [],
  onUpdateCustomScales,
  customScaleLabels: propCustomLabels,
  onUpdateCustomScaleLabels,
  onDeleteScaleAssets
}: IndustrialAssetsManagerProps) {
  const { notify, confirmAction } = useSequenciadorFeedback();
  const [activeScaleTab, setActiveScaleTab] = useState<ScaleType>('3000_5000L');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCapacity, setEditCapacity] = useState<number | undefined>(undefined);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const [localCustomScales, setLocalCustomScales] = useState<string[]>([]);
  const customScalesList = onUpdateCustomScales ? propCustomScales : localCustomScales;
  const updateCustomScales = onUpdateCustomScales || setLocalCustomScales;

  const cleanCustomScales = customScalesList.filter(s => !BASE_SCALE_TYPES.includes(s as ScaleType));
  const allScaleTypes: ScaleType[] = [
    ...BASE_SCALE_TYPES,
    ...(cleanCustomScales as ScaleType[])
  ];

  const [localScaleLabels, setLocalScaleLabels] = useState<Record<ScaleType, string>>(DEFAULT_SCALE_LABELS);
  const customScaleLabels: Record<ScaleType, string> = propCustomLabels
    ? { ...DEFAULT_SCALE_LABELS, ...propCustomLabels }
    : localScaleLabels;
  const updateScaleLabels = onUpdateCustomScaleLabels || setLocalScaleLabels;

  const [editingTabScale, setEditingTabScale] = useState<ScaleType | null>(null);
  const [editTabLabelInput, setEditTabLabelInput] = useState<string>('');

  // New scale tab creation state
  const [showAddScaleModal, setShowAddScaleModal] = useState<boolean>(false);
  const [newScaleTabName, setNewScaleTabName] = useState<string>('');

  const handleSaveTabLabel = (scale: ScaleType) => {
    const clean = editTabLabelInput.trim();
    if (!clean) return;
    const updated = { ...customScaleLabels, [scale]: clean };
    updateScaleLabels(updated);
    setEditingTabScale(null);
  };

  const handleCreateNewScaleTab = (e: React.FormEvent) => {
    e.preventDefault();
    const nameClean = newScaleTabName.trim();
    if (!nameClean) return;

    const key = nameClean;
    if (!cleanCustomScales.includes(key) && !BASE_SCALE_TYPES.includes(key)) {
      updateCustomScales([...cleanCustomScales, key]);
    }

    updateScaleLabels({ ...customScaleLabels, [key]: nameClean });

    setActiveScaleTab(key as ScaleType);
    setShowAddScaleModal(false);
    setNewScaleTabName('');
    setShowAddForm(true);
  };

  const handleDeleteCustomScaleTab = async (scale: ScaleType) => {
    const assetsInScale = assets.filter(a => a.scaleType === scale).length;
    const msg = assetsInScale > 0
      ? `Deseja excluir a escala "${customScaleLabels[scale] || scale}" e remover seus ${assetsInScale} equipamento(s)?`
      : `Deseja excluir a escala "${customScaleLabels[scale] || scale}"?`;
    const confirmed = await confirmAction({
      title: 'Excluir Escala Customizada',
      description: msg,
      confirmLabel: 'Excluir Escala',
      variant: 'danger'
    });
    if (confirmed) {
      updateCustomScales(cleanCustomScales.filter(s => s !== scale));

      const copyLabels = { ...customScaleLabels };
      delete copyLabels[scale];
      updateScaleLabels(copyLabels);

      if (onDeleteScaleAssets) {
        onDeleteScaleAssets(scale);
      }

      setActiveScaleTab('3000_5000L');
      notify('Escala customizada removida.', 'info');
    }
  };

  const handleMoveScaleTab = (scale: ScaleType, direction: 'left' | 'right') => {
    const currentIndex = cleanCustomScales.indexOf(scale);
    if (currentIndex < 0) return;
    const targetIndex = direction === 'left' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= cleanCustomScales.length) return;

    const reordered = [...cleanCustomScales];
    const temp = reordered[currentIndex];
    reordered[currentIndex] = reordered[targetIndex];
    reordered[targetIndex] = temp;
    updateCustomScales(reordered);
  };

  // New asset form
  const [newName, setNewName] = useState('');
  const [newCapacity, setNewCapacity] = useState<number>(5000);
  const [showAddForm, setShowAddForm] = useState(false);

  const scaleAssets = assets.filter(a => a.scaleType === activeScaleTab);

  const handleStartEdit = (asset: Asset) => {
    setEditingId(asset.id);
    setEditName(asset.name);
    setEditCapacity(asset.capacityLiters);
  };

  const handleSaveEdit = (id: string) => {
    if (!editName.trim()) return;
    onUpdateAsset(id, editName.trim(), editCapacity);
    setEditingId(null);
  };

  const handleCreateAsset = (e: React.FormEvent) => {
    e.preventDefault();
    onAddAsset(activeScaleTab, newName.trim() || undefined, newCapacity || undefined);
    setNewName('');
    setShowAddForm(false);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden lg:col-span-3 transition-all" id="assets-manager-root">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-slate-900 text-white rounded-xl shadow-xs shrink-0">
            <Sliders size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-800 text-xs sm:text-sm uppercase tracking-wider">
                Mapeamento de Equipamentos & Nomenclatura da Planta
              </h3>
              <span className="hidden sm:inline-block px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full text-[10px] font-black uppercase tracking-tight">
                {assets.length} ativos
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5">
              Personalize nomes, códigos industriais (TAGs) e capacidades em Litros dos vasos da fábrica.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shadow-2xs"
            title={isCollapsed ? "Expandir mapeamento de equipamentos" : "Minimizar mapeamento de equipamentos"}
          >
            {isCollapsed ? (
              <>
                <ChevronDown size={14} /> Expandir Mapeamento
              </>
            ) : (
              <>
                <ChevronUp size={14} /> Minimizar
              </>
            )}
          </button>

          <button
            type="button"
            onClick={async () => {
              const confirmed = await confirmAction({
                title: 'Restaurar Ativos Padrão',
                description: 'Deseja restaurar a nomenclatura e o quantitativo padrão de equipamentos da fábrica?',
                confirmLabel: 'Restaurar Padrão',
                variant: 'warning'
              });
              if (confirmed) {
                onResetAssets();
                notify('Ativos da planta restaurados ao padrão.', 'success');
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shadow-2xs"
            title="Restaurar nomenclatura padrão dos reatores"
          >
            <RotateCcw size={13} /> Restaurar Padrão
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>
          {/* Scale Type Tabs */}
          <div className="px-4 sm:px-5 pt-3.5 border-b border-slate-100 bg-slate-50/20">
            <div className="flex flex-wrap gap-1.5 items-center">
              {allScaleTypes.map((scale) => {
                const count = assets.filter(a => a.scaleType === scale).length;
                const isActive = activeScaleTab === scale;
                const labelText = customScaleLabels[scale] || (DEFAULT_SCALE_LABELS[scale] || scale);
                const isEditingThisTab = editingTabScale === scale;
                const isCustom = !BASE_SCALE_TYPES.includes(scale);
                const customIdx = cleanCustomScales.indexOf(scale);

                return (
                  <div
                    key={scale}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl transition-all flex items-center gap-1.5 border-t border-x ${
                      isActive
                        ? 'bg-white text-slate-900 border-slate-200 border-b-white -mb-px font-extrabold shadow-2xs'
                        : 'bg-slate-100/70 text-slate-500 border-transparent hover:bg-slate-200/70'
                    }`}
                  >
                    {isEditingThisTab ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={editTabLabelInput}
                          onChange={(e) => setEditTabLabelInput(e.target.value)}
                          className="px-1.5 py-0.5 bg-white border border-indigo-400 rounded text-xs font-bold text-slate-900 w-32 focus:outline-none"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveTabLabel(scale);
                            if (e.key === 'Escape') setEditingTabScale(null);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveTabLabel(scale)}
                          className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700 cursor-pointer"
                          title="Salvar nome da aba"
                        >
                          <Check size={11} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveScaleTab(scale)}
                        className="flex items-center gap-1.5 cursor-pointer text-left"
                      >
                        <span>{labelText}</span>
                        {isActive && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTabScale(scale);
                              setEditTabLabelInput(labelText);
                            }}
                            className="p-0.5 text-slate-400 hover:text-indigo-600 rounded transition-colors cursor-pointer"
                            title="Editar nome desta aba de escala"
                          >
                            <Edit3 size={11} />
                          </span>
                        )}
                      </button>
                    )}

                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      count > 0 ? (isActive ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700') : 'bg-rose-100 text-rose-700 font-extrabold'
                    }`}>
                      {count}
                    </span>

                    {isCustom && isActive && (
                      <div className="flex items-center gap-0.5">
                        {cleanCustomScales.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={customIdx <= 0}
                              onClick={(e) => { e.stopPropagation(); handleMoveScaleTab(scale, 'left'); }}
                              className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded cursor-pointer"
                              title="Mover aba para a esquerda"
                            >
                              <ChevronLeft size={11} />
                            </button>
                            <button
                              type="button"
                              disabled={customIdx >= cleanCustomScales.length - 1}
                              onClick={(e) => { e.stopPropagation(); handleMoveScaleTab(scale, 'right'); }}
                              className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded cursor-pointer"
                              title="Mover aba para a direita"
                            >
                              <ChevronRight size={11} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleDeleteCustomScaleTab(scale); }}
                          className="p-0.5 text-rose-500 hover:text-rose-700 hover:bg-rose-100 rounded transition-colors cursor-pointer"
                          title="Excluir esta aba personalizada"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setNewScaleTabName('');
                  setShowAddScaleModal(true);
                }}
                className="px-3 py-2 text-xs font-black text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-t-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs ml-1"
                title="Adicionar uma nova escala, reator ou rota para a planta"
              >
                <Plus size={13} />
                <span>+ Nova Escala / Rota</span>
              </button>
            </div>
          </div>

          {/* Modal / Form for Add New Scale Tab */}
          {showAddScaleModal && (
            <form onSubmit={handleCreateNewScaleTab} className="mx-4 sm:mx-5 mt-4 p-4 bg-indigo-900 text-white rounded-xl space-y-3 animate-fadeIn shadow-lg">
              <div className="flex items-center justify-between border-b border-indigo-700/60 pb-2">
                <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5 text-indigo-100">
                  <Plus size={15} /> Cadastrar Nova Escala / Rota de Equipamento
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddScaleModal(false)}
                  className="text-xs text-indigo-300 hover:text-white font-bold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              <div>
                <label className="text-[10px] font-bold text-indigo-200 uppercase tracking-tight block">Nome da Nova Escala (ex: Biorreatores 10.000L, Prefiltro, Rota C)</label>
                <input
                  type="text"
                  value={newScaleTabName}
                  onChange={(e) => setNewScaleTabName(e.target.value)}
                  placeholder="Ex: Biorreatores 10.000L"
                  className="w-full mt-1 px-3 py-2 bg-slate-950 border border-indigo-500 rounded-lg text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  autoFocus
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddScaleModal(false)}
                  className="px-3 py-1.5 bg-indigo-800 hover:bg-indigo-700 text-indigo-100 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-lg text-xs font-extrabold transition-colors cursor-pointer shadow-sm flex items-center gap-1"
                >
                  <Check size={14} /> Criar Escala
                </button>
              </div>
            </form>
          )}

          {/* Tab Content */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Equipamentos Ativos na Escala ({scaleAssets.length} unidade{scaleAssets.length === 1 ? '' : 's'})
              </span>

              <button
                type="button"
                onClick={() => {
                  setNewName('');
                  if (activeScaleTab === '3000_5000L') setNewCapacity(5000);
                  else if (activeScaleTab === '500L') setNewCapacity(500);
                  else if (activeScaleTab === '100L') setNewCapacity(100);
                  else {
                    const match = activeScaleTab.match(/(\d+)/);
                    setNewCapacity(match ? parseInt(match[1], 10) : 1000);
                  }
                  setShowAddForm(true);
                }}
                className="flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-2xs"
              >
                <Plus size={14} /> Adicionar Reator / Linha
              </button>
            </div>

            {/* Create new asset modal inline form */}
            {showAddForm && (
              <form onSubmit={handleCreateAsset} className="p-4 bg-indigo-50/90 border border-indigo-200 rounded-xl space-y-3 animate-fadeIn shadow-xs">
                <div className="flex items-center justify-between border-b border-indigo-200/80 pb-2">
                  <span className="text-xs font-extrabold text-indigo-950 uppercase tracking-tight flex items-center gap-1">
                    <Plus size={14} /> Novo Equipamento / Linha para {customScaleLabels[activeScaleTab] || (DEFAULT_SCALE_LABELS[activeScaleTab] || activeScaleTab)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="text-xs text-indigo-700 font-bold hover:text-indigo-950 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 uppercase tracking-tight block">Nome / Tag Industrial</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={activeScaleTab === '3000_5000L' ? 'Ex: Reator F-101 ou B17' : 'Ex: Linha Envase 4'}
                      className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg font-semibold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                      autoFocus
                    />
                  </div>

                  {activeScaleTab !== 'Erlenmeyer' && activeScaleTab !== 'Balão' && (
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase tracking-tight block">Capacidade Útil (Litros)</label>
                      <input
                        type="number"
                        min="1"
                        value={newCapacity || ''}
                        onChange={(e) => setNewCapacity(parseInt(e.target.value) || 0)}
                        className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow-md flex items-center gap-1.5 uppercase tracking-wider"
                  >
                    <Check size={14} /> Salvar Novo Equipamento
                  </button>
                </div>
              </form>
            )}

            {/* List of assets in active scale */}
            {scaleAssets.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-400 space-y-1.5">
                <ShieldCheck size={26} className="mx-auto text-slate-300" />
                <p className="text-xs font-semibold text-slate-600">Nenhum equipamento cadastrado nesta escala.</p>
                <p className="text-[11px] text-slate-400">Esta escala será desativada do Gantt e das receitas para este cliente.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {scaleAssets.map((asset) => {
              const isEditing = editingId === asset.id;

              return (
                <div
                  key={asset.id}
                  className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                    isEditing
                      ? 'bg-amber-50/70 border-amber-300 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="px-2 py-1 bg-white border border-amber-400 rounded font-bold text-xs text-slate-900 w-full"
                          placeholder="Nome / Tag do vaso"
                        />
                      </div>
                      {activeScaleTab !== 'Erlenmeyer' && activeScaleTab !== 'Balão' && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Capacidade:</span>
                          <input
                            type="number"
                            min="1"
                            value={editCapacity || ''}
                            onChange={(e) => setEditCapacity(e.target.value ? parseInt(e.target.value) : undefined)}
                            className="w-24 px-2 py-0.5 bg-white border border-amber-400 rounded font-mono font-bold text-xs"
                          />
                          <span className="text-xs font-bold text-slate-500 font-mono">L</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(asset.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Check size={12} /> Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] font-bold transition-colors cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800 text-xs font-mono">{asset.name}</span>
                          {asset.capacityLiters && (
                            <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-mono font-bold border border-slate-200">
                              {asset.capacityLiters.toLocaleString('pt-BR')} L
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 block font-mono">ID no Sistema: {asset.id}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(asset)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                          title="Editar nome e capacidade do equipamento"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const confirmed = await confirmAction({
                              title: 'Excluir Equipamento',
                              description: `Deseja remover o equipamento "${asset.name}" do mapeamento da fábrica?`,
                              confirmLabel: 'Excluir Equipamento',
                              variant: 'danger'
                            });
                            if (confirmed) {
                              onDeleteAsset(asset.id);
                              notify(`Equipamento "${asset.name}" removido.`, 'info');
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Excluir equipamento"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  )}
</div>
  );
}

export default React.memo(IndustrialAssetsManager);
