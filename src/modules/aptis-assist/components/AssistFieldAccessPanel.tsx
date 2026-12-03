'use client';

import React, { useState } from 'react';
import type { PlantSector } from '@/types/sectors';
import { AssistConfig, AssistSectorContact } from '../types';
import { formatBrazilianPhone } from '../assist-media';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  Printer,
  QrCode,
  Save,
  Smartphone,
  Trash2
} from 'lucide-react';

interface AssistFieldAccessPanelProps {
  tenantId: string;
  tenantName: string;
  sectors: PlantSector[];
  config: AssistConfig;
  onUpdateConfig: (next: AssistConfig) => void;
  onNotify: (msg: string) => void;
  tintedGlass?: boolean;
}

export function AssistFieldAccessPanel({
  tenantId,
  tenantName,
  sectors,
  config,
  onUpdateConfig,
  onNotify,
  tintedGlass = false
}: AssistFieldAccessPanelProps) {
  const [pin, setPin] = useState(config.fieldPin || '2026');
  const [requirePin, setRequirePin] = useState(config.requirePinOnMobile);
  const [newEquipment, setNewEquipment] = useState('');
  const [selectedQrSectorId, setSelectedQrSectorId] = useState(sectors[0]?.id || 'all');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [contactsMap, setContactsMap] = useState<Record<string, AssistSectorContact>>(() => {
    const map: Record<string, AssistSectorContact> = {};
    for (const sec of sectors) {
      const existing = config.sectorContacts.find(c => c.sectorId === sec.id);
      map[sec.id] = existing || {
        sectorId: sec.id,
        sectorName: sec.name,
        managerName: sec.managerName || 'Gestor da Área',
        whatsapp: '',
        email: ''
      };
    }
    return map;
  });

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const mobilePath =
    selectedQrSectorId && selectedQrSectorId !== 'all'
      ? `/assist/${tenantId}?sector=${encodeURIComponent(selectedQrSectorId)}`
      : `/assist/${tenantId}`;
  const fullMobileUrl = `${origin}${mobilePath}`;

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedContacts = sectors.map(
      s =>
        contactsMap[s.id] || {
          sectorId: s.id,
          sectorName: s.name,
          managerName: s.managerName || 'Gestor'
        }
    );

    const extraEmails = updatedContacts
      .map(c => c.email?.trim())
      .filter((v): v is string => Boolean(v));
    const extraWhatsapps = updatedContacts
      .map(c => c.whatsapp?.trim())
      .filter((v): v is string => Boolean(v));

    onUpdateConfig({
      ...config,
      fieldPin: pin.trim() || '2026',
      requirePinOnMobile: requirePin,
      sectorContacts: updatedContacts,
      savedEmails: Array.from(new Set([...config.savedEmails, ...extraEmails])),
      savedWhatsapps: Array.from(new Set([...config.savedWhatsapps, ...extraWhatsapps]))
    });
    onNotify('Configurações de acesso de campo, PIN e contatos de escalonamento salvas!');
  };

  const handleAddEquipment = () => {
    const clean = newEquipment.trim();
    if (!clean || config.equipments.includes(clean)) return;
    onUpdateConfig({
      ...config,
      equipments: [...config.equipments, clean]
    });
    setNewEquipment('');
  };

  const handleRemoveEquipment = (eq: string) => {
    if (config.equipments.length <= 1) return;
    onUpdateConfig({
      ...config,
      equipments: config.equipments.filter(item => item !== eq)
    });
  };

  const cardClass = tintedGlass
    ? 'aptis-glass-dark rounded-3xl p-5 border border-white/10 text-white'
    : 'aptis-glass-light bg-white rounded-3xl p-5 border border-slate-200 text-slate-900 shadow-2xs';

  const inputClass = tintedGlass
    ? 'w-full aptis-glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none'
    : 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 w-full">
      {/* COLUNA ESQUERDA: PLACA DO TERMINAL MOBILE / QR DA LINHA */}
      <div className={`xl:col-span-5 ${cardClass} space-y-4`}>
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
            Acesso Rápido sem Senha de Gestor
          </span>
          <h3 className="text-base font-black flex items-center gap-2 mt-0.5">
            <Smartphone className="w-5 h-5 text-cyan-400" />
            Terminal Mobile da Linha (Celular / Tablet)
          </h3>
          <p className={`text-xs mt-1 ${tintedGlass ? 'text-slate-300' : 'text-slate-600'}`}>
            Envie este link para os tablets das células ou cole na máquina. O operador entra com o PIN da área e acessa apenas o Chat Técnico e abertura de chamados.
          </p>
        </div>

        <div className="text-xs">
          <label className="block font-bold mb-1">Setor Pré-Selecionado no Link:</label>
          <select
            value={selectedQrSectorId}
            onChange={e => setSelectedQrSectorId(e.target.value)}
            className={`${inputClass} font-bold [&>option]:bg-slate-900`}
          >
            <option value="all">Planta Geral (Operador escolhe na tela)</option>
            {sectors.map(s => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>

        {/* Etiqueta Visual de Posto */}
        <div className="rounded-2xl bg-white text-slate-900 p-5 border-2 border-slate-800 space-y-3 text-center shadow-lg">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            APTIS ASSIST • SUPORTE OPERACIONAL DE TURNO
          </div>
          <div className="text-sm font-black">{tenantName}</div>

          <div className="w-28 h-28 mx-auto rounded-2xl bg-slate-950 text-white flex flex-col items-center justify-center gap-1 shadow-md">
            <QrCode className="w-16 h-16 text-cyan-400" />
            <span className="text-[9px] font-mono tracking-wider text-slate-300">APTIS ASSIST</span>
          </div>

          {requirePin && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-300 text-xs font-mono font-bold">
              <KeyRound className="w-3.5 h-3.5 text-blue-600" />
              PIN da Operação: {pin}
            </div>
          )}

          <div className="text-[11px] font-mono bg-slate-100 rounded-lg px-2.5 py-1.5 break-all text-slate-700">
            {fullMobileUrl}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(fullMobileUrl);
                setCopiedUrl(true);
                setTimeout(() => setCopiedUrl(false), 2200);
              } catch {}
            }}
            className={`flex-1 py-2.5 px-3 rounded-xl border font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tintedGlass
                ? 'aptis-glass-subcard border-white/15 text-white'
                : 'bg-slate-100 border-slate-200 text-slate-800'
            }`}
          >
            {copiedUrl ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copiedUrl ? 'Link Copiado!' : 'Copiar Link'}
          </button>

          <a
            href={mobilePath}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold inline-flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-4 h-4" />
            Abrir Modo Operador
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className={`p-2.5 rounded-xl border cursor-pointer ${
              tintedGlass
                ? 'aptis-glass-subcard border-white/15 text-slate-300 hover:text-white'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
            title="Imprimir placa do posto"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* COLUNA DIREITA: PIN, EQUIPAMENTOS E CONTATOS DE ESCALONAMENTO POR SETOR */}
      <form onSubmit={handleSaveSettings} className={`xl:col-span-7 ${cardClass} space-y-5 text-xs`}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h3 className="text-base font-black">
              Governança de Escalonamento &amp; Equipamentos
            </h3>
            <p className="text-xs text-slate-400">
              Configure o PIN dos operadores, os equipamentos da linha e o WhatsApp/E-mail de cada gestor de setor.
            </p>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Save className="w-4 h-4" />
            Salvar Configurações
          </button>
        </div>

        {/* PIN Operacional */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold mb-1">PIN de Acesso do Operador no Celular</label>
            <input
              type="text"
              maxLength={8}
              value={pin}
              onChange={e => setPin(e.target.value)}
              placeholder="Ex: 2026"
              className={`${inputClass} font-mono font-bold`}
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={requirePin}
                onChange={e => setRequirePin(e.target.checked)}
                className="w-4 h-4 rounded text-cyan-500"
              />
              <span>Solicitar PIN ao abrir link mobile da linha</span>
            </label>
          </div>
        </div>

        {/* Lista de Equipamentos Rápidos */}
        <div className="space-y-2">
          <label className="block font-bold">Equipamentos / Linhas Exibidos no Chat</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newEquipment}
              onChange={e => setNewEquipment(e.target.value)}
              placeholder="Adicionar novo equipamento (ex: Autoclave 02, Prensa 400T)..."
              className={inputClass}
            />
            <button
              type="button"
              onClick={handleAddEquipment}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {config.equipments.map(eq => (
              <span
                key={eq}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                  tintedGlass
                    ? 'bg-white/5 border-white/10 text-slate-200'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {eq}
                <button
                  type="button"
                  onClick={() => handleRemoveEquipment(eq)}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Contatos de Escalonamento por Setor */}
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <label className="block font-bold">
            WhatsApp &amp; E-mail dos Gestores para Escalonamento Imediato
          </label>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {sectors.map(sec => {
              const current = contactsMap[sec.id] || {
                sectorId: sec.id,
                sectorName: sec.name,
                managerName: sec.managerName || 'Gestor',
                whatsapp: '',
                email: ''
              };
              return (
                <div
                  key={sec.id}
                  className={`p-3 rounded-2xl border grid grid-cols-1 sm:grid-cols-3 gap-2 items-center ${
                    tintedGlass
                      ? 'aptis-glass-subcard border-white/10'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold truncate">{sec.name}</div>
                    <div className="text-[11px] text-slate-400">{current.managerName}</div>
                  </div>
                  <input
                    type="text"
                    value={current.whatsapp || ''}
                    onChange={e =>
                      setContactsMap(prev => ({
                        ...prev,
                        [sec.id]: {
                          ...current,
                          whatsapp: formatBrazilianPhone(e.target.value)
                        }
                      }))
                    }
                    placeholder="WhatsApp (19) 99999-0000"
                    className={inputClass}
                  />
                  <input
                    type="email"
                    value={current.email || ''}
                    onChange={e =>
                      setContactsMap(prev => ({
                        ...prev,
                        [sec.id]: {
                          ...current,
                          email: e.target.value
                        }
                      }))
                    }
                    placeholder="gestor@empresa.com.br"
                    className={inputClass}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </form>
    </div>
  );
}
