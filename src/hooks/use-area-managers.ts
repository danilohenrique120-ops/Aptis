'use client';

import { useCallback } from 'react';
import { useTenantStorage } from './use-tenant-storage';
import { useTenant } from '@/context/tenant-context';
import { AreaManagerAccount } from '@/types';

const DEMO_AREA_MANAGERS: AreaManagerAccount[] = [
  {
    id: 'mgr-demo-usi',
    tenantId: 'tenant-demo',
    name: 'Carlos Silveira',
    email: 'carlos.silveira@horizonteindustrial.com.br',
    password: 'demo2026',
    role: 'sector_manager',
    jobTitle: 'Supervisor de Usinagem CNC',
    allowedSectorIds: ['sec-usinagem'],
    isActive: true,
    createdAt: '2026-01-20'
  },
  {
    id: 'mgr-demo-est',
    tenantId: 'tenant-demo',
    name: 'Mariana Souza',
    email: 'mariana.souza@horizonteindustrial.com.br',
    password: 'demo2026',
    role: 'sector_manager',
    jobTitle: 'Supervisora de Estamparia & Prensas',
    allowedSectorIds: ['sec-estampagem'],
    isActive: true,
    createdAt: '2026-01-20'
  },
  {
    id: 'mgr-demo-mon',
    tenantId: 'tenant-demo',
    name: 'Rodrigo Santoro',
    email: 'rodrigo.santoro@horizonteindustrial.com.br',
    password: 'demo2026',
    role: 'sector_manager',
    jobTitle: 'Coordenador de Montagem & Solda',
    allowedSectorIds: ['sec-montagem'],
    isActive: true,
    createdAt: '2026-01-22'
  },
  {
    id: 'mgr-demo-bio',
    tenantId: 'tenant-demo',
    name: 'Lucas Bernardes',
    email: 'lucas.bernardes@horizonteindustrial.com.br',
    password: 'demo2026',
    role: 'sector_manager',
    jobTitle: 'Especialista de Fermentação & Biorreatores',
    allowedSectorIds: ['sec-biorreatores', 'sec-qualidade'],
    isActive: true,
    createdAt: '2026-01-25'
  }
];

/**
 * Hook multi-tenant para gerenciar Gestores de Área e suas permissões por setor.
 * Os cadastros ficam persistidos no Supabase (`tenant_tool_data`) e no cache local do tenant.
 */
export function useAreaManagers() {
  const { currentTenant } = useTenant();
  const [rawManagers, setManagers, isSynced] = useTenantStorage<AreaManagerAccount[]>(
    'plant-core',
    'area_managers',
    () => (currentTenant?.id === 'tenant-demo' ? DEMO_AREA_MANAGERS : [])
  );

  const managers: AreaManagerAccount[] = Array.isArray(rawManagers) ? rawManagers : [];

  const addManager = useCallback(
    (
      data: Omit<AreaManagerAccount, 'id' | 'tenantId' | 'createdAt'>
    ): AreaManagerAccount => {
      const newManager: AreaManagerAccount = {
        ...data,
        id: `mgr-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
        tenantId: currentTenant.id,
        email: data.email.trim().toLowerCase(),
        name: data.name.trim(),
        createdAt: new Date().toISOString().split('T')[0]
      };

      setManagers(prev => [newManager, ...(Array.isArray(prev) ? prev : [])]);
      return newManager;
    },
    [currentTenant.id, setManagers]
  );

  const updateManager = useCallback(
    (id: string, updates: Partial<AreaManagerAccount>) => {
      setManagers(prev =>
        (Array.isArray(prev) ? prev : []).map(m =>
          m.id === id
            ? {
                ...m,
                ...updates,
                email: updates.email ? updates.email.trim().toLowerCase() : m.email,
                name: updates.name ? updates.name.trim() : m.name
              }
            : m
        )
      );
    },
    [setManagers]
  );

  const deleteManager = useCallback(
    (id: string) => {
      setManagers(prev => (Array.isArray(prev) ? prev : []).filter(m => m.id !== id));
    },
    [setManagers]
  );

  return {
    managers,
    addManager,
    updateManager,
    deleteManager,
    isSynced
  };
}
