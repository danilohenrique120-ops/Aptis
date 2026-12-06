'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Tenant, User, License, LeadRequest, UserRole } from '@/types';
import { INITIAL_TENANTS, INITIAL_USERS, INITIAL_LICENSES, INITIAL_LEADS } from '@/lib/mock-data';
import { supabase } from '@/lib/supabase';

interface TenantContextType {
  currentTenant: Tenant;
  currentUser: User;
  effectiveUser: User;
  isSimulatingManager: boolean;
  simulateAreaManager: (manager: User | null) => void;
  tenants: Tenant[];
  licenses: License[];
  leads: LeadRequest[];
  isHydrated: boolean;
  switchTenant: (tenantId: string) => void;
  switchUserRole: (role: UserRole) => void;
  toggleLicense: (tenantId: string, toolId: string, forceActive?: boolean) => void;
  hasLicense: (toolId: string) => boolean;
  getActiveLicensesForTenant: (tenantId?: string) => string[];
  addTenant: (tenant: Omit<Tenant, 'id' | 'createdAt'>) => Promise<Tenant>;
  submitLead: (lead: Omit<LeadRequest, 'id' | 'createdAt' | 'status'>) => Promise<void>;
  updateLeadStatus: (leadId: string, status: LeadRequest['status']) => Promise<void>;
  logout: () => Promise<void>;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

const STORAGE_KEYS = {
  TENANTS: 'ecossistema_lider_tenants',
  CURRENT_TENANT_ID: 'ecossistema_lider_current_tenant_id',
  LICENSES: 'ecossistema_lider_licenses',
  USERS: 'ecossistema_lider_users',
  CURRENT_USER_ID: 'ecossistema_lider_current_user_id',
  LEADS: 'ecossistema_lider_leads'
};

function getLocalInitial<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function getLocalString(key: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

// IDs de empresas mock antigas que devem ser expurgadas imediatamente de qualquer navegador
const LEGACY_MOCK_TENANT_IDS = new Set(['tenant-1', 'tenant-2', 'tenant-3', 'dhp-enterprise']);

function getSanitizedTenants(fallback: Tenant[]): Tenant[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(STORAGE_KEYS.TENANTS);
    if (!item) return fallback;
    const parsed: Tenant[] = JSON.parse(item);
    const fallbackIds = new Set(fallback.map(t => t.id));
    const extraValid = parsed.filter(
      t => !LEGACY_MOCK_TENANT_IDS.has(t.id) && !fallbackIds.has(t.id)
    );
    return [...fallback, ...extraValid];
  } catch {
    return fallback;
  }
}

function getSanitizedLicenses(fallback: License[]): License[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(STORAGE_KEYS.LICENSES);
    if (!item) return fallback;
    const parsed: License[] = JSON.parse(item);
    const fallbackKeys = new Set(fallback.map(l => `${l.tenantId}:${l.toolId}`));
    const extraValid = parsed.filter(
      l => !LEGACY_MOCK_TENANT_IDS.has(l.tenantId) && !fallbackKeys.has(`${l.tenantId}:${l.toolId}`)
    );
    return [...fallback, ...extraValid];
  } catch {
    return fallback;
  }
}

function getSanitizedUsers(fallback: User[]): User[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(STORAGE_KEYS.USERS);
    if (!item) return fallback;
    const parsed: User[] = JSON.parse(item);
    const fallbackIds = new Set(fallback.map(u => u.id));
    const extraValid = parsed.filter(
      u => !LEGACY_MOCK_TENANT_IDS.has(u.tenantId) && !fallbackIds.has(u.id)
    );
    return [...fallback, ...extraValid];
  } catch {
    return fallback;
  }
}

export function TenantProvider({ children }: { children: ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [isLocalLoaded, setIsLocalLoaded] = useState(false);
  const [tenants, setTenants] = useState<Tenant[]>(INITIAL_TENANTS);
  const [currentTenantId, setCurrentTenantId] = useState<string>(INITIAL_TENANTS[0].id);
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [currentUserId, setCurrentUserId] = useState<string>(INITIAL_USERS[0].id);
  const [licenses, setLicenses] = useState<License[]>(INITIAL_LICENSES);
  const [leads, setLeads] = useState<LeadRequest[]>(INITIAL_LEADS);
  const [simulatedManager, setSimulatedManager] = useState<User | null>(null);

  // 1. Hidrata cache local pós-SSR (evita Hydration Mismatch) e carrega dados do Supabase
  useEffect(() => {
    async function loadCloudData() {
      await Promise.resolve();
      const storedTenantId = getLocalString(STORAGE_KEYS.CURRENT_TENANT_ID, INITIAL_TENANTS[0].id);
      const safeTenantId = LEGACY_MOCK_TENANT_IDS.has(storedTenantId)
        ? INITIAL_TENANTS[0].id
        : storedTenantId;
      const storedUserId = getLocalString(STORAGE_KEYS.CURRENT_USER_ID, INITIAL_USERS[0].id);

      setTenants(getSanitizedTenants(INITIAL_TENANTS));
      setCurrentTenantId(safeTenantId);
      setUsers(getSanitizedUsers(INITIAL_USERS));
      setCurrentUserId(storedUserId);
      setLicenses(getSanitizedLicenses(INITIAL_LICENSES));
      setLeads(getLocalInitial(STORAGE_KEYS.LEADS, INITIAL_LEADS));
      setIsLocalLoaded(true);

      try {
        // Carregar Tenants do Supabase
        const { data: cloudTenants, error: tErr } = await supabase.from('tenants').select('*');
        if (!tErr && cloudTenants && cloudTenants.length > 0) {
          const mappedTenants: Tenant[] = cloudTenants
            .filter((t: any) => !LEGACY_MOCK_TENANT_IDS.has(t.id))
            .map((t: any) => ({
              id: t.id,
              name: t.name,
              document: t.document,
              plan: t.plan,
              status: t.status,
              segment: t.segment,
              employeeCount: t.employee_count,
              contactEmail: t.contact_email,
              createdAt: t.created_at ? t.created_at.split('T')[0] : '2026-01-01'
            }));
          
          if (mappedTenants.length > 0) {
            setTenants(prev => {
              const cloudIds = new Set(mappedTenants.map(m => m.id));
              const localOnly = prev
                .filter(p => !cloudIds.has(p.id))
                .filter(p => !LEGACY_MOCK_TENANT_IDS.has(p.id));
              return [...mappedTenants, ...localOnly];
            });
          }
        }

        // Carregar Licenças do Supabase
        const { data: cloudLicenses, error: lErr } = await supabase.from('licenses').select('*');
        if (!lErr && cloudLicenses && cloudLicenses.length > 0) {
          const mappedLicenses: License[] = cloudLicenses
            .filter((l: any) => !LEGACY_MOCK_TENANT_IDS.has(l.tenant_id))
            .map((l: any) => ({
              id: l.id,
              tenantId: l.tenant_id,
              toolId: l.tool_id,
              isActive: l.is_active,
              validUntil: l.valid_until,
              assignedAt: l.assigned_at ? l.assigned_at.split('T')[0] : '2026-01-01'
            }));

          if (mappedLicenses.length > 0) {
            setLicenses(prev => {
              const cloudMap = new Map(mappedLicenses.map(l => [`${l.tenantId}:${l.toolId}`, l]));
              const localOnly = prev
                .filter(p => !cloudMap.has(`${p.tenantId}:${p.toolId}`))
                .filter(p => !LEGACY_MOCK_TENANT_IDS.has(p.tenantId));
              return [...mappedLicenses, ...localOnly];
            });
          }
        }
      } catch (err) {
        console.warn('Supabase offline ou sem conexão, utilizando fallback local:', err);
      } finally {
        setIsHydrated(true);
      }
    }

    loadCloudData();
  }, []);

  // Salva no localStorage em toda atualização (apenas após hidratar o cache local)
  useEffect(() => {
    if (!isLocalLoaded) return;
    try {
      localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(tenants));
      localStorage.setItem(STORAGE_KEYS.CURRENT_TENANT_ID, currentTenantId);
      localStorage.setItem(STORAGE_KEYS.LICENSES, JSON.stringify(licenses));
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, currentUserId);
    } catch (e) {
      console.warn('Erro ao persistir dados no localStorage:', e);
    }
  }, [isLocalLoaded, tenants, currentTenantId, licenses, users, currentUserId]);

  // Sincroniza usuário autenticado via cookie de sessão do servidor
  useEffect(() => {
    async function syncAuthenticatedUser() {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated && data.user) {
            setUsers(prev => {
              const exists = prev.some(u => u.id === data.user.id);
              if (!exists) {
                return [data.user, ...prev];
              }
              return prev.map(u => u.id === data.user.id ? { ...u, ...data.user } : u);
            });
            setCurrentUserId(data.user.id);
            setCurrentTenantId(data.user.tenantId);
          }
        }
      } catch (err) {
        console.warn('Erro ao sincronizar sessão:', err);
      }
    }
    syncAuthenticatedUser();
  }, []);

  const currentUser = users.find(u => u.id === currentUserId) || users[0] || INITIAL_USERS[0];

  // Regra de Ouro de Isolamento: Toda conta autenticada (inclusive Admin Master) permanece estritamente vinculada ao seu próprio tenantId, evitando acesso ou alteração acidental no painel de clientes.
  const effectiveTenantId = currentUser.tenantId || INITIAL_TENANTS[0].id;
  const currentTenant = tenants.find(t => t.id === effectiveTenantId) || tenants[0] || INITIAL_TENANTS[0];

  const switchTenant = (_tenantId: string) => {
    // Alternância direta entre painéis de clientes desativada por segurança operacional
    void _tenantId;
  };

  const canSimulateManager = currentUser.role === 'superadmin' || currentUser.role === 'tenant_admin';
  const isSimulatingManager = Boolean(
    canSimulateManager && simulatedManager && simulatedManager.tenantId === currentTenant.id
  );
  const effectiveUser: User = isSimulatingManager && simulatedManager ? simulatedManager : currentUser;

  const simulateAreaManager = (manager: User | null) => {
    if (!canSimulateManager) {
      console.warn('[BLOQUEIO DE SEGURANÇA] Apenas administradores podem simular visões de gestor.');
      return;
    }
    setSimulatedManager(manager);
  };

  const logout = async () => {
    setSimulatedManager(null);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    window.location.href = '/login';
  };

  const switchUserRole = (role: UserRole) => {
    setUsers(prev => prev.map(user => {
      if (user.id === currentUser.id) {
        return { ...user, role };
      }
      return user;
    }));
  };

  const toggleLicense = async (tenantId: string, toolId: string, forceActive?: boolean) => {
    let nextState = true;
    let targetLicenseId = '';

    setLicenses(prev => {
      const existing = prev.find(l => l.tenantId === tenantId && l.toolId === toolId);
      if (existing) {
        nextState = forceActive !== undefined ? forceActive : !existing.isActive;
        targetLicenseId = existing.id;
        return prev.map(l => l.id === existing.id ? { ...l, isActive: nextState } : l);
      } else {
        targetLicenseId = `lic-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
        const newLicense: License = {
          id: targetLicenseId,
          tenantId,
          toolId,
          isActive: forceActive !== undefined ? forceActive : true,
          validUntil: '2028-12-31',
          assignedAt: new Date().toISOString().split('T')[0]
        };
        return [...prev, newLicense];
      }
    });

    try {
      await supabase.from('licenses').upsert(
        {
          id: targetLicenseId,
          tenant_id: tenantId,
          tool_id: toolId,
          is_active: nextState,
          valid_until: '2028-12-31'
        },
        { onConflict: 'tenant_id,tool_id' }
      );
    } catch (e) {
      console.warn('Erro ao persistir licença no Supabase:', e);
    }
  };

  const hasLicense = (toolId: string): boolean => {
    const lic = licenses.find(l => l.tenantId === currentTenant.id && l.toolId === toolId);
    return !!lic && lic.isActive;
  };

  const getActiveLicensesForTenant = (tenantId?: string): string[] => {
    const targetTenantId = tenantId || currentTenant.id;
    return licenses
      .filter(l => l.tenantId === targetTenantId && l.isActive)
      .map(l => l.toolId);
  };

  const addTenant = async (tenantData: Omit<Tenant, 'id' | 'createdAt'>): Promise<Tenant> => {
    const newTenant: Tenant = {
      ...tenantData,
      id: `tenant-${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setTenants(prev => [...prev, newTenant]);

    try {
      await supabase.from('tenants').insert({
        id: newTenant.id,
        name: newTenant.name,
        document: newTenant.document,
        plan: newTenant.plan,
        status: newTenant.status,
        segment: newTenant.segment,
        employee_count: newTenant.employeeCount,
        contact_email: newTenant.contactEmail
      });
    } catch (e) {
      console.warn('Erro ao salvar tenant no Supabase:', e);
    }

    return newTenant;
  };

  const submitLead = async (leadData: Omit<LeadRequest, 'id' | 'createdAt' | 'status'>) => {
    const newLead: LeadRequest = {
      ...leadData,
      id: `lead-${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
      status: 'pending'
    };
    setLeads(prev => [newLead, ...prev]);

    try {
      await supabase.from('leads').insert({
        id: newLead.id,
        company_name: newLead.companyName,
        contact_name: newLead.contactName,
        email: newLead.email,
        phone: newLead.phone,
        team_size: newLead.teamSize,
        tool_id: newLead.toolId,
        tool_name: newLead.toolName,
        notes: newLead.notes,
        status: 'pending'
      });
    } catch (e) {
      console.warn('Erro ao salvar lead no Supabase:', e);
    }
  };

  const updateLeadStatus = async (leadId: string, status: LeadRequest['status']) => {
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status } : l));

    try {
      await supabase.from('leads').update({ status }).eq('id', leadId);
    } catch (e) {
      console.warn('Erro ao atualizar status do lead no Supabase:', e);
    }
  };

  return (
    <TenantContext.Provider
      value={{
        currentTenant,
        currentUser,
        effectiveUser,
        isSimulatingManager,
        simulateAreaManager,
        tenants,
        licenses,
        leads,
        isHydrated,
        switchTenant,
        switchUserRole,
        toggleLicense,
        hasLicense,
        getActiveLicensesForTenant,
        addTenant,
        submitLead,
        updateLeadStatus,
        logout
      }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error('useTenant deve ser utilizado dentro de um TenantProvider');
  }
  return context;
}
