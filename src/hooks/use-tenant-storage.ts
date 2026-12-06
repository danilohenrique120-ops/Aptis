'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTenant } from '@/context/tenant-context';
import { supabase } from '@/lib/supabase';

function getSafeStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setSafeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function isValidValue(val: unknown): boolean {
  return val !== null && val !== undefined;
}

const SEEDED_DEMO_TENANT_IDS = new Set(['tenant-dhp', 'tenant-demo']);

function resolveTenantInitialValue<T>(
  targetTenantId: string,
  targetCacheKey: string,
  dv: T | (() => T)
): T {
  const cached = getSafeStorage(targetCacheKey);
  if (cached) {
    try {
      const parsed: unknown = JSON.parse(cached);
      if (isValidValue(parsed)) {
        return parsed as T;
      }
    } catch {}
  }

  const rawDefault = typeof dv === 'function' ? (dv as () => T)() : dv;

  // Todo cliente contratante real (fora dos ambientes master/demo)
  // inicializa 100% limpo, sem dados fictícios de exemplo.
  if (!SEEDED_DEMO_TENANT_IDS.has(targetTenantId) && Array.isArray(rawDefault)) {
    return [] as unknown as T;
  }

  return rawDefault;
}

/**
 * Hook universal de persistência multi-tenant com Supabase + cache local otimista + real-time.
 * Garante isolamento estrito por `tenantId`: trocar de login nunca mistura dados entre contas.
 */
export function useTenantStorage<T>(
  toolId: string,
  dataKey: string,
  defaultValue: T | (() => T)
): [T, (valOrUpdater: T | ((prev: T) => T)) => void, boolean] {
  const { currentTenant } = useTenant();
  const tenantId = currentTenant?.id || 'tenant-dhp';
  const rowId = `${tenantId}:${toolId}:${dataKey}`;
  const localCacheKey = `aptis_${tenantId}_${toolId}_${dataKey}`;

  const defaultValueRef = useRef(defaultValue);
  useEffect(() => {
    defaultValueRef.current = defaultValue;
  });

  const [entry, setEntry] = useState<{ key: string; value: T }>(() => ({
    key: localCacheKey,
    value: resolveTenantInitialValue(tenantId, localCacheKey, defaultValue)
  }));

  const [isSynced, setIsSynced] = useState<boolean>(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Isolamento imediato em tempo de renderização caso o tenant mude
  const currentValue: T =
    entry.key === localCacheKey
      ? entry.value
      : resolveTenantInitialValue(tenantId, localCacheKey, defaultValue);

  // Carrega da nuvem (Supabase) e escuta atualizações em Realtime
  useEffect(() => {
    let isCancelled = false;

    async function loadCloudData() {
      try {
        const { data, error } = await supabase
          .from('tenant_tool_data')
          .select('data')
          .eq('id', rowId)
          .maybeSingle();

        if (error) {
          const fallbackVal = resolveTenantInitialValue(
            tenantId,
            localCacheKey,
            defaultValueRef.current
          );
          if (!isCancelled) {
            setEntry({ key: localCacheKey, value: fallbackVal });
          }
          console.warn(`[useTenantStorage] Aviso ao carregar ${rowId}:`, error.message);
          return;
        }

        if (!isCancelled && data && isValidValue(data.data)) {
          const cloudVal = data.data as T;
          setEntry({ key: localCacheKey, value: cloudVal });
          setSafeStorage(localCacheKey, JSON.stringify(cloudVal));
          setIsSynced(true);
        } else if (!isCancelled && (!data || !isValidValue(data.data))) {
          // Nuvem ainda não possui este registro para este tenant específico:
          // resolve estritamente o valor inicial DESTE tenant (jamais de outro login!)
          const isolatedSeed = resolveTenantInitialValue(
            tenantId,
            localCacheKey,
            defaultValueRef.current
          );
          setEntry({ key: localCacheKey, value: isolatedSeed });

          if (isValidValue(isolatedSeed)) {
            try {
              const { error: upErr } = await supabase
                .from('tenant_tool_data')
                .upsert(
                  {
                    id: rowId,
                    tenant_id: tenantId,
                    tool_id: toolId,
                    data_key: dataKey,
                    data: isolatedSeed,
                    updated_at: new Date().toISOString()
                  },
                  { onConflict: 'id' }
                );
              if (!upErr && !isCancelled) setIsSynced(true);
            } catch (seedErr) {
              console.warn(`[useTenantStorage] Aviso ao semear nuvem para ${rowId}:`, seedErr);
            }
          }
        }
      } catch (err) {
        console.warn(`[useTenantStorage] Falha de conexão ao carregar ${rowId}:`, err);
      }
    }

    loadCloudData();

    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(`tenant_tool_sync_${rowId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'tenant_tool_data',
            filter: `id=eq.${rowId}`
          },
          payload => {
            const newRow = payload.new as { data?: unknown } | undefined;
            if (!isCancelled && newRow && isValidValue(newRow.data)) {
              const incoming = newRow.data as T;
              setEntry({ key: localCacheKey, value: incoming });
              setSafeStorage(localCacheKey, JSON.stringify(incoming));
            }
          }
        )
        .subscribe(status => {
          if (status === 'SUBSCRIBED') {
            setIsSynced(true);
          }
        });
    } catch (chanErr) {
      console.warn(`[useTenantStorage] Realtime indisponível para ${rowId}:`, chanErr);
    }

    return () => {
      isCancelled = true;
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [tenantId, toolId, dataKey, rowId, localCacheKey]);

  // Setter que atualiza estado local imediatamente e sincroniza com a nuvem
  const setPersistedState = useCallback(
    (valOrUpdater: T | ((prev: T) => T)) => {
      setEntry(prev => {
        const baseVal =
          prev.key === localCacheKey
            ? prev.value
            : resolveTenantInitialValue(tenantId, localCacheKey, defaultValueRef.current);

        const nextVal =
          typeof valOrUpdater === 'function'
            ? (valOrUpdater as (prevVal: T) => T)(baseVal)
            : valOrUpdater;

        setSafeStorage(localCacheKey, JSON.stringify(nextVal));

        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current);
        }

        saveTimeoutRef.current = setTimeout(async () => {
          try {
            const { error } = await supabase.from('tenant_tool_data').upsert(
              {
                id: rowId,
                tenant_id: tenantId,
                tool_id: toolId,
                data_key: dataKey,
                data: nextVal,
                updated_at: new Date().toISOString()
              },
              { onConflict: 'id' }
            );

            if (error) {
              console.warn(`[useTenantStorage] Erro ao sincronizar nuvem para ${rowId}:`, error.message);
            } else {
              setIsSynced(true);
            }
          } catch (err) {
            console.warn(`[useTenantStorage] Exceção ao salvar na nuvem para ${rowId}:`, err);
          }
        }, 400);

        return { key: localCacheKey, value: nextVal };
      });
    },
    [rowId, tenantId, toolId, dataKey, localCacheKey]
  );

  return [currentValue, setPersistedState, isSynced];
}
