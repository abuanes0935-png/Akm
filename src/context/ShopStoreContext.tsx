import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  DEFAULT_SHOP_SETTINGS,
  DEMO_BRANCHES,
  DEMO_BRANDS,
  DEMO_CATEGORIES,
  DEMO_CREDIT_PAYMENTS,
  DEMO_CUSTOMERS,
  DEMO_EXPENSES,
  DEMO_IMEI_UNITS,
  DEMO_PRODUCTS,
  DEMO_PURCHASES,
  DEMO_SALES,
  DEMO_SUPPLIERS,
  DEMO_USERS,
  DEMO_WARRANTIES,
} from '../data/demoData';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase/client';
import { clearWorkspaceToken } from '../lib/workspace/auth';
import {
  claimStaffInvite,
  createBranchDoc,
  createBrandDoc,
  createCategoryDoc,
  createCreditPaymentAtomic,
  createCustomerDoc,
  createExpenseDoc,
  createImeiUnitAtomic,
  createProductDoc,
  createPurchaseAtomic,
  createSaleAtomic,
  createStaffMemberDoc,
  createSupplierDoc,
  createWarrantyClaimAtomic,
  deleteBrandDoc,
  deleteCategoryDoc,
  deleteCustomerDoc,
  deleteExpenseDoc,
  deleteImeiUnitAtomic,
  deleteProductDoc,
  deleteStaffMemberDoc,
  deleteSupplierDoc,
  ensureStaffInviteDoc,
  generateInviteCode,
  initializeStarterWorkspace,
  loadShopWorkspace,
  resolveUserEmail,
  resolveWorkspaceAccess,
  saveShopSettingsDoc,
  syncAuthenticatedUser,
  updateBrandDoc,
  updateCategoryDoc,
  updateCustomerDoc,
  updateExpenseDoc,
  updateImeiStatusDoc,
  updateImeiUnitDoc,
  updateProductDoc,
  updateStaffActiveDoc,
  updateStaffMemberDoc,
  updateSupplierDoc,
  updateWarrantyStatusDoc,
} from '../lib/firebase/firestoreService';
import type {
  AppUser,
  Branch,
  Brand,
  Category,
  CreditPayment,
  Customer,
  Expense,
  ImeiStatus,
  ImeiUnit,
  Language,
  PageId,
  PaymentMethod,
  Product,
  PurchaseOrder,
  Sale,
  SaleItem,
  ShopSettings,
  Supplier,
  WarrantyClaim,
  WarrantyStatus,
} from '../types/shop';
import { isValidImei } from '../utils/formatters';

interface RegisterImeiInput {
  productId: string;
  branchId: string;
  imei1: string;
  imei2?: string;
  condition: ImeiUnit['condition'];
  costPrice: number;
  notes?: string;
}

interface RegisterProductInput {
  branchId: string;
  name: string;
  sku: string;
  brandId: string;
  categoryId: string;
  model: string;
  color: string;
  ram: string;
  storage: string;
  purchasePrice: number;
  sellingPrice: number;
  barcode: string;
  imageUrl: string;
  trackingType: Product['trackingType'];
  stockQuantity: number;
  lowStockThreshold: number;
  dualSim: boolean;
}

interface CreateSaleInput {
  branchId: string;
  customerId?: string;
  items: SaleItem[];
  discount: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
}

interface ShopStoreValue {
  authReady: boolean;
  isLoadingData: boolean;
  persistenceMode: 'firebase' | 'demo';
  firebaseUser: User | null;
  language: Language;
  setLanguage: (lang: Language) => void;
  currentPage: PageId;
  setCurrentPage: (page: PageId) => void;
  canGoBack: boolean;
  goBack: () => void;
  isAuthenticated: boolean;
  activeUser: AppUser;
  loginWithGoogleAccount: () => Promise<{ ok: boolean; error?: string }>;
  loginAsDemoUser: (userId: string, branchId?: string) => void;
  logout: () => Promise<void>;
  setupStarterCatalog: () => Promise<void>;
  branches: Branch[];
  addBranch: (branch: Omit<Branch, 'id'>) => Promise<Branch>;
  activeBranchId: string;
  setActiveBranchId: (branchId: string) => void;
  categories: Category[];
  addCategory: (cat: Omit<Category, 'id'>) => Promise<Category>;
  updateCategory: (id: string, cat: Omit<Category, 'id'>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  brands: Brand[];
  addBrand: (brand: Omit<Brand, 'id'>) => Promise<Brand>;
  updateBrand: (id: string, brand: Omit<Brand, 'id'>) => Promise<void>;
  deleteBrand: (id: string) => Promise<void>;
  products: Product[];
  addProduct: (input: RegisterProductInput) => Promise<{ ok: boolean; error?: string; product?: Product }>;
  updateProduct: (
    id: string,
    input: Omit<Product, 'id' | 'createdAt' | 'isDemoRecord' | 'trackingType'>
  ) => Promise<{ ok: boolean; error?: string; product?: Product }>;
  deleteProduct: (id: string) => Promise<void>;
  getProductStock: (productId: string) => number;
  imeiUnits: ImeiUnit[];
  registerImeiUnit: (input: RegisterImeiInput) => Promise<{ ok: boolean; error?: string; unit?: ImeiUnit }>;
  updateImeiStatus: (id: string, status: ImeiStatus) => Promise<void>;
  updateImeiUnit: (
    id: string,
    updates: {
      condition: ImeiUnit['condition'];
      costPrice: number;
      status: ImeiStatus;
      notes?: string;
    }
  ) => Promise<void>;
  deleteImeiUnit: (id: string) => Promise<void>;
  isDuplicateImei: (imei: string) => boolean;
  suppliers: Supplier[];
  addSupplier: (sup: Omit<Supplier, 'id' | 'isDemoRecord'>) => Promise<void>;
  updateSupplier: (id: string, sup: Omit<Supplier, 'id' | 'isDemoRecord'>) => Promise<void>;
  deleteSupplier: (id: string) => Promise<void>;
  purchases: PurchaseOrder[];
  addPurchase: (po: Omit<PurchaseOrder, 'id' | 'isDemoRecord' | 'reference'>) => Promise<void>;
  customers: Customer[];
  addCustomer: (cust: Omit<Customer, 'id' | 'isDemoRecord'>) => Promise<void>;
  updateCustomer: (
    id: string,
    updates: {
      name: string;
      phone: string;
      email?: string;
      address: string;
      creditLimit: number;
      notes?: string;
    }
  ) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  sales: Sale[];
  completeSale: (input: CreateSaleInput) => Promise<{ ok: boolean; error?: string; sale?: Sale }>;
  creditPayments: CreditPayment[];
  recordCreditPayment: (input: Omit<CreditPayment, 'id' | 'isDemoRecord' | 'date'>) => Promise<CreditPayment>;
  warranties: WarrantyClaim[];
  addWarrantyClaim: (
    claim: Omit<WarrantyClaim, 'id' | 'claimNumber' | 'createdAt' | 'isDemoRecord'>
  ) => Promise<void>;
  updateWarrantyStatus: (id: string, status: WarrantyStatus) => Promise<void>;
  expenses: Expense[];
  addExpense: (exp: Omit<Expense, 'id' | 'isDemoRecord'>) => Promise<void>;
  updateExpense: (id: string, exp: Omit<Expense, 'id' | 'isDemoRecord'>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  users: AppUser[];
  toggleUserActive: (id: string) => Promise<void>;
  addUser: (user: Omit<AppUser, 'id' | 'isDemoRecord'>) => Promise<AppUser>;
  updateUser: (id: string, user: Omit<AppUser, 'id' | 'isDemoRecord'>) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  ensureStaffInvite: (staffId: string) => Promise<string | null>;
  getStaffInviteUrl: (inviteCode: string) => string;
  pendingInviteCode: string | null;
  inviteNotice: {
    type: 'success' | 'error';
    code: string;
    detail?: string;
  } | null;
  clearInviteNotice: () => void;
  cloudAuthError: { code: 'unverified_email' | 'permission_denied' | 'load_failed' } | null;
  clearCloudAuthError: () => void;
  workspaceOwnerId: string | null;
  settings: ShopSettings;
  updateSettings: (partial: Partial<ShopSettings>) => Promise<void>;
  resetDemoSession: () => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
}

const INVITE_STORAGE_KEY = 'ab_pending_invite';
const LANGUAGE_STORAGE_KEY = 'ab_language';

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return stored === 'am' ? 'am' : 'en';
  } catch {
    return 'en';
  }
}

function readInitialInviteCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('invite')?.trim();
    if (fromUrl && /^[a-zA-Z0-9_-]{6,64}$/.test(fromUrl)) {
      window.sessionStorage.setItem(INVITE_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    const stored = window.sessionStorage.getItem(INVITE_STORAGE_KEY)?.trim();
    return stored || null;
  } catch {
    return null;
  }
}

const ShopStoreContext = createContext<ShopStoreValue | null>(null);

export const ShopStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [workspaceOwnerId, setWorkspaceOwnerId] = useState<string | null>(null);
  const [joinedMemberProfile, setJoinedMemberProfile] = useState<AppUser | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    readInitialInviteCode()
  );
  const [inviteNotice, setInviteNotice] = useState<{
    type: 'success' | 'error';
    code: string;
    detail?: string;
  } | null>(null);
  const [cloudAuthError, setCloudAuthError] = useState<{
    code: 'unverified_email' | 'permission_denied' | 'load_failed';
  } | null>(null);
  const [persistenceMode, setPersistenceMode] = useState<'firebase' | 'demo'>('demo');
  const [language, setLanguageState] = useState<Language>(() => readInitialLanguage());

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);
  const [currentPage, setCurrentPageState] = useState<PageId>('login');
  const [pageHistory, setPageHistory] = useState<PageId[]>([]);

  const setCurrentPage = (nextPage: PageId) => {
    setCurrentPageState((prev) => {
      if (prev === nextPage) return prev;
      if (nextPage === 'login') {
        setPageHistory([]);
        return nextPage;
      }
      if (prev !== 'login') {
        setPageHistory((hist) => [...hist.slice(-19), prev]);
      }
      return nextPage;
    });
  };

  const goBack = () => {
    setPageHistory((hist) => {
      if (hist.length === 0) {
        setCurrentPageState('dashboard');
        return [];
      }
      const next = hist[hist.length - 1];
      setCurrentPageState(next);
      return hist.slice(0, -1);
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const canGoBack = pageHistory.length > 0 || (currentPage !== 'dashboard' && currentPage !== 'login');

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [activeUserId, setActiveUserId] = useState<string>(DEMO_USERS[0].id);
  const [globalSearch, setGlobalSearch] = useState<string>('');

  const [branches, setBranches] = useState<Branch[]>(DEMO_BRANCHES);
  const [categories, setCategories] = useState<Category[]>(DEMO_CATEGORIES);
  const [brands, setBrands] = useState<Brand[]>(DEMO_BRANDS);
  const [products, setProducts] = useState<Product[]>(DEMO_PRODUCTS);
  const [imeiUnits, setImeiUnits] = useState<ImeiUnit[]>(DEMO_IMEI_UNITS);
  const [suppliers, setSuppliers] = useState<Supplier[]>(DEMO_SUPPLIERS);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>(DEMO_PURCHASES);
  const [customers, setCustomers] = useState<Customer[]>(DEMO_CUSTOMERS);
  const [sales, setSales] = useState<Sale[]>(DEMO_SALES);
  const [creditPayments, setCreditPayments] = useState<CreditPayment[]>(DEMO_CREDIT_PAYMENTS);
  const [warranties, setWarranties] = useState<WarrantyClaim[]>(DEMO_WARRANTIES);
  const [expenses, setExpenses] = useState<Expense[]>(DEMO_EXPENSES);
  const [users, setUsers] = useState<AppUser[]>(DEMO_USERS);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);

  const loadCloudWorkspace = async (user: User, fallbackEmail?: string) => {
    setIsLoadingData(true);
    try {
      const resolvedEmail = resolveUserEmail(user, fallbackEmail);
      await syncAuthenticatedUser(user, resolvedEmail);

      let inviteToClaim: string | null = null;
      try {
        const urlInvite = new URLSearchParams(window.location.search).get('invite')?.trim();
        inviteToClaim =
          urlInvite ||
          window.sessionStorage.getItem(INVITE_STORAGE_KEY)?.trim() ||
          null;
      } catch {
        inviteToClaim = pendingInviteCode;
      }

      if (inviteToClaim) {
        const claim = await claimStaffInvite(user, inviteToClaim);
        try {
          window.sessionStorage.removeItem(INVITE_STORAGE_KEY);
          const cleanUrl = new URL(window.location.href);
          if (cleanUrl.searchParams.has('invite')) {
            cleanUrl.searchParams.delete('invite');
            window.history.replaceState({}, '', cleanUrl.toString());
          }
        } catch {
          // Ignore URL cleanup errors
        }
        setPendingInviteCode(null);

        if (claim.ok) {
          setInviteNotice({
            type: 'success',
            code: 'joined',
            detail: claim.shopName,
          });
        } else {
          setInviteNotice({
            type: 'error',
            code: claim.errorCode ?? 'failed',
            detail: claim.expectedEmail,
          });
        }
      }

      const resolution = await resolveWorkspaceAccess(user);
      setWorkspaceOwnerId(resolution.workspaceOwnerId);

      const loaded = await loadShopWorkspace(resolution.workspaceOwnerId);
      setBranches(loaded.branches);
      setCategories(loaded.categories);
      setBrands(loaded.brands);
      setProducts(loaded.products);
      setImeiUnits(loaded.imeiUnits);
      setSuppliers(loaded.suppliers);
      setPurchases(loaded.purchases);
      setCustomers(loaded.customers);
      setSales(loaded.sales);
      setCreditPayments(loaded.creditPayments);
      setWarranties(loaded.warranties);
      setExpenses(loaded.expenses);
      setUsers(
        loaded.staffMembers.length > 0
          ? loaded.staffMembers
          : [
              {
                id: user.uid,
                name: user.displayName ?? resolvedEmail.split('@')[0] ?? 'Shop Owner',
                email: resolvedEmail,
                role: 'owner',
                branchId: loaded.branches[0]?.id ?? 'all',
                active: true,
                isDemoRecord: false,
              },
            ]
      );
      setSettings(loaded.settings ?? DEFAULT_SHOP_SETTINGS);

      if (resolution.isStaffMember && resolution.memberProfile) {
        const memberUser: AppUser = {
          ...resolution.memberProfile,
          isDemoRecord: false,
        };
        setJoinedMemberProfile(memberUser);
        setActiveUserId(memberUser.id);
      } else {
        setJoinedMemberProfile(null);
        setActiveUserId(loaded.staffMembers[0]?.id ?? user.uid);
      }
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    let settled = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        setAuthReady(true);
      }
    }, 2500);

    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        setAuthReady(true);
        try {
          if (user) {
            let activeAuthUser: User = user;
            let tokenVerified: boolean | null = user.emailVerified ? true : null;
            let claimEmail = '';
            try {
              if (!user.emailVerified || !resolveUserEmail(user)) {
                await user.reload();
                activeAuthUser = auth.currentUser ?? user;
                await activeAuthUser.getIdToken(true);
              }
              const tokenResult = await activeAuthUser.getIdTokenResult();
              tokenVerified = tokenResult.claims.email_verified === true;
              if (typeof tokenResult.claims.email === 'string') {
                claimEmail = tokenResult.claims.email;
              }
            } catch {
              // Offline or transient token refresh failure; keep existing state
              tokenVerified = activeAuthUser.emailVerified ? true : null;
            }

            if (tokenVerified === false) {
              setCloudAuthError({ code: 'unverified_email' });
              setFirebaseUser(null);
              setWorkspaceOwnerId(null);
              setJoinedMemberProfile(null);
              setPersistenceMode('demo');
              setIsAuthenticated(false);
              setCurrentPageState('login');
              await logOutFirebase().catch(() => {});
              return;
            }

            setCloudAuthError(null);
            setFirebaseUser(activeAuthUser);
            setPersistenceMode('firebase');
            setIsAuthenticated(true);
            setCurrentPageState((prev) => (prev === 'login' ? 'dashboard' : prev));
            await loadCloudWorkspace(activeAuthUser, claimEmail || undefined);
          } else {
            setFirebaseUser(null);
            clearWorkspaceToken();
            setPersistenceMode('demo');
          }
        } catch (error) {
          console.error('Failed to load cloud workspace:', error);
          const msg = error instanceof Error ? error.message.toLowerCase() : '';
          setCloudAuthError({
            code:
              msg.includes('permission') || msg.includes('insufficient')
                ? 'permission_denied'
                : 'load_failed',
          });
        }
      },
      (error) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        console.error('Auth listener error:', error);
        setPersistenceMode('demo');
        setAuthReady(true);
      }
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, []);

  const effectiveOwnerId = workspaceOwnerId ?? firebaseUser?.uid ?? null;

  const activeUser = useMemo<AppUser>(() => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      if (joinedMemberProfile) {
        return users.find((u) => u.id === joinedMemberProfile.id) ?? joinedMemberProfile;
      }
      return (
        users.find((u) => u.id === activeUserId) ?? {
          id: firebaseUser.uid,
          name:
            firebaseUser.displayName ??
            firebaseUser.email ??
            (language === 'am' ? 'የሱቅ ባለቤት' : 'Shop Owner'),
          email: firebaseUser.email ?? '',
          role: 'owner',
          branchId: branches[0]?.id ?? 'all',
          active: true,
          isDemoRecord: false,
        }
      );
    }
    return users.find((u) => u.id === activeUserId) ?? users[0] ?? DEMO_USERS[0];
  }, [persistenceMode, firebaseUser, joinedMemberProfile, users, activeUserId, branches, language]);

  const loginWithGoogleAccount = async (): Promise<{ ok: boolean; error?: string }> => {
    setCloudAuthError(null);
    try {
      await signInWithGoogle();
      return { ok: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In failed.';
      return { ok: false, error: msg };
    }
  };

  const loginAsDemoUser = (userId: string, branchId?: string) => {
    setCloudAuthError(null);
    setPersistenceMode('demo');
    setWorkspaceOwnerId(null);
    setJoinedMemberProfile(null);
    resetDemoSession();
    setActiveUserId(userId);
    if (branchId) {
      setSettings((prev) => ({ ...prev, activeBranchId: branchId }));
    }
    setIsAuthenticated(true);
    setPageHistory([]);
    setCurrentPageState('dashboard');
  };

  const logout = async () => {
    setCloudAuthError(null);
    clearWorkspaceToken();
    if (firebaseUser) {
      await logOutFirebase();
    }
    setWorkspaceOwnerId(null);
    setJoinedMemberProfile(null);
    setIsAuthenticated(false);
    setPageHistory([]);
    setCurrentPageState('login');
  };

  const setupStarterCatalog = async () => {
    if (persistenceMode !== 'firebase' || !firebaseUser) return;
    setIsLoadingData(true);
    try {
      await initializeStarterWorkspace(
        firebaseUser.uid,
        firebaseUser.email ?? '',
        firebaseUser.displayName ?? 'Shop Owner'
      );
      await loadCloudWorkspace(firebaseUser);
    } finally {
      setIsLoadingData(false);
    }
  };

  const setActiveBranchId = (branchId: string) => {
    setSettings((prev) => ({ ...prev, activeBranchId: branchId }));
  };

  const getProductStock = (productId: string): number => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return 0;
    if (prod.trackingType === 'imei') {
      return imeiUnits.filter(
        (u) =>
          u.productId === productId &&
          u.status === 'in_stock' &&
          (settings.activeBranchId === 'all' || u.branchId === settings.activeBranchId)
      ).length;
    }
    return prod.stockQuantity;
  };

  const isDuplicateImei = (imei: string): boolean => {
    const trimmed = imei.trim().replace(/\D/g, '');
    if (!trimmed) return false;
    return imeiUnits.some((u) => u.imei1 === trimmed || u.imei2 === trimmed);
  };

  const registerImeiUnit = async (
    input: RegisterImeiInput
  ): Promise<{ ok: boolean; error?: string; unit?: ImeiUnit }> => {
    const imei1 = input.imei1.trim().replace(/\D/g, '');
    const imei2 = input.imei2?.trim().replace(/\D/g, '') || undefined;

    if (!isValidImei(imei1)) {
      return { ok: false, error: 'invalidFormatError' };
    }
    if (imei2 && !isValidImei(imei2)) {
      return { ok: false, error: 'invalidFormatError' };
    }
    if (imei2 && imei1 === imei2) {
      return { ok: false, error: 'sameSimError' };
    }
    // Always enforce unique IMEI across all branches and statuses
    if (isDuplicateImei(imei1) || (imei2 && isDuplicateImei(imei2))) {
      return { ok: false, error: 'duplicateError' };
    }

    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      try {
        const created = await createImeiUnitAtomic(effectiveOwnerId, { ...input, imei1, imei2 });
        setImeiUnits((prev) => [created, ...prev]);
        return { ok: true, unit: created };
      } catch (error) {
        if (error instanceof Error && error.message === 'DUPLICATE_IMEI') {
          return { ok: false, error: 'duplicateError' };
        }
        if (error instanceof Error && error.message === 'INVALID_IMEI_FORMAT') {
          return { ok: false, error: 'invalidFormatError' };
        }
        throw error;
      }
    }

    const newUnit: ImeiUnit = {
      id: `imei-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      productId: input.productId,
      branchId: input.branchId,
      imei1,
      imei2,
      condition: input.condition,
      status: 'in_stock',
      costPrice: input.costPrice,
      addedAt: new Date().toISOString(),
      notes: input.notes,
      isDemoRecord: true,
    };
    setImeiUnits((prev) => [newUnit, ...prev]);
    return { ok: true, unit: newUnit };
  };

  const updateImeiStatus = async (id: string, status: ImeiStatus) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateImeiStatusDoc(id, status);
    }
    setImeiUnits((prev) => prev.map((u) => (u.id === id ? { ...u, status } : u)));
  };

  const updateImeiUnit = async (
    id: string,
    updates: {
      condition: ImeiUnit['condition'];
      costPrice: number;
      status: ImeiStatus;
      notes?: string;
    }
  ) => {
    const normalized = {
      condition: updates.condition,
      costPrice: Math.max(0, Number(updates.costPrice) || 0),
      status: updates.status,
      notes: updates.notes?.trim() ?? '',
    };
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateImeiUnitDoc(id, normalized);
    }
    setImeiUnits((prev) =>
      prev.map((u) =>
        u.id === id
          ? {
              ...u,
              condition: normalized.condition,
              costPrice: normalized.costPrice,
              status: normalized.status,
              notes: normalized.notes || undefined,
            }
          : u
      )
    );
  };

  const isOwnerSession = () =>
    persistenceMode !== 'firebase' ||
    activeUser.role === 'owner' ||
    firebaseUser?.email?.toLowerCase() === 'safarimobigo5@gmail.com';

  const deleteImeiUnit = async (id: string) => {
    const unit = imeiUnits.find((u) => u.id === id);
    if (!unit) return;
    if (unit.status === 'sold' && firebaseUser?.email?.toLowerCase() !== 'safarimobigo5@gmail.com') {
      throw new Error('CANNOT_DELETE_SOLD_IMEI');
    }
    if (!isOwnerSession()) {
      throw new Error('OWNER_ONLY_DELETE');
    }
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      await deleteImeiUnitAtomic(effectiveOwnerId, unit);
    }
    setImeiUnits((prev) => prev.filter((u) => u.id !== id));
  };

  const addBranch = async (branch: Omit<Branch, 'id'>): Promise<Branch> => {
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createBranchDoc(effectiveOwnerId, branch);
      setBranches((prev) => [...prev, created]);
      return created;
    }
    const created: Branch = { ...branch, id: `branch-${Date.now()}` };
    setBranches((prev) => [...prev, created]);
    return created;
  };

  const addProduct = async (
    input: RegisterProductInput
  ): Promise<{ ok: boolean; error?: string; product?: Product }> => {
    if (!input.name.trim() || !input.sku.trim()) {
      return {
        ok: false,
        error: language === 'am' ? 'የምርት ስም እና SKU መለያ ያስፈልጋሉ።' : 'Product name and SKU are required.',
      };
    }
    if (products.some((p) => p.sku.toLowerCase() === input.sku.trim().toLowerCase())) {
      return {
        ok: false,
        error:
          language === 'am'
            ? 'ይህ SKU መለያ ቀድሞ ተመዝግቧል።'
            : 'A product with this SKU already exists in the catalog.',
      };
    }
    if (!input.branchId || !input.brandId || !input.categoryId) {
      return {
        ok: false,
        error:
          language === 'am'
            ? 'ቅርንጫፍ፣ ብራንድ እና ምድብ ያስፈልጋሉ።'
            : 'Branch, Brand, and Category are required.',
      };
    }

    const payload = {
      branchId: input.branchId,
      name: input.name.trim(),
      sku: input.sku.trim().toUpperCase(),
      brandId: input.brandId,
      categoryId: input.categoryId,
      model: input.model.trim() || '-',
      color: input.color.trim() || '-',
      ram: input.ram.trim() || '-',
      storage: input.storage.trim() || '-',
      purchasePrice: Number(input.purchasePrice) || 0,
      sellingPrice: Number(input.sellingPrice) || 0,
      barcode: input.barcode.trim() || `${Math.floor(100000000000 + Math.random() * 899999999999)}`,
      imageUrl: input.imageUrl || '/src/assets/images/phone_blue_midrange_1797272586971.jpg',
      trackingType: input.trackingType,
      stockQuantity: input.trackingType === 'imei' ? 0 : Math.max(0, Number(input.stockQuantity) || 0),
      lowStockThreshold: Math.max(1, Number(input.lowStockThreshold) || 2),
      dualSim: input.dualSim,
    };

    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createProductDoc(effectiveOwnerId, payload);
      setProducts((prev) => [created, ...prev]);
      return { ok: true, product: created };
    }

    const created: Product = {
      ...payload,
      id: `prod-${Date.now()}`,
      createdAt: new Date().toISOString(),
      isDemoRecord: true,
    };
    setProducts((prev) => [created, ...prev]);
    return { ok: true, product: created };
  };

  const updateProduct = async (
    id: string,
    input: Omit<Product, 'id' | 'createdAt' | 'isDemoRecord' | 'trackingType'>
  ): Promise<{ ok: boolean; error?: string; product?: Product }> => {
    const existing = products.find((p) => p.id === id);
    if (!existing) {
      return { ok: false, error: language === 'am' ? 'ምርቱ አልተገኘም።' : 'Product not found.' };
    }
    if (!input.name.trim() || !input.sku.trim()) {
      return {
        ok: false,
        error: language === 'am' ? 'የምርት ስም እና SKU መለያ ያስፈልጋሉ።' : 'Product name and SKU are required.',
      };
    }
    if (
      products.some(
        (p) => p.id !== id && p.sku.toLowerCase() === input.sku.trim().toLowerCase()
      )
    ) {
      return {
        ok: false,
        error:
          language === 'am'
            ? 'ይህ SKU መለያ ቀድሞ ተመዝግቧል።'
            : 'A product with this SKU already exists in the catalog.',
      };
    }
    if (!input.branchId || !input.brandId || !input.categoryId) {
      return {
        ok: false,
        error:
          language === 'am'
            ? 'ቅርንጫፍ፣ ብራንድ እና ምድብ ያስፈልጋሉ።'
            : 'Branch, Brand, and Category are required.',
      };
    }

    const payload = {
      branchId: input.branchId,
      name: input.name.trim(),
      sku: input.sku.trim().toUpperCase(),
      brandId: input.brandId,
      categoryId: input.categoryId,
      model: input.model.trim() || '-',
      color: input.color.trim() || '-',
      ram: existing.trackingType === 'imei' ? input.ram.trim() || '-' : '-',
      storage: existing.trackingType === 'imei' ? input.storage.trim() || '-' : '-',
      purchasePrice: Math.max(0, Number(input.purchasePrice) || 0),
      sellingPrice: Math.max(0, Number(input.sellingPrice) || 0),
      barcode: input.barcode.trim() || existing.barcode,
      imageUrl: input.imageUrl || existing.imageUrl,
      stockQuantity:
        existing.trackingType === 'imei' ? 0 : Math.max(0, Number(input.stockQuantity) || 0),
      lowStockThreshold: Math.max(1, Number(input.lowStockThreshold) || 2),
      dualSim: existing.trackingType === 'imei' ? Boolean(input.dualSim) : false,
    };

    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateProductDoc(id, payload);
    }

    const updated: Product = { ...existing, ...payload };
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return { ok: true, product: updated };
  };

  const deleteProduct = async (id: string) => {
    if (!isOwnerSession()) {
      throw new Error('OWNER_ONLY_DELETE');
    }
    if (persistenceMode === 'firebase' && firebaseUser) {
      await deleteProductDoc(id);
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const addCategory = async (cat: Omit<Category, 'id'>): Promise<Category> => {
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createCategoryDoc(effectiveOwnerId, cat);
      setCategories((prev) => [...prev, created]);
      return created;
    }
    const created: Category = { ...cat, id: `cat-${Date.now()}` };
    setCategories((prev) => [...prev, created]);
    return created;
  };

  const updateCategory = async (id: string, cat: Omit<Category, 'id'>) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateCategoryDoc(id, cat);
    }
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...cat, id } : c)));
  };

  const deleteCategory = async (id: string) => {
    if (!isOwnerSession()) {
      throw new Error('OWNER_ONLY_DELETE');
    }
    if (persistenceMode === 'firebase' && firebaseUser) {
      await deleteCategoryDoc(id);
    }
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const addBrand = async (brand: Omit<Brand, 'id'>): Promise<Brand> => {
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createBrandDoc(effectiveOwnerId, brand);
      setBrands((prev) => [...prev, created]);
      return created;
    }
    const created: Brand = { ...brand, id: `brand-${Date.now()}` };
    setBrands((prev) => [...prev, created]);
    return created;
  };

  const updateBrand = async (id: string, brand: Omit<Brand, 'id'>) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateBrandDoc(id, brand);
    }
    setBrands((prev) => prev.map((b) => (b.id === id ? { ...brand, id } : b)));
  };

  const deleteBrand = async (id: string) => {
    if (!isOwnerSession()) {
      throw new Error('OWNER_ONLY_DELETE');
    }
    if (persistenceMode === 'firebase' && firebaseUser) {
      await deleteBrandDoc(id);
    }
    setBrands((prev) => prev.filter((b) => b.id !== id));
  };

  const addSupplier = async (sup: Omit<Supplier, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createSupplierDoc(effectiveOwnerId, sup);
      setSuppliers((prev) => [created, ...prev]);
      return;
    }
    setSuppliers((prev) => [{ ...sup, id: `sup-${Date.now()}`, isDemoRecord: true }, ...prev]);
  };

  const updateSupplier = async (id: string, sup: Omit<Supplier, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateSupplierDoc(id, sup);
    }
    setSuppliers((prev) =>
      prev.map((s) => (s.id === id ? { ...sup, id, isDemoRecord: s.isDemoRecord } : s))
    );
  };

  const deleteSupplier = async (id: string) => {
    const supplier = suppliers.find((s) => s.id === id);
    if (supplier && supplier.balancePayable > 0 && firebaseUser?.email?.toLowerCase() !== 'safarimobigo5@gmail.com') {
      throw new Error('CANNOT_DELETE_SUPPLIER_WITH_DEBT');
    }
    if (!isOwnerSession()) {
      throw new Error('OWNER_ONLY_DELETE');
    }
    if (persistenceMode === 'firebase' && firebaseUser) {
      await deleteSupplierDoc(id);
    }
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
  };

  const addPurchase = async (po: Omit<PurchaseOrder, 'id' | 'isDemoRecord' | 'reference'>) => {
    const nextRef = `PO-2026-${String(purchases.length + 143).padStart(4, '0')}`;
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createPurchaseAtomic(effectiveOwnerId, { ...po, reference: nextRef });
      setPurchases((prev) => [created, ...prev]);
    } else {
      const newOrder: PurchaseOrder = {
        ...po,
        id: `po-${Date.now()}`,
        reference: nextRef,
        isDemoRecord: true,
      };
      setPurchases((prev) => [newOrder, ...prev]);
    }

    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.trackingType !== 'quantity') return prod;
        const matchedItems = po.items.filter((i) => i.productId === prod.id);
        if (matchedItems.length === 0) return prod;
        const addedQty = matchedItems.reduce((sum, i) => sum + i.quantity, 0);
        const lastCost = matchedItems[matchedItems.length - 1].unitCost;
        return {
          ...prod,
          stockQuantity: prod.stockQuantity + addedQty,
          purchasePrice: lastCost,
        };
      })
    );

    if (po.paymentStatus === 'unpaid' && po.totalCost > 0) {
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === po.supplierId
            ? { ...s, balancePayable: s.balancePayable + po.totalCost }
            : s
        )
      );
    }
  };

  const addCustomer = async (cust: Omit<Customer, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createCustomerDoc(effectiveOwnerId, cust);
      setCustomers((prev) => [created, ...prev]);
      return;
    }
    setCustomers((prev) => [{ ...cust, id: `cust-${Date.now()}`, isDemoRecord: true }, ...prev]);
  };

  const updateCustomer = async (
    id: string,
    updates: {
      name: string;
      phone: string;
      email?: string;
      address: string;
      creditLimit: number;
      notes?: string;
    }
  ) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateCustomerDoc(id, updates);
    }
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              name: updates.name.trim(),
              phone: updates.phone.trim(),
              email: updates.email?.trim() || undefined,
              address: updates.address.trim() || '-',
              creditLimit: Math.max(0, Number(updates.creditLimit) || 0),
              notes: updates.notes?.trim() || undefined,
            }
          : c
      )
    );
  };

  const deleteCustomer = async (id: string) => {
    const customer = customers.find((c) => c.id === id);
    if (customer && customer.outstandingDebt > 0 && firebaseUser?.email?.toLowerCase() !== 'safarimobigo5@gmail.com') {
      throw new Error('CANNOT_DELETE_CUSTOMER_WITH_DEBT');
    }
    if (!isOwnerSession()) {
      throw new Error('OWNER_ONLY_DELETE');
    }
    if (persistenceMode === 'firebase' && firebaseUser) {
      await deleteCustomerDoc(id);
    }
    setCustomers((prev) => prev.filter((c) => c.id !== id));
  };

  const completeSale = async (
    input: CreateSaleInput
  ): Promise<{ ok: boolean; error?: string; sale?: Sale }> => {
    if (input.items.length === 0) {
      return { ok: false, error: language === 'am' ? 'የሽያጭ ቅርጫቱ ባዶ ነው።' : 'Cart is empty.' };
    }

    const round2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
    const subtotal = round2(input.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
    const discount = round2(Math.min(subtotal, Math.max(0, Number(input.discount) || 0)));
    const total = round2(Math.max(0, subtotal - discount));
    const paidAmount = round2(Math.min(total, Math.max(0, Number(input.paidAmount) || 0)));
    const debtAmount = round2(Math.max(0, total - paidAmount));

    if (debtAmount > 0 && !input.customerId) {
      return {
        ok: false,
        error:
          language === 'am'
            ? 'ለብድር ወይም ለከፊል ክፍያ ሽያጭ የተመዘገበ ደንበኛ መምረጥ ያስፈልጋል።'
            : 'A registered customer is required for credit or partial sales.',
      };
    }

    const customer = customers.find((c) => c.id === input.customerId);
    const currentYear = new Date().getFullYear();
    const maxSeq = sales.reduce((max, s) => {
      const m = s.invoiceNumber.match(/(\d+)$/);
      const num = m ? parseInt(m[1], 10) : 0;
      return num > max ? num : max;
    }, 892);
    const invoiceNumber = `INV-${currentYear}-${String(maxSeq + 1).padStart(4, '0')}`;
    const salePayload: Omit<Sale, 'id' | 'isDemoRecord'> = {
      branchId: input.branchId,
      invoiceNumber,
      customerId: input.customerId,
      customerName: customer
        ? customer.name
        : language === 'am'
        ? 'ቀጥታ ገዢ ደንበኛ'
        : 'Walk-in Customer',
      date: new Date().toISOString(),
      items: input.items,
      subtotal,
      discount,
      total,
      paidAmount,
      debtAmount,
      paymentMethod: input.paymentMethod,
      cashierName: activeUser.name,
    };

    let createdSale: Sale;
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      createdSale = await createSaleAtomic(effectiveOwnerId, salePayload);
    } else {
      createdSale = {
        ...salePayload,
        id: `sale-${Date.now()}`,
        isDemoRecord: true,
      };
    }

    const soldImeiIds = new Set(
      input.items.map((item) => item.imeiUnitId).filter((id): id is string => Boolean(id))
    );
    if (soldImeiIds.size > 0) {
      setImeiUnits((prev) =>
        prev.map((unit) =>
          soldImeiIds.has(unit.id) ? { ...unit, status: 'sold', saleId: createdSale.id } : unit
        )
      );
    }

    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.trackingType !== 'quantity') return prod;
        const qtySold = input.items
          .filter((i) => i.productId === prod.id)
          .reduce((s, i) => s + i.quantity, 0);
        if (qtySold === 0) return prod;
        return { ...prod, stockQuantity: Math.max(0, prod.stockQuantity - qtySold) };
      })
    );

    if (debtAmount > 0 && input.customerId) {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === input.customerId
            ? { ...c, outstandingDebt: round2(c.outstandingDebt + debtAmount) }
            : c
        )
      );
    }

    setSales((prev) => [createdSale, ...prev]);
    return { ok: true, sale: createdSale };
  };

  const recordCreditPayment = async (
    input: Omit<CreditPayment, 'id' | 'isDemoRecord' | 'date'>
  ): Promise<CreditPayment> => {
    const round2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
    const payload = { ...input, amount: round2(input.amount), date: new Date().toISOString() };
    let created: CreditPayment;
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      created = await createCreditPaymentAtomic(effectiveOwnerId, payload);
    } else {
      created = { ...payload, id: `cp-${Date.now()}`, isDemoRecord: true };
    }
    setCreditPayments((prev) => [created, ...prev]);
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === input.customerId
          ? { ...c, outstandingDebt: Math.max(0, round2(c.outstandingDebt - created.amount)) }
          : c
      )
    );
    return created;
  };

  const addWarrantyClaim = async (
    claim: Omit<WarrantyClaim, 'id' | 'claimNumber' | 'createdAt' | 'isDemoRecord'>
  ) => {
    const claimNumber = `WRN-2026-${String(20 + warranties.length).padStart(3, '0')}`;
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createWarrantyClaimAtomic(effectiveOwnerId, {
        ...claim,
        claimNumber,
      });
      setWarranties((prev) => [created, ...prev]);
      if (claim.imeiUnitId) {
        setImeiUnits((prev) =>
          prev.map((u) => (u.id === claim.imeiUnitId ? { ...u, status: 'warranty_return' } : u))
        );
      }
      return;
    }

    const newClaim: WarrantyClaim = {
      ...claim,
      id: `war-${Date.now()}`,
      claimNumber,
      createdAt: new Date().toISOString(),
      isDemoRecord: true,
    };
    setWarranties((prev) => [newClaim, ...prev]);
    if (claim.imeiUnitId) {
      await updateImeiStatus(claim.imeiUnitId, 'warranty_return');
    }
  };

  const updateWarrantyStatus = async (id: string, status: WarrantyStatus) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateWarrantyStatusDoc(id, status);
    }
    setWarranties((prev) => prev.map((w) => (w.id === id ? { ...w, status } : w)));
  };

  const addExpense = async (exp: Omit<Expense, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createExpenseDoc(effectiveOwnerId, exp);
      setExpenses((prev) => [created, ...prev]);
      return;
    }
    setExpenses((prev) => [{ ...exp, id: `exp-${Date.now()}`, isDemoRecord: true }, ...prev]);
  };

  const updateExpense = async (id: string, exp: Omit<Expense, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateExpenseDoc(id, exp);
    }
    setExpenses((prev) =>
      prev.map((e) => (e.id === id ? { ...exp, id, isDemoRecord: e.isDemoRecord } : e))
    );
  };

  const deleteExpense = async (id: string) => {
    if (!isOwnerSession()) {
      throw new Error('OWNER_ONLY_DELETE');
    }
    if (persistenceMode === 'firebase' && firebaseUser) {
      await deleteExpenseDoc(id);
    }
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const toggleUserActive = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      await updateStaffActiveDoc(effectiveOwnerId, id, !target.active, target.inviteCode);
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, active: !u.active } : u)));
  };

  const addUser = async (user: Omit<AppUser, 'id' | 'isDemoRecord'>): Promise<AppUser> => {
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const created = await createStaffMemberDoc(effectiveOwnerId, user, settings.shopName);
      setUsers((prev) => [...prev, created]);
      return created;
    }
    const created: AppUser = {
      ...user,
      email: user.email.trim().toLowerCase(),
      id: `user-${Date.now()}`,
      inviteCode: generateInviteCode(),
      isDemoRecord: true,
    };
    setUsers((prev) => [...prev, created]);
    return created;
  };

  const updateUser = async (id: string, user: Omit<AppUser, 'id' | 'isDemoRecord'>) => {
    const target = users.find((u) => u.id === id);
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      await updateStaffMemberDoc(
        effectiveOwnerId,
        id,
        user,
        target?.inviteCode,
        settings.shopName
      );
    }
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id
          ? {
              ...user,
              email: user.email.trim().toLowerCase(),
              id,
              inviteCode: u.inviteCode,
              isDemoRecord: u.isDemoRecord,
            }
          : u
      )
    );
  };

  const deleteUser = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      await deleteStaffMemberDoc(effectiveOwnerId, id, target?.inviteCode);
    }
    setUsers((prev) => prev.filter((u) => u.id !== id));
  };

  const ensureStaffInvite = async (staffId: string): Promise<string | null> => {
    const target = users.find((u) => u.id === staffId);
    if (!target) return null;
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      const code = await ensureStaffInviteDoc(effectiveOwnerId, target, settings.shopName);
      if (target.inviteCode !== code) {
        setUsers((prev) => prev.map((u) => (u.id === staffId ? { ...u, inviteCode: code } : u)));
      }
      return code;
    }
    const code = target.inviteCode || generateInviteCode();
    if (!target.inviteCode) {
      setUsers((prev) => prev.map((u) => (u.id === staffId ? { ...u, inviteCode: code } : u)));
    }
    return code;
  };

  const getStaffInviteUrl = (inviteCode: string): string => {
    const cleanCode = inviteCode.trim();
    if (typeof window === 'undefined') return `/?invite=${encodeURIComponent(cleanCode)}`;
    try {
      const url = new URL('/', window.location.origin);
      url.searchParams.set('invite', cleanCode);
      return url.toString();
    } catch {
      return `/?invite=${encodeURIComponent(cleanCode)}`;
    }
  };

  const clearInviteNotice = () => setInviteNotice(null);
  const clearCloudAuthError = () => setCloudAuthError(null);

  const updateSettings = async (partial: Partial<ShopSettings>) => {
    const next = { ...settings, ...partial, enforceUniqueImei: true };
    setSettings(next);
    if (persistenceMode === 'firebase' && effectiveOwnerId) {
      await saveShopSettingsDoc(effectiveOwnerId, next);
    }
  };

  const resetDemoSession = () => {
    setBranches(DEMO_BRANCHES);
    setCategories(DEMO_CATEGORIES);
    setBrands(DEMO_BRANDS);
    setProducts(DEMO_PRODUCTS);
    setImeiUnits(DEMO_IMEI_UNITS);
    setSuppliers(DEMO_SUPPLIERS);
    setPurchases(DEMO_PURCHASES);
    setCustomers(DEMO_CUSTOMERS);
    setSales(DEMO_SALES);
    setCreditPayments(DEMO_CREDIT_PAYMENTS);
    setWarranties(DEMO_WARRANTIES);
    setExpenses(DEMO_EXPENSES);
    setUsers(DEMO_USERS);
    setSettings(DEFAULT_SHOP_SETTINGS);
  };

  return (
    <ShopStoreContext.Provider
      value={{
        authReady,
        isLoadingData,
        persistenceMode,
        firebaseUser,
        language,
        setLanguage,
        currentPage,
        setCurrentPage,
        canGoBack,
        goBack,
        isAuthenticated,
        activeUser,
        loginWithGoogleAccount,
        loginAsDemoUser,
        logout,
        setupStarterCatalog,
        branches,
        addBranch,
        activeBranchId: settings.activeBranchId,
        setActiveBranchId,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        brands,
        addBrand,
        updateBrand,
        deleteBrand,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        getProductStock,
        imeiUnits,
        registerImeiUnit,
        updateImeiStatus,
        updateImeiUnit,
        deleteImeiUnit,
        isDuplicateImei,
        suppliers,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        purchases,
        addPurchase,
        customers,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        sales,
        completeSale,
        creditPayments,
        recordCreditPayment,
        warranties,
        addWarrantyClaim,
        updateWarrantyStatus,
        expenses,
        addExpense,
        updateExpense,
        deleteExpense,
        users,
        toggleUserActive,
        addUser,
        updateUser,
        deleteUser,
        ensureStaffInvite,
        getStaffInviteUrl,
        pendingInviteCode,
        inviteNotice,
        clearInviteNotice,
        cloudAuthError,
        clearCloudAuthError,
        workspaceOwnerId,
        settings,
        updateSettings,
        resetDemoSession,
        globalSearch,
        setGlobalSearch,
      }}
    >
      {children}
    </ShopStoreContext.Provider>
  );
};

export function useShopStore(): ShopStoreValue {
  const ctx = useContext(ShopStoreContext);
  if (!ctx) {
    throw new Error('useShopStore must be used within ShopStoreProvider');
  }
  return ctx;
}
