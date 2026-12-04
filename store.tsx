/// <reference types="vite/client" />

import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { MasterItem, BQItem, Project, AppSettings, BQViewMode, PriceField, ProjectVersion } from './types';
import { sanitizeMasterItem } from './utils/dataSanitizer';
import { DDP_STRATEGIES, SP_STRATEGIES, RSP_STRATEGIES } from './pricingStrategies';

import { createClient } from '@supabase/supabase-js';

// --- Supabase Client ---
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase URL or Anon Key is missing. Please check your .env.local file.');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '');

export const DEFAULT_TERMS = `(1) No cancellation, suspension or variation of an accepted customer's order shall be valid unless agreed in writing by our company.
(2) Any goods return request shall be reported within 30 days from date of invoice and we reserve the right to decide on the acceptance of the case.
(3) Dates of delivery are approximate. We are neither responsible nor liable for losses or damages incurred by reason of delay or inability to delivery caused by unforeseen circumstances.
(4) Prices quoted are based on the stated quantities. Should the overall required quantities vary by more than 5% when compared to the overall quantities quoted, we reserve the right to revise the pricing.`;


// --- Mappers ---
/* Copy of Mappers from mappers.ts */

// --- Master Item Mappers ---
export const mapMasterItemFromDB = (dbItem: any): MasterItem => ({
  id: dbItem.id,
  brand: dbItem.brand,
  axsku: dbItem.axsku,
  mpn: dbItem.mpn,
  group: dbItem.group,
  category: dbItem.category,
  itemName: dbItem.item_name,
  description: dbItem.description,
  uom: dbItem.uom,
  price: Number(dbItem.price) || 0,
  rexScFob: Number(dbItem.rex_sc_fob) || 0,
  forex: Number(dbItem.forex) || 1,
  sst: Number(dbItem.sst) || 1,
  opta: Number(dbItem.opta) || 0.97,
  rexScDdp: dbItem.rex_sc_ddp || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
  rexSp: dbItem.rex_sp || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
  rexRsp: dbItem.rex_rsp || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
});

export const mapMasterItemToDB = (item: Partial<MasterItem>) => {
  const dbItem: any = {};
  if (item.id) dbItem.id = item.id;
  if (item.brand !== undefined) dbItem.brand = item.brand;
  if (item.axsku !== undefined) dbItem.axsku = item.axsku;
  if (item.mpn !== undefined) dbItem.mpn = item.mpn;
  if (item.group !== undefined) dbItem.group = item.group;
  if (item.category !== undefined) dbItem.category = item.category;
  if (item.itemName !== undefined) dbItem.item_name = item.itemName;
  if (item.description !== undefined) dbItem.description = item.description;
  if (item.uom !== undefined) dbItem.uom = item.uom;
  if (item.price !== undefined) dbItem.price = item.price;
  if (item.rexScFob !== undefined) dbItem.rex_sc_fob = item.rexScFob;
  if (item.forex !== undefined) dbItem.forex = item.forex;
  if (item.sst !== undefined) dbItem.sst = item.sst;
  if (item.opta !== undefined) dbItem.opta = item.opta;
  if (item.rexScDdp !== undefined) dbItem.rex_sc_ddp = item.rexScDdp;
  if (item.rexSp !== undefined) dbItem.rex_sp = item.rexSp;
  if (item.rexRsp !== undefined) dbItem.rex_rsp = item.rexRsp;
  return dbItem;
};

// --- Project Mappers ---
export const mapProjectFromDB = (dbProject: any, versions: ProjectVersion[] = []): Project => ({
  id: dbProject.id,
  userId: dbProject.user_id,
  projectName: dbProject.project_name,
  clientName: dbProject.client_name,
  clientContact: dbProject.client_contact || '',
  clientAddress: dbProject.client_address || '',
  date: dbProject.date,
  validityPeriod: dbProject.validity_period,
  quoteId: dbProject.quote_id,
  discount: Number(dbProject.discount) || 0,
  sst: Number(dbProject.sst) || 0,
  versions: versions,
});

export const mapProjectToDB = (project: Partial<Project>) => {
  const dbProject: any = {};
  if (project.id) dbProject.id = project.id;
  if (project.userId) dbProject.user_id = project.userId;
  if (project.projectName !== undefined) dbProject.project_name = project.projectName;
  if (project.clientName !== undefined) dbProject.client_name = project.clientName;
  if (project.clientContact !== undefined) dbProject.client_contact = project.clientContact;
  if (project.clientAddress !== undefined) dbProject.client_address = project.clientAddress;
  if (project.date !== undefined) dbProject.date = project.date;
  if (project.validityPeriod !== undefined) dbProject.validity_period = project.validityPeriod;
  if (project.quoteId !== undefined) dbProject.quote_id = project.quoteId;
  if (project.discount !== undefined) dbProject.discount = project.discount;
  if (project.sst !== undefined) dbProject.sst = project.sst;
  return dbProject;
};

// --- Version Mappers ---
export const mapVersionFromDB = (dbVersion: any): ProjectVersion => ({
  id: dbVersion.id,
  name: dbVersion.version_name,
  createdAt: dbVersion.created_at,
  masterSnapshot: dbVersion.master_list_snapshot || [],
  snapshotLoaded: 'master_list_snapshot' in dbVersion,
  termsConditions: dbVersion.terms_and_conditions || '',
  quoteNo: dbVersion.quote_no ?? null,
});

// Displayed quotation number: the version's own, else the legacy project number.
export const getQuoteNo = (project?: Project | null, version?: ProjectVersion | null) =>
  version?.quoteNo || project?.quoteId || '';

export const mapVersionToDB = (version: Partial<ProjectVersion>, projectId: string) => {
  const dbVersion: any = {
    project_id: projectId
  };
  if (version.id) dbVersion.id = version.id;
  if (version.name) dbVersion.version_name = version.name;
  if (version.masterSnapshot) dbVersion.master_list_snapshot = version.masterSnapshot;
  if (version.termsConditions !== undefined) dbVersion.terms_and_conditions = version.termsConditions;
  if (version.quoteNo !== undefined) dbVersion.quote_no = version.quoteNo;
  return dbVersion;
};

// --- BQ Item Mappers ---
export const mapBQItemFromDB = (dbItem: any): BQItem => ({
  id: dbItem.id,
  userId: dbItem.user_id,
  projectId: dbItem.project_id,
  versionId: dbItem.version_id,
  masterId: dbItem.master_id,

  category: dbItem.category,
  itemName: dbItem.item_name,
  description: dbItem.description,
  uom: dbItem.uom,
  qty: Number(dbItem.qty) || 0,
  price: Number(dbItem.price) || 0,
  total: Number(dbItem.total) || 0,

  brand: dbItem.brand,
  axsku: dbItem.axsku,
  mpn: dbItem.mpn,
  group: dbItem.group,

  rexScFob: Number(dbItem.rex_sc_fob) || 0,
  forex: Number(dbItem.forex) || 1,
  sst: Number(dbItem.sst) || 1,
  opta: Number(dbItem.opta) || 0.97,

  rexScDdp: dbItem.rex_sc_ddp || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
  rexSp: dbItem.rex_sp || { value: 0, strategy: 'MANUAL', manualOverride: 0 },
  rexRsp: dbItem.rex_rsp || { value: 0, strategy: 'MANUAL', manualOverride: 0 },

  isOptional: dbItem.is_optional,
  orderIndex: Number(dbItem.order_index) || 0,
});

export const mapBQItemToDB = (item: Partial<BQItem>) => {
  const dbItem: any = {};
  if (item.id) dbItem.id = item.id;
  if (item.userId) dbItem.user_id = item.userId;
  if (item.projectId) dbItem.project_id = item.projectId;
  if (item.versionId) dbItem.version_id = item.versionId;
  if (item.masterId) dbItem.master_id = item.masterId;

  if (item.category !== undefined) dbItem.category = item.category;
  if (item.itemName !== undefined) dbItem.item_name = item.itemName;
  if (item.description !== undefined) dbItem.description = item.description;
  if (item.uom !== undefined) dbItem.uom = item.uom;
  if (item.qty !== undefined) dbItem.qty = item.qty;
  if (item.price !== undefined) dbItem.price = item.price;
  if (item.total !== undefined) dbItem.total = item.total;

  if (item.brand !== undefined) dbItem.brand = item.brand;
  if (item.axsku !== undefined) dbItem.axsku = item.axsku;
  if (item.mpn !== undefined) dbItem.mpn = item.mpn;
  if (item.group !== undefined) dbItem.group = item.group;

  if (item.rexScFob !== undefined) dbItem.rex_sc_fob = item.rexScFob;
  if (item.forex !== undefined) dbItem.forex = item.forex;
  if (item.sst !== undefined) dbItem.sst = item.sst;
  if (item.opta !== undefined) dbItem.opta = item.opta;

  if (item.rexScDdp !== undefined) dbItem.rex_sc_ddp = item.rexScDdp;
  if (item.rexSp !== undefined) dbItem.rex_sp = item.rexSp;
  if (item.rexRsp !== undefined) dbItem.rex_rsp = item.rexRsp;

  if (item.isOptional !== undefined) dbItem.is_optional = item.isOptional;
  if (item.orderIndex !== undefined) dbItem.order_index = item.orderIndex;
  return dbItem;
};

// --- Profile / Settings Mapper ---
export const mapProfileToSettings = (profile: any): Partial<AppSettings> => {
  if (!profile) return {};
  const settings: Partial<AppSettings> = {};

  // Strict fallback to "" to ensure UI shows empty instead of initial defaults
  settings.companyName = profile.company_name || "";
  settings.companyAddress = profile.company_address || "";
  settings.currencySymbol = profile.currency_symbol || "";
  settings.companyLogo = profile.company_logo || "";
  settings.bankName = profile.bank_name || "";
  settings.bankAccount = profile.bank_account || "";
  settings.profileName = profile.profile_name || "";
  settings.profileContact = profile.phone || "";
  settings.profileRole = profile.role || "user";
  settings.profileSignature = profile.signature || "";
  settings.companyEmail = profile.company_email || "";
  settings.defaultTnc = profile.default_tnc || DEFAULT_TERMS;

  return settings;
};


interface AppContextType {
  masterData: MasterItem[];
  setMasterData: React.Dispatch<React.SetStateAction<MasterItem[]>>;
  totalMasterCount: number;
  fetchMasterData: (options?: { pageIndex?: number; pageSize?: number; searchTerm?: string }) => Promise<void>;
  projects: Project[];
  setProjects: React.Dispatch<React.SetStateAction<Project[]>>;

  currentProjectId: string | null;
  setCurrentProjectId: React.Dispatch<React.SetStateAction<string | null>>;

  // Versioning
  currentVersionId: string | null;
  setCurrentVersionId: React.Dispatch<React.SetStateAction<string | null>>;

  bqItems: BQItem[];
  setBqItems: React.Dispatch<React.SetStateAction<BQItem[]>>;
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  bqViewMode: BQViewMode;
  setBqViewMode: React.Dispatch<React.SetStateAction<BQViewMode>>;

  // Actions
  addMasterItem: (item: MasterItem) => void;
  updateMasterItem: (id: string, updates: Partial<MasterItem>) => void;
  deleteMasterItem: (id: string) => void;

  addProject: (project: Project) => void;
  updateProject: (id: string, updates: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  duplicateProject: (id: string) => void;

  // Version Actions
  createVersion: (projectId: string, sourceVersionId: string, newVersionName: string, explicitNewVersionId?: string) => void;
  updateVersionName: (projectId: string, versionId: string, name: string) => void;
  updateVersionDetails: (projectId: string, versionId: string, updates: Partial<ProjectVersion>) => void;
  deleteVersion: (projectId: string, versionId: string) => void;

  updateProjectSnapshot: (projectId: string, versionId: string, snapshotUpdates: Partial<MasterItem>[]) => void;

  addBQItem: (projectId: string, versionId: string) => void;
  addCustomBQItem: (projectId: string, versionId: string, item: MasterItem) => void;
  syncMasterToBQ: (projectId: string, versionId: string, masterItem: MasterItem, qty: number) => void;
  removeBQItem: (id: string) => void;
  updateBQItem: (id: string, field: keyof BQItem, value: any) => void;
  reorderBQItems: (projectId: string, versionId: string, sourceIndex: number, destinationIndex: number) => void;

  // Computations
  getProjectTotal: (projectId: string, versionId: string) => { subtotal: number; tax: number; grandTotal: number; discount: number };



  // Master List Edit Mode (Transactional)
  masterListEdits: Record<string, Partial<MasterItem>>;
  setMasterListEdit: (id: string, field: keyof MasterItem, value: any) => void;
  commitMasterListEdits: () => void;
  discardMasterListEdits: () => void;

  // Version Edits (T&C)
  versionEdits: Record<string, Partial<ProjectVersion>>;
  setVersionEdit: (versionId: string, updates: Partial<ProjectVersion>) => void;
  commitVersionEdits: () => void;
  discardVersionEdits: () => void;

  // BQ Item Edits (Description etc in Quotation View)
  bqItemEdits: Record<string, Partial<BQItem>>;
  setBQItemEdit: (itemId: string, updates: Partial<BQItem>) => void;
  commitBQItemEdits: () => void;
  discardBQItemEdits: () => void;

  // BQ Builder Catalog Staged Edits
  bqStagedEdits: Record<string, Partial<MasterItem>>;
  setBqStagedEdits: (edits: Record<string, Partial<MasterItem>>) => void;
  clearBqStagedEdits: () => void;
  commitBqStagedEdits: () => Promise<void>;

  // Project-level Pending Edits (discount etc.) — buffered so saveAllChanges / discardAllChanges control them
  pendingProjectEdits: Record<string, Partial<Project>>;
  setPendingProjectEdit: (projectId: string, updates: Partial<Project>) => void;
  discardPendingProjectEdits: () => void;

  hasUnsavedChanges: boolean;
  isSaving: boolean;
  saveAllChanges: () => Promise<void>;
  discardAllChanges: () => void;
  refreshCurrentProject: () => Promise<void>;
  projectsLoadError: string | null;
  retryFetchProjects: () => void;

  /* Authentication */
  user: any | null; // Profile object
  login: (username: string, pwd: string) => Promise<boolean>;
  logout: () => void;
  updateUserProfile: (updates: Partial<AppSettings>) => Promise<void>;
  updateCompanyProfile: (updates: Partial<AppSettings>) => Promise<void>;
  uploadCompanyLogo: (file: File) => Promise<string | null>;
  uploadProfileSignature: (file: File) => Promise<string | null>;
}





const AppContext = createContext<AppContextType | undefined>(undefined);



// Calculate derived fields
// Calculate derived fields with strategy support
export const calculateDerivedFields = (item: Partial<MasterItem>): Partial<MasterItem> => {
  // Robustly handle string inputs from edits and avoid NaN
  const safeNum = (val: any, def: number) => {
    if (val === '' || val === null || val === undefined) return def;
    const num = Number(val);
    return isNaN(num) ? def : num;
  };

  const fob = safeNum(item.rexScFob, 0);
  const forex = safeNum(item.forex, 1);
  const sst = safeNum(item.sst, 1);
  const opta = safeNum(item.opta, 0.97);

  // --- DDP Calculation ---
  // Default to Manual if undefined, or preserve existing.
  // We handle migration from plain numbers here by checking type
  let ddpField: PriceField = { value: 0, strategy: 'MANUAL', manualOverride: 0 };

  if (item.rexScDdp) {
    if (typeof item.rexScDdp === 'number') {
      ddpField = { value: item.rexScDdp, strategy: 'MANUAL', manualOverride: item.rexScDdp };
    } else {
      ddpField = item.rexScDdp;
    }
  }


  // Create context for DDP strategy
  const ddpContext = { fob, forex, sst, opta };

  // Find strategy
  const ddpStrategy = DDP_STRATEGIES.find(s => s.id === ddpField.strategy);
  let ddpValue = 0;

  if (ddpField.strategy === 'MANUAL') {
    ddpValue = ddpField.manualOverride ?? 0;
  } else if (ddpStrategy) {
    ddpValue = ddpStrategy.calculate(ddpContext);
  }

  const newDdpField: PriceField = { ...ddpField, value: ddpValue };


  // --- SP Calculation ---
  let spField: PriceField = { value: 0, strategy: 'MANUAL', manualOverride: 0 };

  if (item.rexSp) {
    if (typeof item.rexSp === 'number') {
      spField = { value: item.rexSp, strategy: 'MANUAL', manualOverride: item.rexSp };
    } else {
      spField = item.rexSp;
    }
  }

  const spContext = { ddp: ddpValue };

  const spStrategy = SP_STRATEGIES.find(s => s.id === spField.strategy);
  let spValue = 0;

  if (spField.strategy === 'MANUAL') {
    spValue = spField.manualOverride ?? 0;
  } else if (spStrategy) {
    spValue = spStrategy.calculate(spContext);
  }

  const newSpField: PriceField = { ...spField, value: spValue };


  // --- RSP Calculation ---
  let rspField: PriceField = { value: 0, strategy: 'MANUAL', manualOverride: 0 };

  if (item.rexRsp) {
    if (typeof item.rexRsp === 'number') {
      rspField = { value: item.rexRsp, strategy: 'MANUAL', manualOverride: item.rexRsp };
    } else {
      rspField = item.rexRsp;
    }
  }

  const rspContext = { sp: spValue };

  const rspStrategy = RSP_STRATEGIES.find(s => s.id === rspField.strategy);
  let rspValue = 0;

  if (rspField.strategy === 'MANUAL') {
    rspValue = rspField.manualOverride ?? 0;
  } else if (rspStrategy) {
    rspValue = rspStrategy.calculate(rspContext);
  }

  const newRspField: PriceField = { ...rspField, value: rspValue };

  return {
    rexScDdp: newDdpField,
    rexSp: newSpField,
    rexRsp: newRspField,
    price: rspValue // Update main price to match RSP
  };
};

const INITIAL_SETTINGS: AppSettings = {
  companyName: 'Recharge Xolutions Sdn Bhd (0295251X)',
  companyAddress: 'L3-023, Level 3, MyTOWN Shopping Centre, \n6,Jalan Cochrane, Seksyen 90,\n55100 Kuala Lumpur, Wilayah Persekutuan Kuala Lumpur',
  currencySymbol: 'RM',
  companyLogo: '',
  bankName: 'OCBC Bank',
  bankAccount: 'xxxxx',
  profileName: 'Teoh Chi Yang',
  profileContact: '+6012 528 0665',
  profileRole: 'admin',
  profileSignature: '',
  companyEmail: '',
  defaultTnc: DEFAULT_TERMS,
};



export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // --- Initialize State ---

  // Auth State
  const [user, setUser] = useState<any | null>(() => {
    const saved = localStorage.getItem('swiftbq_user');
    return saved ? JSON.parse(saved) : null;
  });

  const login = async (username: string, pwd: string) => {
    // Simple query
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', username)
      .eq('password', pwd) // Plain text for POC
      .maybeSingle();

    if (data) {
      setUser(data);
      localStorage.setItem('swiftbq_user', JSON.stringify(data));

      // Sync App Settings from DB Profile
      const dbSettings = mapProfileToSettings(data);
      setAppSettings(prev => ({ ...prev, ...dbSettings }));

      return true;
    }
    return false;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('swiftbq_user');
  };

  // ponytail: per-key in-memory write serialization queue
  const writeQueueRef = useRef(new Map<string, Promise<any>>());
  const runExclusive = <T,>(key: string, fn: () => PromiseLike<T>): Promise<T> => {
    const prev = writeQueueRef.current.get(key) || Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    writeQueueRef.current.set(key, next);
    next.finally(() => {
      if (writeQueueRef.current.get(key) === next) writeQueueRef.current.delete(key);
    });
    return next;
  };

  const updateUserProfile = async (updates: Partial<AppSettings>) => {
    // 1. Update Local App Settings
    setAppSettings(prev => ({ ...prev, ...updates }));

    // 2. Sync to DB if logged in
    if (user && user.id) {
      const dbUpdates: any = {};
      if (updates.profileName !== undefined) dbUpdates.profile_name = updates.profileName;
      if (updates.profileContact !== undefined) dbUpdates.phone = updates.profileContact;
      // Note: 'role' might be protected or not exist in some schemas, but assuming it exists based on previous code.
      // Force lowercase to satisfy check constraint (profiles_role_check)
      if (updates.profileRole !== undefined) dbUpdates.role = updates.profileRole.toLowerCase();
      if (updates.profileSignature !== undefined) dbUpdates.signature = updates.profileSignature;

      if (Object.keys(dbUpdates).length > 0) {
        const { error } = await supabase
          .from('profiles')
          .update(dbUpdates)
          .eq('id', user.id);

        if (error) {
          console.error("Failed to sync profile to DB:", error);
        } else {
          // Update user state too to reflect changes
          setUser((prev: any) => ({ ...prev, ...dbUpdates }));
          // Update local storage for user
          const updatedUser = { ...user, ...dbUpdates };
          localStorage.setItem('swiftbq_user', JSON.stringify(updatedUser));
        }
      }
    }
  };

  const updateCompanyProfile = async (updates: Partial<AppSettings>) => {
    // 1. Update Local App Settings
    setAppSettings(prev => ({ ...prev, ...updates }));

    // 2. Sync to DB if logged in
    if (user && user.id) {
      const dbUpdates: any = {};
      if (updates.companyName !== undefined) dbUpdates.company_name = updates.companyName;
      if (updates.companyAddress !== undefined) dbUpdates.company_address = updates.companyAddress;
      if (updates.currencySymbol !== undefined) dbUpdates.currency_symbol = updates.currencySymbol;
      if (updates.bankName !== undefined) dbUpdates.bank_name = updates.bankName;
      if (updates.bankAccount !== undefined) dbUpdates.bank_account = updates.bankAccount;
      if (updates.companyLogo !== undefined) dbUpdates.company_logo = updates.companyLogo;
      if (updates.companyEmail !== undefined) dbUpdates.company_email = updates.companyEmail;
      if (updates.defaultTnc !== undefined) dbUpdates.default_tnc = updates.defaultTnc;

      if (Object.keys(dbUpdates).length > 0) {
        const { error } = await supabase
          .from('profiles')
          .update(dbUpdates)
          .eq('id', user.id);

        if (error) {
          console.error("Failed to sync company info to DB:", error);
        } else {
          // Update user state too
          setUser((prev: any) => ({ ...prev, ...dbUpdates }));
          // Update local storage for user
          const updatedUser = { ...user, ...dbUpdates };
          localStorage.setItem('swiftbq_user', JSON.stringify(updatedUser));
        }
      }
    }
  };

  // --- Sync Profile on Load/Changes ---
  useEffect(() => {
    const syncProfile = async () => {
      if (user && user.id) {
        const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
        if (data) {
          const dbSettings = mapProfileToSettings(data);
          setAppSettings(prev => ({ ...prev, ...dbSettings }));

          // Update user object if DB has changed (e.g. role updated elsewhere)
          // We use a simple check to avoid infinite loops if objects are identical
          if (
            user.company_logo !== data.company_logo ||
            user.company_name !== data.company_name ||
            user.default_tnc !== data.default_tnc
          ) {
            setUser(data);
            localStorage.setItem('swiftbq_user', JSON.stringify(data));
          }
        }
      }
    };
    syncProfile();
  }, [user?.id]); // Run when user ID changes (login or load)

  const uploadCompanyLogo = async (file: File): Promise<string | null> => {
    if (!user || !user.id) return null;

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}_${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('logos')
        .upload(filePath, file);

      if (uploadError) {
        console.error('Error uploading logo:', uploadError);
        return null;
      }

      const { data } = supabase.storage.from('logos').getPublicUrl(filePath);
      return data.publicUrl;
    } catch (error) {
      console.error('Unexpected error uploading logo:', error);
      return null;
    }
  };

  const uploadProfileSignature = async (file: File): Promise<string | null> => {
    if (!user || !user.id) return null;

    try {
      const fileExt = file.name.split('.').pop();
      // Use different prefix/naming to distinguish if needed, or just same bucket
      const fileName = `sig_${user.id}_${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('logos') // Reusing 'logos' bucket for convenience as per "just like Company Logo" prompt, or could use new bucket
        .upload(filePath, file);

      if (uploadError) {
        console.error('Error uploading signature:', uploadError);
        return null;
      }

      const { data } = supabase.storage.from('logos').getPublicUrl(filePath);
      return data.publicUrl;
    } catch (error) {
      console.error('Unexpected error uploading signature:', error);
      return null;
    }
  };




  const [isLoading, setIsLoading] = useState(true);

  const [masterData, setMasterData] = useState<MasterItem[]>([]);
  const [totalMasterCount, setTotalMasterCount] = useState(0);

  // --- Initial Data Fetch ---
  useEffect(() => {
    fetchMasterData();
  }, []);

  const fetchMasterData = async (options?: {
    pageIndex?: number;
    pageSize?: number;
    searchTerm?: string;
  }) => {
    try {
      setIsLoading(true);
      const { pageIndex = 0, pageSize = 1000, searchTerm = '' } = options || {};

      let query = supabase
        .from('master_list_items')
        .select('*', { count: 'exact' });

      // Search Logic
      if (searchTerm) {
        query = query.or(`item_name.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%,category.ilike.%${searchTerm}%,brand.ilike.%${searchTerm}%,axsku.ilike.%${searchTerm}%`);
      }

      // Pagination Logic
      const from = pageIndex * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) {
        console.error('Error fetching master data:', error);
        return;
      }

      if (data) {
        const mapped = data.map(dbItem => {
          const baseItem = mapMasterItemFromDB(dbItem);
          return sanitizeMasterItem(baseItem);
        });
        setMasterData(mapped);
        setTotalMasterCount(count || 0);
      }
    } catch (err) {
      console.error('Unexpected error fetching master data:', err);
    } finally {
      setIsLoading(false);
    }
  };



  /* Projects State - Supabase */
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoadError, setProjectsLoadError] = useState<string | null>(null);
  // Projects whose versions (with master_list_snapshot) and BQ items have been fetched.
  // Cleared on every project-list refetch so a project reopened later pulls fresh data.
  const loadedProjectIdsRef = useRef(new Set<string>());

  useEffect(() => {
    loadedProjectIdsRef.current.clear();
    if (user && user.id) {
      fetchProjects();
    } else {
      setProjects([]); // Clear projects if logged out
      setBqItems([]);
    }
  }, [user?.id]); // Refetch when user changes

  // The list deliberately omits master_list_snapshot: each version carries a full copy of the
  // price list, and embedding every one for every project made this query exceed Postgres'
  // statement timeout (57014) for users with many projects. Snapshots and BQ items are loaded
  // per project on open — see loadProjectData.
  const fetchProjects = async (isRetry = false) => {
    if (!user || !user.id) return;

    const { data: projectsData, error } = await supabase
      .from('projects')
      .select(`
        *,
        project_versions (
          id, project_id, version_name, created_at, terms_and_conditions, quote_no
        )
      `)
      .eq('user_id', user.id) // Filter by User
      .order('date', { ascending: false })
      .order('created_at', { referencedTable: 'project_versions', ascending: true });

    if (error) {
      console.error('Error fetching projects:', error);
      // Keep whatever is already on screen; retry once on a statement timeout.
      if (error.code === '57014' && !isRetry) {
        setTimeout(() => fetchProjects(true), 2000);
        return;
      }
      setProjectsLoadError('Could not load your projects — please check your connection and try again.');
      return;
    }

    setProjectsLoadError(null);
    if (projectsData) {
      setProjects(prev => {
        // Keep snapshots already in memory so an open project doesn't flash empty;
        // the open project is re-pulled below.
        const loadedVersions = new Map<string, ProjectVersion>();
        prev.forEach(p => p.versions.forEach(v => { if (v.snapshotLoaded) loadedVersions.set(v.id, v); }));
        return projectsData.map(p => {
          const mappedVersions = (p.project_versions || []).map((dbV: any) => {
            const v = mapVersionFromDB(dbV);
            const loaded = loadedVersions.get(v.id);
            return loaded ? { ...v, masterSnapshot: loaded.masterSnapshot, snapshotLoaded: true } : v;
          });
          return mapProjectFromDB(p, mappedVersions);
        });
      });
    }

    loadedProjectIdsRef.current.clear();
    if (currentProjectIdRef.current) {
      loadProjectData(currentProjectIdRef.current);
    }
  };

  /* BQ Items State - Supabase */
  // Holds items only for projects that have been opened (loaded per project, not all at once).
  const [bqItems, setBqItems] = useState<BQItem[]>([]);

  // Pulls one project's versions (including master_list_snapshot) and BQ items from the server.
  // Returns false if either request failed.
  const loadProjectData = async (projectId: string): Promise<boolean> => {
    const [versionsRes, itemsRes] = await Promise.all([
      supabase
        .from('project_versions')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true }),
      supabase
        .from('bq_items')
        .select('*')
        .eq('project_id', projectId)
        .order('order_index', { ascending: true }) // Preserve drag order
        .order('created_at', { ascending: true }), // Deterministic tiebreaker
    ]);

    if (versionsRes.error) console.error('Error loading versions:', versionsRes.error);
    if (itemsRes.error) console.error('Error loading BQ items:', itemsRes.error);

    if (versionsRes.data) {
      const freshVersions = versionsRes.data.map(mapVersionFromDB);
      setProjects(prev => prev.map(p => p.id !== projectId ? p : {
        ...p,
        versions: freshVersions,
      }));
    }
    if (itemsRes.data) {
      const freshItems = itemsRes.data.map(mapBQItemFromDB);
      setBqItems(prev => [...prev.filter(i => i.projectId !== projectId), ...freshItems]);
    }

    const ok = !versionsRes.error && !itemsRes.error;
    if (ok) loadedProjectIdsRef.current.add(projectId);
    return ok;
  };

  // Manual "Refresh" button — pulls the open project's latest server data (every version,
  // not just the one currently being viewed, so switching versions afterward shows fresh
  // data too).
  const refreshCurrentProject = async () => {
    if (!currentProjectId || !currentVersionId) return;
    const ok = await loadProjectData(currentProjectId);
    if (!ok) alert('Could not refresh — please check your connection and try again.');
  };



  const [appSettings, setAppSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('swiftbq_appSettings');
      return saved ? { ...INITIAL_SETTINGS, ...JSON.parse(saved) } : INITIAL_SETTINGS;
    } catch (e) {
      return INITIAL_SETTINGS;
    }
  });

  // --- Session State with Persistence ---
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(() => {
    return localStorage.getItem('swiftbq_currentProjectId');
  });

  const [currentVersionId, setCurrentVersionId] = useState<string | null>(() => {
    return localStorage.getItem('swiftbq_currentVersionId');
  });

  // fetchProjects runs from stale closures (focus listener, retry timer) — read the open project via ref.
  const currentProjectIdRef = useRef(currentProjectId);
  currentProjectIdRef.current = currentProjectId;

  // Load the opened project's snapshots and BQ items (the project list doesn't carry them).
  useEffect(() => {
    if (!user?.id || !currentProjectId) return;
    if (loadedProjectIdsRef.current.has(currentProjectId)) return;
    loadProjectData(currentProjectId);
  }, [user?.id, currentProjectId]);

  const [bqViewMode, setBqViewMode] = useState<BQViewMode>(() => {
    const saved = localStorage.getItem('swiftbq_bqViewMode');
    return (saved as BQViewMode) || 'catalog';
  });

  const [masterListEdits, setMasterListEdits] = useState<Record<string, Partial<MasterItem>>>({});
  const [versionEdits, setVersionEdits] = useState<Record<string, Partial<ProjectVersion>>>({});
  const [bqItemEdits, setBqItemEdits] = useState<Record<string, Partial<BQItem>>>({});
  const [bqStagedEdits, setBqStagedEdits] = useState<Record<string, Partial<MasterItem>>>({});
  const [pendingProjectEdits, setPendingProjectEdits] = useState<Record<string, Partial<Project>>>({});
  // ponytail: ids of bq_items rows created locally this session but not yet persisted —
  // lets commitBQItemEdits know to insert (or silently discard) rather than update.
  const [pendingNewItemIds, setPendingNewItemIds] = useState<Set<string>>(new Set());
  const clearBqStagedEdits = () => setBqStagedEdits({});

  const hasUnsavedChanges = useMemo(() =>
    Object.keys(masterListEdits).length > 0 ||
    Object.keys(versionEdits).length > 0 ||
    Object.keys(bqItemEdits).length > 0 ||
    Object.keys(bqStagedEdits).length > 0 ||
    Object.keys(pendingProjectEdits).length > 0 ||
    pendingNewItemIds.size > 0,
    [masterListEdits, versionEdits, bqItemEdits, bqStagedEdits, pendingProjectEdits, pendingNewItemIds]);

  // Tracks an in-flight saveAllChanges()/commit* call. Edit buffers above are cleared
  // optimistically the instant Save is clicked — before the network write resolves — so
  // hasUnsavedChanges alone can't tell the idle-refetch below that a save is still in flight.
  const [isSaving, setIsSaving] = useState(false);

  // Projects/BQ items are only fetched once per login (see effects above), so a tab left
  // open overnight — or a second device — drifts out of sync with what other sessions saved.
  // Re-pull on regained focus (skipped while there are unsaved local edits, or mid-save, to
  // avoid clobbering in-progress work) so that drift can't grow unbounded.
  useEffect(() => {
    if (!user?.id) return;
    let lastFetch = Date.now();
    const refetchIfIdle = () => {
      if (document.visibilityState !== 'visible') return;
      if (hasUnsavedChanges || isSaving || writeQueueRef.current.size > 0) return;
      if (Date.now() - lastFetch < 30000) return;
      lastFetch = Date.now();
      fetchProjects(); // also re-pulls the open project's versions and BQ items
    };
    window.addEventListener('focus', refetchIfIdle);
    document.addEventListener('visibilitychange', refetchIfIdle);
    return () => {
      window.removeEventListener('focus', refetchIfIdle);
      document.removeEventListener('visibilitychange', refetchIfIdle);
    };
  }, [user?.id, hasUnsavedChanges, isSaving]);

  // Warn before closing/refreshing a tab with unsaved changes — quantity/pricing edits no
  // longer autosave per keystroke, so an accidental close can now lose typed-but-unsaved work.
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // --- Persistence Effects ---

  useEffect(() => { localStorage.setItem('swiftbq_appSettings', JSON.stringify(appSettings)); }, [appSettings]);

  // Session Persistence Effects
  useEffect(() => {
    if (currentProjectId) localStorage.setItem('swiftbq_currentProjectId', currentProjectId);
    else localStorage.removeItem('swiftbq_currentProjectId');
  }, [currentProjectId]);


  useEffect(() => {
    if (currentVersionId) localStorage.setItem('swiftbq_currentVersionId', currentVersionId);
    else localStorage.removeItem('swiftbq_currentVersionId');
  }, [currentVersionId]);

  useEffect(() => {
    localStorage.setItem('swiftbq_bqViewMode', bqViewMode);
  }, [bqViewMode]);


  // --- Master Data Actions (DB Integrated) ---
  const addMasterItem = async (item: MasterItem) => {
    // Optimistic Update
    setMasterData(prev => [...prev, item]);

    // DB Insert
    try {
      const dbItem = mapMasterItemToDB(item);
      // Remove ID to let DB generate it? Or use client-generated ID?
      // Schema says default uuid_generate_v4().
      // Frontend generates ID. Let's use frontend ID for consistency or let DB handle it.
      // Ideally, let DB handle, but for optimistic UI, we need an ID.
      // Strategy: Use the ID generated by `Date.now()` (as per current code) for now, 
      // but strictly UUID is better. 
      // Current ID is string "Date.now()". Pass it as ID? 
      // Supabase ID is UUID. "Date.now()" will FAIL UUID validation.
      // FIX: We need robust UUID generation on frontend or let DB return it.
      // For now, let's omit ID and let DB Generate, then update state with real ID?
      // Or easier: fetch list again?

      const { id, ...itemWithoutId } = dbItem; // Let DB gen ID
      const { data, error } = await supabase
        .from('master_list_items')
        .insert(itemWithoutId)
        .select()
        .single();

      if (error) {
        console.error('Error adding item:', error);
        // Rollback?
      } else if (data) {
        const newItem = mapMasterItemFromDB(data);
        // Replace the optimistic item (which had temp ID) with real item
        setMasterData(prev => prev.map(i => i.id === item.id ? newItem : i));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const updateMasterItem = async (id: string, updates: Partial<MasterItem>) => {
    setMasterData((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const calcTriggers: (keyof MasterItem)[] = ['rexScFob', 'forex', 'sst', 'opta', 'rexScDdp', 'rexSp', 'rexRsp'];
          const isCalculationNeeded = calcTriggers.some(key => key in updates);

          let finalItem = { ...item, ...updates };
          if (isCalculationNeeded) {
            const derived = calculateDerivedFields(finalItem);
            finalItem = { ...finalItem, ...derived };
          }

          // DB Update Trigger
          // Fire and forget (or handle error)
          const dbUpdates = mapMasterItemToDB(finalItem);
          delete dbUpdates.id; // Don't update ID

          supabase.from('master_list_items').update(dbUpdates).eq('id', id).then(({ error }) => {
            if (error) console.error('Error updating item:', error);
          });

          return finalItem;
        }
        return item;
      })
    );
  };

  const deleteMasterItem = async (id: string) => {
    // Optimistic
    setMasterData(prev => prev.filter((item) => item.id !== id));
    if (masterListEdits[id]) {
      const newEdits = { ...masterListEdits };
      delete newEdits[id];
      setMasterListEdits(newEdits);
    }

    // DB Hard Delete
    const { error } = await supabase
      .from('master_list_items')
      .delete()
      .eq('id', id);

    if (error) console.error('Error deleting item:', error);
  };


  // --- Master List Transactional Logic ---
  const setMasterListEdit = (id: string, field: keyof MasterItem, value: any) => {
    setMasterListEdits(prev => {
      const currentItem = masterData.find(i => i.id === id);
      if (!currentItem) return prev;

      const existingEdits = prev[id] || {};
      const mergedForCalc = { ...currentItem, ...existingEdits, [field]: value };

      let derivedUpdates = {};
      if (['rexScFob', 'forex', 'sst', 'opta', 'rexScDdp', 'rexSp', 'rexRsp'].includes(field as string)) {
        derivedUpdates = calculateDerivedFields(mergedForCalc);
      }

      return {
        ...prev,
        [id]: { ...existingEdits, [field]: value, ...derivedUpdates }
      };
    });
  };


  const commitMasterListEdits = async () => {
    if (Object.keys(masterListEdits).length === 0) return;

    // 1. Optimistic Update
    setMasterData(prev => prev.map(item => {
      if (masterListEdits[item.id]) {
        // masterListEdits contains proper PriceField objects now thanks to calculateDerivedFields
        return { ...item, ...masterListEdits[item.id] };
      }
      return item;
    }));

    // 2. DB Update
    const editsToSave = { ...masterListEdits }; // Snapshot
    setMasterListEdits({}); // Clear local state immediately

    for (const [id, changes] of Object.entries(editsToSave)) {
      const dbUpdates = mapMasterItemToDB(changes);
      delete dbUpdates.id; // Correct ID is in URL/Query

      const { error } = await supabase
        .from('master_list_items')
        .update(dbUpdates)
        .eq('id', id);

      if (error) {
        console.error(`Failed to save edit for item ${id}:`, error);
        // Ideally show toast/error to user, or revert optimistic update?
      }
    }
  };

  const discardMasterListEdits = () => {
    setMasterListEdits({});
  };


  // --- Project Actions ---
  // Next number from the company-wide counter (DB function next_quote_no). null on failure.
  const nextQuoteNo = async (): Promise<string | null> => {
    const { data, error } = await supabase.rpc('next_quote_no');
    if (error) console.error('next_quote_no failed:', error);
    return error ? null : (data as string);
  };

  const addProject = async (project: Project) => {
    // Inject User ID
    if (!user || !user.id) {
      console.error("Cannot add project: No user logged in");
      return;
    }
    const projectWithUser = { ...project, userId: user.id };

    const defaultTerms = appSettings.defaultTnc || DEFAULT_TERMS;

    // Initial Version
    const initialVersion: ProjectVersion = {
      id: self.crypto.randomUUID(),
      name: 'Version 1',
      createdAt: new Date().toISOString(),
      masterSnapshot: masterData, // Snapshot current master list
      snapshotLoaded: true,
      termsConditions: defaultTerms
    };
    // Already complete locally — don't let the open-project loader race the insert below.
    loadedProjectIdsRef.current.add(project.id);

    // Attach version to project for optimistic UI
    const projectWithVersion = { ...projectWithUser, versions: [initialVersion] };

    // Optimistic Update
    setProjects(prev => [projectWithVersion, ...prev]);
    setCurrentProjectId(project.id);
    setCurrentVersionId(initialVersion.id); // Set active version immediately

    // DB Insert
    try {
      // The number lives on the version; projects.quote_id stays null for new projects.
      let quoteNo = await nextQuoteNo();
      if (!quoteNo) alert('Could not assign a quotation number. Please type one on the Quotation page.');

      const dbProject = mapProjectToDB({ ...projectWithUser, quoteId: null });
      // ... db call ...
      const { data, error } = await supabase
        .from('projects')
        .insert(dbProject)
        .select()
        .single();

      if (error) console.error('Error adding project:', error);

      // Create initial version in DB too
      let { error: vError } = await supabase.from('project_versions')
        .insert(mapVersionToDB({ ...initialVersion, quoteNo }, project.id));
      if (vError?.code === '23505') {
        // Someone typed that number by hand in the meantime — take the next one.
        quoteNo = await nextQuoteNo();
        ({ error: vError } = await supabase.from('project_versions')
          .insert(mapVersionToDB({ ...initialVersion, quoteNo }, project.id)));
      }
      if (vError) console.error('Error adding version:', vError);
      else if (quoteNo) {
        setProjects(prev => prev.map(p => p.id !== project.id ? p : {
          ...p, versions: p.versions.map(v => v.id === initialVersion.id ? { ...v, quoteNo } : v)
        }));
      }

    } catch (err) {
      console.error(err);
    }
  };

  const updateProject = async (id: string, updates: Partial<Project>) => {
    // Optimistic
    setProjects(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));

    // DB
    const dbUpdates = mapProjectToDB(updates);
    delete dbUpdates.id; // ensure ID not changed
    if (Object.keys(dbUpdates).length > 0) {
      await supabase.from('projects').update(dbUpdates).eq('id', id);
    }
  };

  const deleteProject = async (id: string) => {
    // Optimistic
    setProjects(prev => prev.filter(p => p.id !== id));
    setBqItems(prev => prev.filter(item => item.projectId !== id));
    if (currentProjectId === id) {
      setCurrentProjectId(null);
      setCurrentVersionId(null);
    }

    // DB Hard Delete with Cascade
    try {
      // 1. Delete BQ Items
      await supabase.from('bq_items').delete().eq('project_id', id);

      // 2. Delete Versions
      await supabase.from('project_versions').delete().eq('project_id', id);

      // 3. Delete Project
      await supabase.from('projects').delete().eq('id', id);
    } catch (error) {
      console.error("Error deleting project:", error);
    }
  };

  const duplicateProject = async (id: string) => {
    const sourceProject = projects.find(p => p.id === id);
    if (!sourceProject) return;

    // Copy from the server, not local state: the project list doesn't carry snapshots, and
    // BQ items are only loaded for projects that have been opened.
    const [sourceVersionsRes, sourceItemsRes] = await Promise.all([
      supabase.from('project_versions').select('*').eq('project_id', id).order('created_at', { ascending: true }),
      supabase.from('bq_items').select('*').eq('project_id', id)
        .order('order_index', { ascending: true }).order('created_at', { ascending: true }),
    ]);
    if (sourceVersionsRes.error || sourceItemsRes.error || !sourceVersionsRes.data || !sourceItemsRes.data) {
      console.error('duplicateProject: failed to read source project', sourceVersionsRes.error || sourceItemsRes.error);
      alert('Could not duplicate the project — please check your connection and try again.');
      return;
    }
    const sourceVersions = sourceVersionsRes.data.map(mapVersionFromDB);
    const allSourceItems = sourceItemsRes.data.map(mapBQItemFromDB);

    // One new quotation number per copied version, taken in version order before inserting anything.
    const quoteNos: string[] = [];
    for (const _ of sourceVersions) {
      const q = await nextQuoteNo();
      if (!q) {
        alert('Could not get a new quotation number. Please check your connection and try again.');
        return;
      }
      quoteNos.push(q);
    }

    const newProjectName = `${sourceProject.projectName} (Copy)`;

    // 1. Create New Project
    const dbProject = mapProjectToDB({
      ...sourceProject,
      quoteId: null, // numbers live on the versions
      projectName: newProjectName,
      date: new Date().toISOString()
    });
    delete dbProject.id; // Let DB generate

    const { data: pData, error } = await supabase.from('projects').insert(dbProject).select().single();
    if (error || !pData) return;

    // 2. Duplicate Versions and BQ Items
    // This is complex. For now, duplication might just copy the LATEST version or ALL versions?
    // Let's implement copying ALL versions.

    const newVersions: ProjectVersion[] = [];

    for (const [i, ver] of sourceVersions.entries()) {
      // Create Version
      const dbVer = mapVersionToDB({
        ...ver,
        quoteNo: quoteNos[i],
        name: ver.name,
        masterSnapshot: ver.masterSnapshot, // Copy snapshot
        termsConditions: ver.termsConditions // Copy T&C
      }, pData.id);
      delete dbVer.id;

      const { data: vData } = await supabase.from('project_versions').insert(dbVer).select().single();
      if (vData) {
        const newVer = mapVersionFromDB(vData);
        newVersions.push(newVer);

        // Copy BQ Items for this version
        const sourceItems = allSourceItems.filter(i => i.versionId === ver.id);
        if (sourceItems.length > 0) {
          const dbItems = sourceItems.map(i => {
            const mapped = mapBQItemToDB(i);
            mapped.project_id = pData.id;
            mapped.version_id = vData.id;
            delete mapped.id;
            return mapped;
          });
          // Bulk insert
          const { data: newBqItemsData } = await supabase.from('bq_items').insert(dbItems).select();

          if (newBqItemsData) {
            const mappedNewItems = newBqItemsData.map(mapBQItemFromDB);
            setBqItems(prev => [...prev, ...mappedNewItems]);
          }
        }
      }
    }

    const newProject = mapProjectFromDB(pData, newVersions);
    loadedProjectIdsRef.current.add(newProject.id);
    setProjects(prev => [newProject, ...prev]);
  };

  // --- Version Actions ---
  // --- Version Actions ---
  const createVersion = async (projectId: string, sourceVersionId: string, newVersionName: string, explicitNewVersionId?: string) => {
    // DB First to get ID? Or Optimistic?
    // Let's go with Optimistic rendering but wait for DB to confirm ID if possible?
    // Actually, for versions, ID consistency is important.
    // We'll optimistically use a temp ID, but fetch real one? No, too complex.
    // We will run DB first, then update state.

    const project = projects.find(p => p.id === projectId);
    if (!project) return;

    const sourceVersion = project.versions.find(v => v.id === sourceVersionId);
    if (!sourceVersion) return; // Should not happen

    // The project list omits snapshots — read the source's from the server if it isn't loaded,
    // otherwise the new version would be saved with an empty price list.
    let sourceSnapshot = sourceVersion.masterSnapshot || [];
    if (!sourceVersion.snapshotLoaded) {
      const { data: srcRow, error: srcError } = await supabase
        .from('project_versions')
        .select('master_list_snapshot')
        .eq('id', sourceVersionId)
        .single();
      if (srcError || !srcRow) {
        console.error('createVersion: failed to read source snapshot', srcError);
        alert('Could not create the version — please check your connection and try again.');
        return;
      }
      sourceSnapshot = srcRow.master_list_snapshot || [];
    }

    // Every copied version gets its own new number from the counter.
    const quoteNo = await nextQuoteNo();
    if (!quoteNo) {
      alert('Could not get a new quotation number. Please check your connection and try again.');
      return;
    }

    // 1. Create Version in DB
    const dbVer = mapVersionToDB({
      id: explicitNewVersionId, // the caller already switched to this id
      name: newVersionName,
      masterSnapshot: sourceSnapshot,
      termsConditions: sourceVersion.termsConditions, // Copy T&C
      quoteNo
    }, projectId);

    const { data: vData, error: vError } = await supabase.from('project_versions').insert(dbVer).select().single();

    if (vError || !vData) {
      console.error('Error creating version:', vError);
      alert('Could not create the version. Please try again.');
      return;
    }

    const newVer = mapVersionFromDB(vData);

    // 2. Clone BQ Items
    let sourceItems = bqItems.filter(item => item.projectId === projectId && item.versionId === sourceVersionId);
    if (!loadedProjectIdsRef.current.has(projectId)) {
      // Items for this project may not be loaded yet — copy what's saved on the server.
      const { data: srcItems } = await supabase.from('bq_items').select('*').eq('version_id', sourceVersionId)
        .order('order_index', { ascending: true }).order('created_at', { ascending: true });
      if (srcItems) sourceItems = srcItems.map(mapBQItemFromDB);
    }
    const newBqItems: BQItem[] = [];

    if (sourceItems.length > 0) {
      const dbItems = sourceItems.map(i => {
        const mapped = mapBQItemToDB(i);
        mapped.project_id = projectId;
        mapped.version_id = newVer.id;
        delete mapped.id;
        return mapped;
      });

      const { data: bqData, error: bqError } = await supabase.from('bq_items').insert(dbItems).select();
      if (bqData) {
        bqData.forEach(d => newBqItems.push(mapBQItemFromDB(d)));
      }
    }

    // 3. Update State
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        return { ...p, versions: [...p.versions, newVer] };
      }
      return p;
    }));
    setBqItems(prev => [...prev, ...newBqItems]);
    setCurrentVersionId(newVer.id);
  };

  const updateProjectSnapshot = async (projectId: string, versionId: string, snapshotUpdates: Partial<MasterItem>[]) => {
    // ponytail: atomic read-modify-write per version in one runExclusive lock
    let mergedSnapshot: MasterItem[] = [];
    const ok = await runExclusive(versionId, async () => {
      const { data: versionRow, error: fetchError } = await supabase
        .from('project_versions')
        .select('master_list_snapshot')
        .eq('id', versionId)
        .single();

      if (fetchError || !versionRow) {
        console.error('updateProjectSnapshot: failed to read current snapshot', fetchError);
        alert('Could not save your changes — please check your connection and try again.');
        return false;
      }

      const freshSnapshot: MasterItem[] = versionRow.master_list_snapshot || [];
      mergedSnapshot = freshSnapshot.map(m => {
        const update = snapshotUpdates.find(u => u.id === m.id);
        return update ? { ...m, ...update } : m;
      });

      const { error: writeError } = await supabase
        .from('project_versions')
        .update({ master_list_snapshot: mergedSnapshot })
        .eq('id', versionId);

      if (writeError) {
        console.error('updateProjectSnapshot: failed to save snapshot', writeError);
        alert('Could not save your changes — please check your connection and try again.');
        return false;
      }
      return true;
    }).catch(err => {
      console.error('updateProjectSnapshot error:', err);
      alert('Could not save your changes — please check your connection and try again.');
      return false;
    });

    if (!ok) return;

    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        return {
          ...p,
          versions: p.versions.map(v => v.id === versionId ? { ...v, masterSnapshot: mergedSnapshot } : v)
        };
      }
      return p;
    }));

    // 2. Sync ALL fields (text + pricing) of BQ Items from the master snapshot —
    //    only triggered when user explicitly saves via commitBqStagedEdits (Save button / Save & Continue).
    //    Text fields editable in QV (description, uom) are protected if there's a pending bqItemEdits entry.
    setBqItems(prev => {
      const updatesToProcess: BQItem[] = [];
      const newItems = prev.map(item => {
        if (item.projectId === projectId && item.versionId === versionId && item.masterId) {
          const update = snapshotUpdates.find(u => u.id === item.masterId);
          if (update) {
            let newItem = { ...item };

            // --- Pricing fields ---
            if (update.price !== undefined || update.rexRsp !== undefined) {
              let rRsp = undefined;
              if (update.rexRsp) {
                if (typeof update.rexRsp === 'object' && 'value' in update.rexRsp) rRsp = update.rexRsp.value;
                else if (typeof update.rexRsp === 'number') rRsp = update.rexRsp;
              }
              const newPrice = rRsp ?? update.price ?? item.price;
              const safePrice = isNaN(newPrice) ? 0 : newPrice;
              newItem.price = safePrice;
              newItem.total = safePrice * item.qty;

              if (update.rexRsp && typeof update.rexRsp === 'object') newItem.rexRsp = { ...item.rexRsp, ...update.rexRsp };
              else if (typeof update.rexRsp === 'number') newItem.rexRsp = { value: update.rexRsp, strategy: 'MANUAL', manualOverride: update.rexRsp };
            }
            if (update.rexScDdp !== undefined) newItem.rexScDdp = update.rexScDdp;
            if (update.rexSp !== undefined) newItem.rexSp = update.rexSp;
            if (update.forex !== undefined) newItem.forex = update.forex;
            if (update.sst !== undefined) newItem.sst = update.sst;
            if (update.opta !== undefined) newItem.opta = update.opta;
            if (update.rexScFob !== undefined) newItem.rexScFob = update.rexScFob;

            // --- Text fields from catalog ---
            // Protected: if QV has a pending (unsaved) edit for a field, the catalog value doesn't win.
            const pendingQVEdits = bqItemEdits[item.id] || {};
            if (update.itemName !== undefined) newItem.itemName = update.itemName;
            if (update.category !== undefined) newItem.category = update.category;
            if (update.brand !== undefined) newItem.brand = update.brand;
            if (update.axsku !== undefined) newItem.axsku = update.axsku;
            if (update.mpn !== undefined) newItem.mpn = update.mpn;
            if (update.group !== undefined) newItem.group = update.group;
            // description and uom: only update if QV doesn't have a pending override
            if (update.description !== undefined && pendingQVEdits.description === undefined) {
              newItem.description = update.description;
            }
            if (update.uom !== undefined && pendingQVEdits.uom === undefined) {
              newItem.uom = update.uom;
            }

            updatesToProcess.push(newItem);
            return newItem as BQItem;
          }
        }
        return item;
      });

      // DB writes — full row update for each changed item, excluding qty (user-owned, not a
      // catalog field) and serialized per-row so this can't race ahead of a queued qty write.
      for (const item of updatesToProcess) {
        const dbItem = mapBQItemToDB(item);
        delete dbItem.id;
        delete dbItem.qty;
        runExclusive(item.id, () => supabase.from('bq_items').update(dbItem).eq('id', item.id))
          .then(({ error }) => {
            if (error) console.error('Error updating BQ item during snapshot sync:', error);
          });
      }

      return newItems;
    });
  };

  const updateVersionName = async (projectId: string, versionId: string, name: string) => {
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        return {
          ...p,
          versions: p.versions.map(v => v.id === versionId ? { ...v, name } : v)
        };
      }
      return p;
    }));

    await supabase.from('project_versions').update({ version_name: name }).eq('id', versionId);
  };

  const updateVersionDetails = async (projectId: string, versionId: string, updates: Partial<ProjectVersion>) => {
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        return {
          ...p,
          versions: p.versions.map(v => v.id === versionId ? { ...v, ...updates } : v)
        };
      }
      return p;
    }));

    const dbUpdates = mapVersionToDB(updates, projectId);
    delete dbUpdates.project_id;
    delete dbUpdates.id;

    await supabase.from('project_versions').update(dbUpdates).eq('id', versionId);
  };

  const deleteVersion = async (projectId: string, versionId: string) => {
    // Guard: Prevent deleting the last remaining version
    const project = projects.find(p => p.id === projectId);
    if (project && project.versions.length <= 1) {
      console.warn("Cannot delete the last remaining version.");
      return; // Abort operation
    }

    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        return { ...p, versions: p.versions.filter(v => v.id !== versionId) };
      }
      return p;
    }));

    setBqItems(prev => prev.filter(item => !(item.projectId === projectId && item.versionId === versionId)));

    // Hard delete all associated BQ items first
    await supabase.from('bq_items').delete().eq('version_id', versionId);

    // Hard delete version
    await supabase.from('project_versions').delete().eq('id', versionId);

    if (currentProjectId === projectId && currentVersionId === versionId) {
      // Logic to switch version
      // We can just rely on state update for currentVersionId switch if we want
      // But original code has logic to switch to valid one.
      // Re-implement simplified:
      const project = projects.find(p => p.id === projectId); // This reads OLD state reference?
      // React state update is async.
      // Safe bet: set CurrentVersionId to null or first available?
      // Let's just set to null for now.
      setCurrentVersionId(null);
    }
  };


  // --- BQ Items Actions ---
  // --- BQ Items Actions ---
  const addCustomBQItem = async (projectId: string, versionId: string, item: MasterItem) => {
    if (!user || !user.id) return;

    // ponytail: atomic snapshot read-modify-write per version in one runExclusive lock
    let newSnapshot: MasterItem[] = [];
    const ok = await runExclusive(versionId, async () => {
      const { data: versionRow, error: fetchError } = await supabase
        .from('project_versions')
        .select('master_list_snapshot')
        .eq('id', versionId)
        .single();

      if (fetchError || !versionRow) {
        console.error('addCustomBQItem: failed to read current snapshot', fetchError);
        alert('Could not add the item — please check your connection and try again.');
        return false;
      }

      const freshSnapshot: MasterItem[] = versionRow.master_list_snapshot || [];
      if (freshSnapshot.find(s => s.id === item.id)) return false;
      newSnapshot = [...freshSnapshot, item];

      const { error: snapshotError } = await supabase
        .from('project_versions')
        .update({ master_list_snapshot: newSnapshot })
        .eq('id', versionId);

      if (snapshotError) {
        console.error('Error updating snapshot:', snapshotError);
        alert('Could not add the item — please check your connection and try again.');
        return false;
      }
      return true;
    }).catch(err => {
      console.error('addCustomBQItem error:', err);
      alert('Could not add the item — please check your connection and try again.');
      return false;
    });

    if (!ok) return;

    setProjects(prev => prev.map(p => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        versions: p.versions.map(v => v.id === versionId ? { ...v, masterSnapshot: newSnapshot } : v)
      };
    }));

    // 2. Add BQ item with qty=1. Use the client-generated id as the real row id (same
    //    pattern as addBQItem below) instead of a temp id swapped in after insert — that
    //    swap window is exactly what let a fast follow-up edit silently miss the row.
    const id = self.crypto.randomUUID();
    const rspVal = typeof item.rexRsp === 'object' && 'value' in item.rexRsp ? item.rexRsp.value : 0;
    const newBQItem: BQItem = {
      id,
      userId: user.id,
      projectId,
      versionId,
      masterId: item.id, // Keep in local state so activeItemsMap lookup (Catalog qty) works
      category: item.category,
      itemName: item.itemName,
      description: item.description,
      uom: item.uom,
      brand: item.brand || '',
      axsku: item.axsku || '',
      mpn: item.mpn || '',
      group: item.group || '',
      price: rspVal,
      qty: 1,
      total: rspVal,
      rexScFob: item.rexScFob,
      forex: item.forex,
      sst: item.sst,
      opta: item.opta,
      rexScDdp: item.rexScDdp,
      rexSp: item.rexSp,
      rexRsp: item.rexRsp,
      isOptional: false,
    };

    // Optimistic UI
    setBqItems(prev => [...prev, newBQItem]);

    // DB insert — drop master_id (FK → master_list_items; custom items don't exist there,
    // but masterId is kept in local state for Catalog qty lookup). Keep the client id: it's
    // already the row's real primary key, so no post-insert id swap is needed.
    const dbItemObj = mapBQItemToDB(newBQItem);
    delete dbItemObj.master_id; // FK violation fix: custom items have no master_list_items row
    const { error } = await runExclusive(id, () => supabase.from('bq_items').insert(dbItemObj)).catch(err => ({ error: err }));
    if (error) {
      console.error('Error inserting custom BQ item:', error);
      alert('Could not add the item — please check your connection and try again.');
      // Revert optimistic update
      setBqItems(prev => prev.filter(i => i.id !== id));
    }
  };

  const addBQItem = async (projectId: string, versionId: string) => {
    if (!user || !user.id) return;

    const newItem: BQItem = {
      id: self.crypto.randomUUID(),
      userId: user.id, // Ownership
      projectId,
      versionId,
      category: 'New Category',
      itemName: 'New Item',
      description: 'Description',
      uom: 'unit',
      qty: 1,
      price: 0,
      total: 0,

      // Defaults from master/empty
      brand: '', axsku: '', mpn: '', group: '',
      rexScFob: 0, forex: 1, sst: 1, opta: 0.97,
      rexScDdp: { value: 0, strategy: 'MANUAL', manualOverride: 0 },
      rexSp: { value: 0, strategy: 'MANUAL', manualOverride: 0 },
      rexRsp: { value: 0, strategy: 'MANUAL', manualOverride: 0 }
    };

    setBqItems(prev => [...prev, newItem]);

    // DB Insert — serialized so an immediate follow-up edit on this row (e.g. the user
    // tweaking qty right after adding) can't race ahead of this insert landing.
    const dbItem = mapBQItemToDB(newItem);
    const { error } = await runExclusive(newItem.id, () => supabase.from('bq_items').insert(dbItem)).catch(err => ({ error: err }));
    if (error) {
      console.error('Error inserting BQ item:', error);
      alert('Could not save your change — please check your connection and try again.');
      setBqItems(prev => prev.filter(i => i.id !== newItem.id));
    }
  };

  const syncMasterToBQ = (projectId: string, versionId: string, masterItem: MasterItem, qty: number) => {
    // ponytail: decide insert/update/delete from `prev` inside the functional updater, not the
    // `bqItems` closure — two rapid keystrokes for the same masterId can no longer both see
    // "not found" and both insert a duplicate row (was the root cause of the reported bug).
    setBqItems(prev => {
      const existingIndex = prev.findIndex(item => item.projectId === projectId && item.versionId === versionId && item.masterId === masterItem.id);
      const existingItem = existingIndex > -1 ? prev[existingIndex] : null;

      let action: 'insert' | 'update' | 'delete' | 'none' = 'none';
      if (qty <= 0) {
        if (existingItem) action = 'delete';
      } else {
        action = existingItem ? 'update' : 'insert';
      }
      if (action === 'none') return prev;

      // Persistence is Save-gated (see setBQItemEdit/pendingNewItemIds/commitBQItemEdits) —
      // this only updates local state optimistically; the DB write happens at Save time.

      if (action === 'delete' && existingItem) {
        // Keep the row locally at qty 0 (visible as "pending removal") until Save actually deletes it.
        setBQItemEdit(existingItem.id, { qty: 0, total: 0 });
        return prev.map(i => i.id === existingItem.id ? { ...i, qty: 0, total: 0 } : i);
      }

      // Use price from the incoming masterItem (which already has staged catalog edits merged in)
      const rspVal =
        masterItem.rexRsp && typeof masterItem.rexRsp === 'object' && 'value' in masterItem.rexRsp
          ? (masterItem.rexRsp as any).value
          : (masterItem.price ?? existingItem?.price ?? 0);
      const safePrice = isNaN(rspVal) ? 0 : rspVal;
      const safeQty = isNaN(qty) ? 0 : qty;
      const updatedTotal = safePrice * safeQty;

      if (action === 'update' && existingItem) {
        // For fields editable in QuotationView, prefer any pending (unsaved) QV edits over
        // the incoming master values — otherwise changing Qty in BQBuilder overwrites what
        // the user just typed in QV even before they've had a chance to save.
        const pendingQVEdits = bqItemEdits[existingItem.id] || {};
        const resolvedDescription = pendingQVEdits.description !== undefined
          ? pendingQVEdits.description
          : masterItem.description;
        const resolvedUom = pendingQVEdits.uom !== undefined
          ? pendingQVEdits.uom
          : masterItem.uom;

        const fields: Partial<BQItem> = {
          qty: safeQty,
          price: safePrice,
          total: updatedTotal,
          description: resolvedDescription,
          uom: resolvedUom,
          brand: masterItem.brand,
          axsku: masterItem.axsku,
          mpn: masterItem.mpn,
          group: masterItem.group,
          category: masterItem.category,
          itemName: masterItem.itemName,
          rexScFob: masterItem.rexScFob,
          forex: masterItem.forex,
          sst: masterItem.sst,
          opta: masterItem.opta,
          rexScDdp: masterItem.rexScDdp,
          rexSp: masterItem.rexSp,
          rexRsp: masterItem.rexRsp,
        };

        setBQItemEdit(existingItem.id, fields);
        return prev.map(i => i.id === existingItem.id ? { ...i, ...fields } : i);
      }

      // action === 'insert'
      // Client-generated id doubles as the real row id — no post-insert id swap, so a fast
      // follow-up edit on this row (update/delete) never races a stale temp id.
      const id = self.crypto.randomUUID();
      const newItem: BQItem = {
        id,
        userId: user?.id || 'unknown',
        projectId,
        versionId,
        masterId: masterItem.id,
        category: masterItem.category,
        itemName: masterItem.itemName,
        description: masterItem.description,
        uom: masterItem.uom,
        brand: masterItem.brand,
        axsku: masterItem.axsku,
        mpn: masterItem.mpn,
        group: masterItem.group,
        price: safePrice,
        qty: safeQty,
        total: updatedTotal,
        rexScFob: masterItem.rexScFob,
        forex: masterItem.forex,
        sst: masterItem.sst,
        opta: masterItem.opta,
        rexScDdp: masterItem.rexScDdp,
        rexSp: masterItem.rexSp,
        rexRsp: masterItem.rexRsp,
        isOptional: false,
      };

      setPendingNewItemIds(prevIds => new Set(prevIds).add(id));
      return [...prev, newItem];
    });
  };

  const removeBQItem = async (id: string) => {
    setBqItems(prev => prev.filter((item) => item.id !== id));
    const { error } = await runExclusive(id, () => supabase.from('bq_items').delete().eq('id', id)).catch(err => ({ error: err }));
    if (error) {
      console.error('Error removing BQ item:', error);
      alert('Could not save your change — please check your connection and try again.');
    }
  };

  const updateBQItem = (id: string, field: keyof BQItem, value: any) => {
    let processedValue = value;
    if (field === 'qty' || field === 'price') {
      processedValue = Number(value);
    }

    // Persistence is Save-gated (see setBQItemEdit/commitBQItemEdits) — this only updates
    // local state optimistically; the DB write (or delete, for qty <= 0) happens at Save time.
    setBqItems((prev) => {
      return prev.map((item) => {
        if (item.id !== id) return item;

        const updated = { ...item, [field]: processedValue };
        const staged: Partial<BQItem> = { [field]: processedValue };

        if (field === 'qty' && processedValue <= 0) {
          updated.qty = 0;
          updated.total = 0;
          staged.qty = 0;
          staged.total = 0;
        } else if (field === 'rexRsp') {
          const rspVal = processedValue && typeof processedValue === 'object' && 'value' in processedValue ? processedValue.value : Number(processedValue);
          updated.price = isNaN(rspVal) ? 0 : rspVal;
          updated.total = updated.price * updated.qty;
          staged.price = updated.price;
          staged.total = updated.total;
        } else if (field === 'price' || field === 'qty') {
          const p = field === 'price' ? processedValue : item.price;
          const q = field === 'qty' ? processedValue : item.qty;
          updated.total = (isNaN(p) ? 0 : p) * (isNaN(q) ? 0 : q);
          staged.total = updated.total;
        }

        setBQItemEdit(id, staged);
        return updated;
      });
    });
  };

  const reorderBQItems = (projectId: string, versionId: string, sourceIndex: number, destinationIndex: number) => {
    setBqItems((prev) => {
      const projectVersionItems = prev.filter((item) => item.projectId === projectId && item.versionId === versionId);
      const otherItems = prev.filter((item) => !(item.projectId === projectId && item.versionId === versionId));

      const reordered = [...projectVersionItems];
      const [movedItem] = reordered.splice(sourceIndex, 1);
      reordered.splice(destinationIndex, 0, movedItem);

      // Assign new orderIndex values. Persistence is Save-gated (see setBQItemEdit/
      // commitBQItemEdits) — stage instead of writing directly, so a drag doesn't fire an
      // unguarded, unlocked DB write per item in the version on every drop.
      const withOrder = reordered.map((item, idx) => ({ ...item, orderIndex: idx }));
      withOrder.forEach(item => setBQItemEdit(item.id, { orderIndex: item.orderIndex }));

      return [...otherItems, ...withOrder];
    });
  };

  // --- Calculations ---
  const getProjectTotal = (projectId: string, versionId: string) => {
    const project = projects.find(p => p.id === projectId);
    const pendingDiscount = pendingProjectEdits[projectId]?.discount;
    const discount = pendingDiscount !== undefined ? pendingDiscount : (project?.discount || 0);
    const projectItems = bqItems.filter(i => i.projectId === projectId && i.versionId === versionId && !i.isOptional);

    // Helper to extract value since rexRsp can be an object or a number
    const getPriceValue = (val: any) => {
        if (typeof val === 'number') return val;
        if (val && typeof val === 'object' && 'value' in val) return val.value;
        return 0;
    };

    const version = project?.versions.find(v => v.id === versionId);
    const snapshot = version?.masterSnapshot || [];

    // Summation of REX TRSP
    const subtotal = projectItems.reduce((acc, item) => {
        let effectiveRsp = item.rexRsp;
        if (item.masterId) {
            const master = snapshot.find(m => m.id === item.masterId);
            if (master) {
                const staged = bqStagedEdits[item.masterId] || {};
                const resolved = { ...master, ...staged };
                effectiveRsp = resolved.rexRsp;
            }
        }
        return acc + (item.qty * (getPriceValue(effectiveRsp) || 0));
    }, 0);

    const tax = 0;
    // Grand Total is Subtotal - Discount
    const grandTotal = subtotal + tax - (isNaN(discount) ? 0 : discount);

    return { subtotal, tax, grandTotal, discount };
  };

  // --- Version Edits Logic ---
  const setVersionEdit = (versionId: string, updates: Partial<ProjectVersion>) => {
    setVersionEdits(prev => ({
      ...prev,
      [versionId]: { ...prev[versionId], ...updates }
    }));
  };

  const commitVersionEdits = async () => {
    if (Object.keys(versionEdits).length === 0) return;

    // Committed quotation numbers before this save, so a rejected edit can be put back.
    const prevQuote: Record<string, { quoteNo: string | null; shown: string }> = {};
    projects.forEach(p => p.versions.forEach(v => {
      if (versionEdits[v.id]?.quoteNo !== undefined) prevQuote[v.id] = { quoteNo: v.quoteNo ?? null, shown: getQuoteNo(p, v) };
    }));
    const revertQuoteNo = (versionId: string) => setProjects(prev => prev.map(p => ({
      ...p,
      versions: p.versions.map(v => v.id === versionId ? { ...v, quoteNo: prevQuote[versionId]?.quoteNo ?? null } : v)
    })));

    // 1. Optimistic
    setProjects(prev => prev.map(p => ({
      ...p,
      versions: p.versions.map(v => {
        if (versionEdits[v.id]) {
          const e = versionEdits[v.id];
          return { ...v, ...e, ...(e.quoteNo !== undefined && { quoteNo: e.quoteNo?.trim() || v.quoteNo }) };
        }
        return v;
      })
    })));

    // 2. DB Update
    const editsToSave = { ...versionEdits };
    setVersionEdits({});

    for (const [versionId, edit] of Object.entries(editsToSave)) {
      let updates = edit as Partial<ProjectVersion>;
      const typed = updates.quoteNo?.trim();
      if (updates.quoteNo !== undefined) {
        const { quoteNo: _, ...rest } = updates;
        if (!typed) {
          updates = rest;
          revertQuoteNo(versionId);
          alert(`Quotation number can't be empty. It has been changed back to "${prevQuote[versionId]?.shown}".`);
        } else if (typed === prevQuote[versionId]?.shown) {
          updates = rest; // unchanged; don't pin a shared legacy number onto this version
          revertQuoteNo(versionId);
        } else {
          updates = { ...rest, quoteNo: typed };
        }
      }

      // project_id is deleted after mapVersionToDB anyway, so we don't need to look it up.
      // Previously, a failed lookup silently skipped the DB write entirely.
      const dbUpdates = mapVersionToDB(updates, '');
      delete dbUpdates.project_id;
      delete dbUpdates.id;
      if (Object.keys(dbUpdates).length === 0) continue;

      const { error } = await supabase.from('project_versions').update(dbUpdates).eq('id', versionId);
      if (error && dbUpdates.quote_no !== undefined) {
        // Uniqueness is checked by the DB trigger on Save (error 23505): put the old number back
        // and still save the other fields of this version.
        revertQuoteNo(versionId);
        alert(error.code === '23505'
          ? `Quotation number "${typed}" is already used. It has been changed back to "${prevQuote[versionId]?.shown}".`
          : 'Could not save the quotation number. Please try again.');
        delete dbUpdates.quote_no;
        if (Object.keys(dbUpdates).length > 0) {
          const { error: retryError } = await supabase.from('project_versions').update(dbUpdates).eq('id', versionId);
          if (retryError) console.error("Error saving version:", retryError);
        }
      } else if (error) console.error("Error saving version T&C:", error);
    }
  };

  const discardVersionEdits = () => {
    setVersionEdits({});
  };

  // --- BQ Item Edits Logic ---
  const setBQItemEdit = (itemId: string, updates: Partial<BQItem>) => {
    setBqItemEdits(prev => ({
      ...prev,
      [itemId]: { ...prev[itemId], ...updates }
    }));
  };

  const commitBQItemEdits = async () => {
    if (Object.keys(bqItemEdits).length === 0 && pendingNewItemIds.size === 0) return;

    // 1. Optimistic Update — covers QuotationView's description-only edits, which stage into
    // bqItemEdits but never touch bqItems until commit; updateBQItem/syncMasterToBQ already
    // applied their optimistic update at edit time, so this is a no-op re-application for them.
    setBqItems(prev => prev.map(item => {
      if (bqItemEdits[item.id]) {
        return { ...item, ...bqItemEdits[item.id] };
      }
      return item;
    }));

    // 2. Snapshot + clear buffers immediately, DB writes happen in the background
    const editsToSave = { ...bqItemEdits };
    const newIdsToSave = new Set<string>(pendingNewItemIds);
    setBqItemEdits({});
    setPendingNewItemIds(new Set());

    const idsToRemoveLocally: string[] = [];
    const idsToProcess = new Set<string>(Object.keys(editsToSave));
    newIdsToSave.forEach(id => idsToProcess.add(id));

    for (const itemId of idsToProcess) {
      const edits = editsToSave[itemId] || {};
      const liveItem = bqItems.find(i => i.id === itemId);
      const finalQty = edits.qty !== undefined ? edits.qty : liveItem?.qty;

      if (newIdsToSave.has(itemId)) {
        // Never persisted yet — insert now, or silently discard if qty ended up <= 0 before ever saving.
        if (liveItem && finalQty !== undefined && finalQty > 0) {
          const { error } = await runExclusive(itemId, () =>
            supabase.from('bq_items').insert(mapBQItemToDB({ ...liveItem, ...edits }))
          ).catch(err => ({ error: err }));
          if (error) console.error('Error inserting BQ item:', error);
        } else {
          idsToRemoveLocally.push(itemId);
        }
        continue;
      }

      if (finalQty !== undefined && finalQty <= 0) {
        const { error } = await runExclusive(itemId, () =>
          supabase.from('bq_items').delete().eq('id', itemId)
        ).catch(err => ({ error: err }));
        if (error) console.error('Error deleting BQ item:', error);
        else idsToRemoveLocally.push(itemId);
        continue;
      }

      if (Object.keys(edits).length === 0) continue;
      const dbUpdates = mapBQItemToDB(edits);
      delete dbUpdates.id; // Don't update ID or keys
      delete dbUpdates.user_id;
      delete dbUpdates.project_id;
      delete dbUpdates.version_id;

      const { error } = await runExclusive(itemId, () =>
        supabase.from('bq_items').update(dbUpdates).eq('id', itemId)
      ).catch(err => ({ error: err }));
      if (error) console.error("Error saving BQ Item edits:", error);
    }

    if (idsToRemoveLocally.length > 0) {
      setBqItems(prev => prev.filter(i => !idsToRemoveLocally.includes(i.id)));
    }
  };

  const discardBQItemEdits = () => {
    setBqItemEdits({});
    setPendingNewItemIds(new Set());
    // Quantity/pricing edits are applied optimistically to bqItems at edit time (unlike
    // description, which only ever lives in bqItemEdits) — a plain buffer-clear can't revert
    // those, so re-pull the last-saved state from the server instead.
    new Set<string>(bqItems.map(i => i.projectId)).forEach(id => loadProjectData(id));
  };

  // --- BQ Staged Edits Commit ---
  const commitBqStagedEdits = async () => {
    if (!currentProjectId || !currentVersionId || Object.keys(bqStagedEdits).length === 0) return;

    const editsToSave = { ...bqStagedEdits }; // Snapshot
    clearBqStagedEdits(); // Clear immediately (like MasterListView), DB write is background

    const updates = Object.entries(editsToSave).map(([id, edits]) => ({
      id,
      ...(edits as Partial<MasterItem>)
    }));

    // Write staged edits back to the project snapshot
    await updateProjectSnapshot(currentProjectId, currentVersionId, updates);
  };

  // --- Pending Project Edits (discount etc.) ---
  const setPendingProjectEdit = (projectId: string, updates: Partial<Project>) => {
    setPendingProjectEdits(prev => ({ ...prev, [projectId]: { ...prev[projectId], ...updates } }));
  };

  const commitPendingProjectEdits = async () => {
    if (Object.keys(pendingProjectEdits).length === 0) return;
    const editsToSave = { ...pendingProjectEdits };
    setPendingProjectEdits({});
    for (const [projectId, updates] of Object.entries(editsToSave)) {
      await updateProject(projectId, updates);
    }
  };

  const discardPendingProjectEdits = () => {
    setPendingProjectEdits({});
  };

  const saveAllChanges = async () => {
    if (isSaving) return; // prevent overlapping concurrent flushes
    setIsSaving(true);
    try {
      await Promise.all([
        commitMasterListEdits(),
        commitVersionEdits(),
        commitBQItemEdits(),
        commitBqStagedEdits(),
        commitPendingProjectEdits(),
      ]);
    } finally {
      setIsSaving(false);
    }
  };

  const discardAllChanges = () => {
    discardMasterListEdits();
    discardVersionEdits();
    discardBQItemEdits();
    clearBqStagedEdits();
    discardPendingProjectEdits();
  };

  return (
    <AppContext.Provider
      value={{
        masterData, setMasterData, totalMasterCount, fetchMasterData,
        projects, setProjects,
        currentProjectId, setCurrentProjectId,
        currentVersionId, setCurrentVersionId,
        bqItems, setBqItems,
        appSettings, setAppSettings,
        bqViewMode, setBqViewMode,
        addMasterItem, updateMasterItem, deleteMasterItem,
        addProject, updateProject, deleteProject, duplicateProject,
        createVersion, updateVersionName, deleteVersion, updateProjectSnapshot, updateVersionDetails,
        addBQItem, addCustomBQItem, syncMasterToBQ, removeBQItem, updateBQItem, reorderBQItems,
        getProjectTotal,
        masterListEdits, setMasterListEdit, commitMasterListEdits, discardMasterListEdits,
        versionEdits, setVersionEdit, commitVersionEdits, discardVersionEdits,
        bqItemEdits, setBQItemEdit, commitBQItemEdits, discardBQItemEdits,
        bqStagedEdits, setBqStagedEdits, clearBqStagedEdits, commitBqStagedEdits,
        pendingProjectEdits, setPendingProjectEdit, discardPendingProjectEdits,
        hasUnsavedChanges, isSaving, saveAllChanges, discardAllChanges, refreshCurrentProject,
        projectsLoadError, retryFetchProjects: () => { fetchProjects(); },
        user, login, logout, updateUserProfile, updateCompanyProfile, uploadCompanyLogo, uploadProfileSignature
      }}



    >
      {children}
    </AppContext.Provider>
  );
};

export const useAppStore = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppStore must be used within an AppProvider');
  }
  return context;
};
