import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEMO_ADMINS_STORAGE_KEY,
  DEMO_ORGS_STORAGE_KEY,
  DEMO_PLANS,
  DEMO_PLANS_STORAGE_KEY,
  DEMO_UPGRADE_REQUESTS_STORAGE_KEY,
  getEffectiveLimits,
  INITIAL_DEMO_ORGS,
  INITIAL_PLATFORM_ADMINS,
  INITIAL_UPGRADE_REQUESTS,
  slugifyPlanCode,
  type Organization,
  type Plan,
  type PlanFeatureKey,
  type PlatformAdmin,
  type SupportLevel,
  type UpgradeRequest,
} from "@/data/demoSaaS";

type NewOrgInput = {
  name: string;
  slug: string;
  phone: string;
  contact: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  gstin: string;
  plan_id: string;
  admin?: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
  };
};

export type PlanFormInput = {
  name: string;
  description: string;
  monthly_price: number;
  display_order: number;
  no_users: number | null;
  no_org_admins: number | null;
  no_visitors: number | null;
  storage_gb: number | null;
  support: SupportLevel;
  features: PlanFeatureKey[];
  is_public: boolean;
  is_active?: boolean;
};

export type PlatformAdminInput = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  birth_date: string;
  password?: string;
};

type DemoSaaSContextValue = {
  plans: Plan[];
  organizations: Organization[];
  platformAdmins: PlatformAdmin[];
  getOrg: (id: string) => Organization | undefined;
  getPlan: (id: string) => Plan | undefined;
  getPlatformAdmin: (id: string) => PlatformAdmin | undefined;
  createOrganization: (input: NewOrgInput) => Organization;
  updateOrganization: (id: string, patch: Partial<Organization>) => void;
  setOrgActive: (id: string, is_active: boolean) => void;
  changePlan: (id: string, planId: string) => void;
  applyAddon: (
    id: string,
    field: keyof Pick<
      Organization,
      | "extra_users"
      | "extra_org_admins"
      | "extra_visitors"
      | "extra_storage_gb"
    >,
    amount: number,
  ) => void;
  createPlan: (input: PlanFormInput) => Plan;
  updatePlan: (id: string, input: PlanFormInput) => void;
  setPlanActive: (id: string, is_active: boolean) => void;
  createPlatformAdmin: (input: PlatformAdminInput) => PlatformAdmin;
  updatePlatformAdmin: (
    id: string,
    input: Omit<PlatformAdminInput, "password"> & { password?: string },
  ) => void;
  setPlatformAdminActive: (id: string, is_active: boolean) => {
    ok: boolean;
    reason?: string;
  };
  upgradeRequests: UpgradeRequest[];
  createUpgradeRequest: (input: {
    org_id: string;
    message?: string;
  }) => { ok: boolean; reason?: string; request?: UpgradeRequest };
  resolveUpgradeRequest: (
    id: string,
    status: "resolved" | "dismissed",
  ) => void;
  platformStats: {
    totalOrgs: number;
    activeOrgs: number;
    suspendedOrgs: number;
    byPlan: Record<string, number>;
    pendingUpgradeRequests: number;
  };
};

const DemoSaaSContext = createContext<DemoSaaSContextValue | null>(null);

function loadOrgs(): Organization[] {
  try {
    const raw = sessionStorage.getItem(DEMO_ORGS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Organization[];
  } catch {
    /* ignore */
  }
  return INITIAL_DEMO_ORGS;
}

function persistOrgs(orgs: Organization[]) {
  sessionStorage.setItem(DEMO_ORGS_STORAGE_KEY, JSON.stringify(orgs));
}

function loadPlans(): Plan[] {
  try {
    const raw = sessionStorage.getItem(DEMO_PLANS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Plan[];
      // migrate old shapes missing new fields
      if (parsed.length && "support" in parsed[0]) return parsed;
    }
  } catch {
    /* ignore */
  }
  return DEMO_PLANS;
}

function persistPlans(plans: Plan[]) {
  sessionStorage.setItem(DEMO_PLANS_STORAGE_KEY, JSON.stringify(plans));
}

function loadAdmins(): PlatformAdmin[] {
  try {
    const raw = sessionStorage.getItem(DEMO_ADMINS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as PlatformAdmin[];
  } catch {
    /* ignore */
  }
  return INITIAL_PLATFORM_ADMINS;
}

function persistAdmins(admins: PlatformAdmin[]) {
  sessionStorage.setItem(DEMO_ADMINS_STORAGE_KEY, JSON.stringify(admins));
}

function loadUpgradeRequests(): UpgradeRequest[] {
  try {
    const raw = sessionStorage.getItem(DEMO_UPGRADE_REQUESTS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as UpgradeRequest[];
  } catch {
    /* ignore */
  }
  return INITIAL_UPGRADE_REQUESTS;
}

function persistUpgradeRequests(requests: UpgradeRequest[]) {
  sessionStorage.setItem(
    DEMO_UPGRADE_REQUESTS_STORAGE_KEY,
    JSON.stringify(requests),
  );
}

export function DemoSaaSProvider({ children }: { children: ReactNode }) {
  const [organizations, setOrganizations] = useState<Organization[]>(loadOrgs);
  const [plans, setPlans] = useState<Plan[]>(loadPlans);
  const [platformAdmins, setPlatformAdmins] =
    useState<PlatformAdmin[]>(loadAdmins);
  const [upgradeRequests, setUpgradeRequests] = useState<UpgradeRequest[]>(
    loadUpgradeRequests,
  );

  const setAndPersistOrgs = useCallback((next: Organization[]) => {
    setOrganizations(next);
    persistOrgs(next);
  }, []);

  const setAndPersistPlans = useCallback((next: Plan[]) => {
    setPlans(next);
    persistPlans(next);
  }, []);

  const setAndPersistAdmins = useCallback((next: PlatformAdmin[]) => {
    setPlatformAdmins(next);
    persistAdmins(next);
  }, []);

  const setAndPersistUpgradeRequests = useCallback(
    (next: UpgradeRequest[]) => {
      setUpgradeRequests(next);
      persistUpgradeRequests(next);
    },
    [],
  );

  const getOrg = useCallback(
    (id: string) => organizations.find((o) => o.id === id),
    [organizations],
  );

  const getPlan = useCallback(
    (id: string) => plans.find((p) => p.id === id),
    [plans],
  );

  const getPlatformAdmin = useCallback(
    (id: string) => platformAdmins.find((a) => a.id === id),
    [platformAdmins],
  );

  const createOrganization = useCallback(
    (input: NewOrgInput) => {
      const org: Organization = {
        ...input,
        id: `org-${crypto.randomUUID()}`,
        is_active: true,
        extra_users: 0,
        extra_org_admins: 0,
        extra_visitors: 0,
        extra_storage_gb: 0,
        users_used: 1,
        org_admins_used: 1,
        visitors_used: 0,
        storage_gb_used: 0,
        created_at: new Date().toISOString(),
      };
      setAndPersistOrgs([org, ...organizations]);
      return org;
    },
    [organizations, setAndPersistOrgs],
  );

  const updateOrganization = useCallback(
    (id: string, patch: Partial<Organization>) => {
      setAndPersistOrgs(
        organizations.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      );
    },
    [organizations, setAndPersistOrgs],
  );

  const setOrgActive = useCallback(
    (id: string, is_active: boolean) => {
      updateOrganization(id, { is_active });
    },
    [updateOrganization],
  );

  const changePlan = useCallback(
    (id: string, planId: string) => {
      if (!plans.some((p) => p.id === planId)) return;
      updateOrganization(id, { plan_id: planId });
    },
    [plans, updateOrganization],
  );

  const applyAddon = useCallback(
    (
      id: string,
      field: keyof Pick<
        Organization,
        | "extra_users"
        | "extra_org_admins"
        | "extra_visitors"
        | "extra_storage_gb"
      >,
      amount: number,
    ) => {
      const org = organizations.find((o) => o.id === id);
      if (!org) return;
      updateOrganization(id, { [field]: org[field] + amount });
    },
    [organizations, updateOrganization],
  );

  const createPlan = useCallback(
    (input: PlanFormInput) => {
      const code = slugifyPlanCode(input.name) || `plan-${Date.now()}`;
      const plan: Plan = {
        id: `plan-${crypto.randomUUID()}`,
        code,
        name: input.name,
        description: input.description,
        monthly_price: input.monthly_price,
        display_order: input.display_order,
        no_users: input.no_users,
        no_org_admins: input.no_org_admins,
        no_visitors: input.no_visitors,
        storage_gb: input.storage_gb,
        support: input.support,
        features: input.features,
        is_active: input.is_active ?? true,
        is_public: input.is_public,
      };
      setAndPersistPlans([...plans, plan].sort((a, b) => a.display_order - b.display_order));
      return plan;
    },
    [plans, setAndPersistPlans],
  );

  const updatePlan = useCallback(
    (id: string, input: PlanFormInput) => {
      setAndPersistPlans(
        plans
          .map((p) =>
            p.id === id
              ? {
                  ...p,
                  name: input.name,
                  description: input.description,
                  monthly_price: input.monthly_price,
                  display_order: input.display_order,
                  no_users: input.no_users,
                  no_org_admins: input.no_org_admins,
                  no_visitors: input.no_visitors,
                  storage_gb: input.storage_gb,
                  support: input.support,
                  features: input.features,
                  is_public: input.is_public,
                  is_active: input.is_active ?? p.is_active,
                }
              : p,
          )
          .sort((a, b) => a.display_order - b.display_order),
      );
    },
    [plans, setAndPersistPlans],
  );

  const setPlanActive = useCallback(
    (id: string, is_active: boolean) => {
      setAndPersistPlans(
        plans.map((p) => (p.id === id ? { ...p, is_active } : p)),
      );
    },
    [plans, setAndPersistPlans],
  );

  const createPlatformAdmin = useCallback(
    (input: PlatformAdminInput) => {
      const admin: PlatformAdmin = {
        id: `admin-${crypto.randomUUID()}`,
        first_name: input.first_name,
        last_name: input.last_name,
        email: input.email,
        phone: input.phone,
        birth_date: input.birth_date,
        password: input.password,
        role: "super_admin",
        is_active: true,
        created_at: new Date().toISOString(),
        last_login: null,
      };
      setAndPersistAdmins([admin, ...platformAdmins]);
      return admin;
    },
    [platformAdmins, setAndPersistAdmins],
  );

  const updatePlatformAdmin = useCallback(
    (
      id: string,
      input: Omit<PlatformAdminInput, "password"> & { password?: string },
    ) => {
      setAndPersistAdmins(
        platformAdmins.map((a) =>
          a.id === id
            ? {
                ...a,
                first_name: input.first_name,
                last_name: input.last_name,
                email: input.email,
                phone: input.phone,
                birth_date: input.birth_date,
                ...(input.password ? { password: input.password } : {}),
              }
            : a,
        ),
      );
    },
    [platformAdmins, setAndPersistAdmins],
  );

  const setPlatformAdminActive = useCallback(
    (id: string, is_active: boolean) => {
      if (!is_active) {
        const activeCount = platformAdmins.filter((a) => a.is_active).length;
        const target = platformAdmins.find((a) => a.id === id);
        if (target?.is_active && activeCount <= 1) {
          return {
            ok: false as const,
            reason: "Cannot deactivate the last active platform admin.",
          };
        }
      }
      setAndPersistAdmins(
        platformAdmins.map((a) => (a.id === id ? { ...a, is_active } : a)),
      );
      return { ok: true as const };
    },
    [platformAdmins, setAndPersistAdmins],
  );

  const createUpgradeRequest = useCallback(
    (input: { org_id: string; message?: string }) => {
      const org = organizations.find((o) => o.id === input.org_id);
      if (!org) {
        return { ok: false as const, reason: "Organization not found." };
      }
      const alreadyPending = upgradeRequests.some(
        (r) => r.org_id === org.id && r.status === "pending",
      );
      if (alreadyPending) {
        return {
          ok: false as const,
          reason: "An upgrade request is already pending for this organization.",
        };
      }
      const plan = plans.find((p) => p.id === org.plan_id);
      const request: UpgradeRequest = {
        id: `upgrade-${crypto.randomUUID()}`,
        org_id: org.id,
        org_name: org.name,
        plan_id: org.plan_id,
        plan_name: plan?.name ?? "Unknown",
        message:
          input.message?.trim() ||
          "Requesting a plan upgrade or additional seats.",
        status: "pending",
        created_at: new Date().toISOString(),
        resolved_at: null,
      };
      setAndPersistUpgradeRequests([request, ...upgradeRequests]);
      return { ok: true as const, request };
    },
    [organizations, plans, upgradeRequests, setAndPersistUpgradeRequests],
  );

  const resolveUpgradeRequest = useCallback(
    (id: string, status: "resolved" | "dismissed") => {
      setAndPersistUpgradeRequests(
        upgradeRequests.map((r) =>
          r.id === id
            ? { ...r, status, resolved_at: new Date().toISOString() }
            : r,
        ),
      );
    },
    [upgradeRequests, setAndPersistUpgradeRequests],
  );

  const platformStats = useMemo(() => {
    const byPlan: Record<string, number> = {};
    for (const plan of plans) byPlan[plan.code] = 0;
    for (const org of organizations) {
      const plan = plans.find((p) => p.id === org.plan_id);
      if (plan) byPlan[plan.code] = (byPlan[plan.code] || 0) + 1;
    }
    return {
      totalOrgs: organizations.length,
      activeOrgs: organizations.filter((o) => o.is_active).length,
      suspendedOrgs: organizations.filter((o) => !o.is_active).length,
      byPlan,
      pendingUpgradeRequests: upgradeRequests.filter(
        (r) => r.status === "pending",
      ).length,
    };
  }, [organizations, plans, upgradeRequests]);

  const value = useMemo(
    () => ({
      plans,
      organizations,
      platformAdmins,
      upgradeRequests,
      getOrg,
      getPlan,
      getPlatformAdmin,
      createOrganization,
      updateOrganization,
      setOrgActive,
      changePlan,
      applyAddon,
      createPlan,
      updatePlan,
      setPlanActive,
      createPlatformAdmin,
      updatePlatformAdmin,
      setPlatformAdminActive,
      createUpgradeRequest,
      resolveUpgradeRequest,
      platformStats,
    }),
    [
      plans,
      organizations,
      platformAdmins,
      upgradeRequests,
      getOrg,
      getPlan,
      getPlatformAdmin,
      createOrganization,
      updateOrganization,
      setOrgActive,
      changePlan,
      applyAddon,
      createPlan,
      updatePlan,
      setPlanActive,
      createPlatformAdmin,
      updatePlatformAdmin,
      setPlatformAdminActive,
      createUpgradeRequest,
      resolveUpgradeRequest,
      platformStats,
    ],
  );

  return (
    <DemoSaaSContext.Provider value={value}>{children}</DemoSaaSContext.Provider>
  );
}

export function useDemoSaaS() {
  const ctx = useContext(DemoSaaSContext);
  if (!ctx) {
    throw new Error("useDemoSaaS must be used within DemoSaaSProvider");
  }
  return ctx;
}

export function useOrgLimits(org: Organization) {
  const { getPlan } = useDemoSaaS();
  const plan = getPlan(org.plan_id);
  return { plan, limits: getEffectiveLimits(org, plan) };
}
