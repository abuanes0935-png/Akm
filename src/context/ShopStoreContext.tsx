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
import {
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
  initializeStarterWorkspace,
  loadShopWorkspace,
  saveShopSettingsDoc,
  syncAuthenticatedUser,
  updateImeiStatusDoc,
  updateStaffActiveDoc,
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
  brands: Brand[];
  addBrand: (brand: Omit<Brand, 'id'>) => Promise<Brand>;
  products: Product[];
  addProduct: (input: RegisterProductInput) => Promise<{ ok: boolean; error?: string; product?: Product }>;
  getProductStock: (productId: string) => number;
  imeiUnits: ImeiUnit[];
  registerImeiUnit: (input: RegisterImeiInput) => Promise<{ ok: boolean; error?: string; unit?: ImeiUnit }>;
  updateImeiStatus: (id: string, status: ImeiStatus) => Promise<void>;
  isDuplicateImei: (imei: string) => boolean;
  suppliers: Supplier[];
  addSupplier: (sup: Omit<Supplier, 'id' | 'isDemoRecord'>) => Promise<void>;
  purchases: PurchaseOrder[];
  addPurchase: (po: Omit<PurchaseOrder, 'id' | 'isDemoRecord' | 'reference'>) => Promise<void>;
  customers: Customer[];
  addCustomer: (cust: Omit<Customer, 'id' | 'isDemoRecord'>) => Promise<void>;
  sales: Sale[];
  completeSale: (input: CreateSaleInput) => Promise<{ ok: boolean; error?: string; sale?: Sale }>;
  creditPayments: CreditPayment[];
  recordCreditPayment: (input: Omit<CreditPayment, 'id' | 'isDemoRecord' | 'date'>) => Promise<void>;
  warranties: WarrantyClaim[];
  addWarrantyClaim: (
    claim: Omit<WarrantyClaim, 'id' | 'claimNumber' | 'createdAt' | 'isDemoRecord'>
  ) => Promise<void>;
  updateWarrantyStatus: (id: string, status: WarrantyStatus) => Promise<void>;
  expenses: Expense[];
  addExpense: (exp: Omit<Expense, 'id' | 'isDemoRecord'>) => Promise<void>;
  users: AppUser[];
  toggleUserActive: (id: string) => Promise<void>;
  addUser: (user: Omit<AppUser, 'id' | 'isDemoRecord'>) => Promise<void>;
  settings: ShopSettings;
  updateSettings: (partial: Partial<ShopSettings>) => Promise<void>;
  resetDemoSession: () => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
}

const ShopStoreContext = createContext<ShopStoreValue | null>(null);

export const ShopStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [persistenceMode, setPersistenceMode] = useState<'firebase' | 'demo'>('demo');

  const [language, setLanguage] = useState<Language>('en');
  const [currentPage, setCurrentPage] = useState<PageId>('login');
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

  const loadCloudWorkspace = async (user: User) => {
    setIsLoadingData(true);
    try {
      await syncAuthenticatedUser(user);
      const loaded = await loadShopWorkspace(user.uid);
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
                name: user.displayName ?? user.email?.split('@')[0] ?? 'Shop Owner',
                email: user.email ?? '',
                role: 'owner',
                branchId: loaded.branches[0]?.id ?? 'all',
                active: true,
                isDemoRecord: false,
              },
            ]
      );
      setSettings(loaded.settings ?? DEFAULT_SHOP_SETTINGS);
      setActiveUserId(loaded.staffMembers[0]?.id ?? user.uid);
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
          setFirebaseUser(user);
          if (user) {
            setPersistenceMode('firebase');
            setIsAuthenticated(true);
            setCurrentPage((prev) => (prev === 'login' ? 'dashboard' : prev));
            await loadCloudWorkspace(user);
          } else {
            setPersistenceMode('demo');
          }
        } catch (error) {
          console.error('Failed to load cloud workspace:', error);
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

  const activeUser = useMemo<AppUser>(() => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      return (
        users.find((u) => u.id === activeUserId) ?? {
          id: firebaseUser.uid,
          name: firebaseUser.displayName ?? firebaseUser.email ?? 'Shop Owner',
          email: firebaseUser.email ?? '',
          role: 'owner',
          branchId: branches[0]?.id ?? 'all',
          active: true,
          isDemoRecord: false,
        }
      );
    }
    return users.find((u) => u.id === activeUserId) ?? users[0] ?? DEMO_USERS[0];
  }, [persistenceMode, firebaseUser, users, activeUserId, branches]);

  const loginWithGoogleAccount = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      await signInWithGoogle();
      return { ok: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In failed.';
      return { ok: false, error: msg };
    }
  };

  const loginAsDemoUser = (userId: string, branchId?: string) => {
    setPersistenceMode('demo');
    resetDemoSession();
    setActiveUserId(userId);
    if (branchId) {
      setSettings((prev) => ({ ...prev, activeBranchId: branchId }));
    }
    setIsAuthenticated(true);
    setCurrentPage('dashboard');
  };

  const logout = async () => {
    if (firebaseUser) {
      await logOutFirebase();
    }
    setIsAuthenticated(false);
    setCurrentPage('login');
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
      return imeiUnits.filter((u) => u.productId === productId && u.status === 'in_stock').length;
    }
    return prod.stockQuantity;
  };

  const isDuplicateImei = (imei: string): boolean => {
    const trimmed = imei.trim();
    if (!trimmed) return false;
    return imeiUnits.some((u) => u.imei1 === trimmed || u.imei2 === trimmed);
  };

  const registerImeiUnit = async (
    input: RegisterImeiInput
  ): Promise<{ ok: boolean; error?: string; unit?: ImeiUnit }> => {
    const imei1 = input.imei1.trim();
    const imei2 = input.imei2?.trim() || undefined;

    if (!isValidImei(imei1)) {
      return { ok: false, error: 'invalidFormatError' };
    }
    if (imei2 && !isValidImei(imei2)) {
      return { ok: false, error: 'invalidFormatError' };
    }
    if (imei2 && imei1 === imei2) {
      return { ok: false, error: 'sameSimError' };
    }
    if (settings.enforceUniqueImei && (isDuplicateImei(imei1) || (imei2 && isDuplicateImei(imei2)))) {
      return { ok: false, error: 'duplicateError' };
    }

    if (persistenceMode === 'firebase' && firebaseUser) {
      try {
        const created = await createImeiUnitAtomic(
          firebaseUser.uid,
          { ...input, imei1, imei2 },
          settings.enforceUniqueImei
        );
        setImeiUnits((prev) => [created, ...prev]);
        return { ok: true, unit: created };
      } catch (error) {
        if (error instanceof Error && error.message === 'DUPLICATE_IMEI') {
          return { ok: false, error: 'duplicateError' };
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

  const addBranch = async (branch: Omit<Branch, 'id'>): Promise<Branch> => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createBranchDoc(firebaseUser.uid, branch);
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
      return { ok: false, error: 'Product name and SKU are required.' };
    }
    if (products.some((p) => p.sku.toLowerCase() === input.sku.trim().toLowerCase())) {
      return { ok: false, error: 'A product with this SKU already exists in the catalog.' };
    }
    if (!input.branchId || !input.brandId || !input.categoryId) {
      return { ok: false, error: 'Branch, Brand, and Category are required.' };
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

    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createProductDoc(firebaseUser.uid, payload);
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

  const addCategory = async (cat: Omit<Category, 'id'>): Promise<Category> => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createCategoryDoc(firebaseUser.uid, cat);
      setCategories((prev) => [...prev, created]);
      return created;
    }
    const created: Category = { ...cat, id: `cat-${Date.now()}` };
    setCategories((prev) => [...prev, created]);
    return created;
  };

  const addBrand = async (brand: Omit<Brand, 'id'>): Promise<Brand> => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createBrandDoc(firebaseUser.uid, brand);
      setBrands((prev) => [...prev, created]);
      return created;
    }
    const created: Brand = { ...brand, id: `brand-${Date.now()}` };
    setBrands((prev) => [...prev, created]);
    return created;
  };

  const addSupplier = async (sup: Omit<Supplier, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createSupplierDoc(firebaseUser.uid, sup);
      setSuppliers((prev) => [created, ...prev]);
      return;
    }
    setSuppliers((prev) => [{ ...sup, id: `sup-${Date.now()}`, isDemoRecord: true }, ...prev]);
  };

  const addPurchase = async (po: Omit<PurchaseOrder, 'id' | 'isDemoRecord' | 'reference'>) => {
    const nextRef = `PO-2026-${String(purchases.length + 143).padStart(4, '0')}`;
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createPurchaseAtomic(firebaseUser.uid, { ...po, reference: nextRef });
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
        const matched = po.items.find((i) => i.productId === prod.id);
        if (matched && prod.trackingType === 'quantity') {
          return {
            ...prod,
            stockQuantity: prod.stockQuantity + matched.quantity,
            purchasePrice: matched.unitCost,
          };
        }
        return prod;
      })
    );
  };

  const addCustomer = async (cust: Omit<Customer, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createCustomerDoc(firebaseUser.uid, cust);
      setCustomers((prev) => [created, ...prev]);
      return;
    }
    setCustomers((prev) => [{ ...cust, id: `cust-${Date.now()}`, isDemoRecord: true }, ...prev]);
  };

  const completeSale = async (
    input: CreateSaleInput
  ): Promise<{ ok: boolean; error?: string; sale?: Sale }> => {
    if (input.items.length === 0) {
      return { ok: false, error: 'Cart is empty.' };
    }

    const subtotal = input.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const total = Math.max(0, subtotal - input.discount);
    const paidAmount = Math.min(total, Math.max(0, input.paidAmount));
    const debtAmount = Math.max(0, total - paidAmount);

    if (debtAmount > 0 && !input.customerId) {
      return { ok: false, error: 'A registered customer is required for credit or partial sales.' };
    }

    const customer = customers.find((c) => c.id === input.customerId);
    const invoiceNumber = `INV-2026-${String(893 + sales.length).padStart(4, '0')}`;
    const salePayload: Omit<Sale, 'id' | 'isDemoRecord'> = {
      branchId: input.branchId,
      invoiceNumber,
      customerId: input.customerId,
      customerName: customer ? customer.name : 'Walk-in Customer',
      date: new Date().toISOString(),
      items: input.items,
      subtotal,
      discount: input.discount,
      total,
      paidAmount,
      debtAmount,
      paymentMethod: input.paymentMethod,
      cashierName: activeUser.name,
    };

    let createdSale: Sale;
    if (persistenceMode === 'firebase' && firebaseUser) {
      createdSale = await createSaleAtomic(firebaseUser.uid, salePayload);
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
          c.id === input.customerId ? { ...c, outstandingDebt: c.outstandingDebt + debtAmount } : c
        )
      );
    }

    setSales((prev) => [createdSale, ...prev]);
    return { ok: true, sale: createdSale };
  };

  const recordCreditPayment = async (
    input: Omit<CreditPayment, 'id' | 'isDemoRecord' | 'date'>
  ) => {
    const payload = { ...input, date: new Date().toISOString() };
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createCreditPaymentAtomic(firebaseUser.uid, payload);
      setCreditPayments((prev) => [created, ...prev]);
    } else {
      setCreditPayments((prev) => [
        { ...payload, id: `cp-${Date.now()}`, isDemoRecord: true },
        ...prev,
      ]);
    }

    setCustomers((prev) =>
      prev.map((c) =>
        c.id === input.customerId
          ? { ...c, outstandingDebt: Math.max(0, c.outstandingDebt - input.amount) }
          : c
      )
    );
  };

  const addWarrantyClaim = async (
    claim: Omit<WarrantyClaim, 'id' | 'claimNumber' | 'createdAt' | 'isDemoRecord'>
  ) => {
    const claimNumber = `WRN-2026-${String(20 + warranties.length).padStart(3, '0')}`;
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createWarrantyClaimAtomic(firebaseUser.uid, {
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
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createExpenseDoc(firebaseUser.uid, exp);
      setExpenses((prev) => [created, ...prev]);
      return;
    }
    setExpenses((prev) => [{ ...exp, id: `exp-${Date.now()}`, isDemoRecord: true }, ...prev]);
  };

  const toggleUserActive = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    if (persistenceMode === 'firebase' && firebaseUser) {
      await updateStaffActiveDoc(id, !target.active);
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, active: !u.active } : u)));
  };

  const addUser = async (user: Omit<AppUser, 'id' | 'isDemoRecord'>) => {
    if (persistenceMode === 'firebase' && firebaseUser) {
      const created = await createStaffMemberDoc(firebaseUser.uid, user);
      setUsers((prev) => [...prev, created]);
      return;
    }
    setUsers((prev) => [...prev, { ...user, id: `user-${Date.now()}`, isDemoRecord: true }]);
  };

  const updateSettings = async (partial: Partial<ShopSettings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    if (persistenceMode === 'firebase' && firebaseUser) {
      await saveShopSettingsDoc(firebaseUser.uid, next);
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
        brands,
        addBrand,
        products,
        addProduct,
        getProductStock,
        imeiUnits,
        registerImeiUnit,
        updateImeiStatus,
        isDuplicateImei,
        suppliers,
        addSupplier,
        purchases,
        addPurchase,
        customers,
        addCustomer,
        sales,
        completeSale,
        creditPayments,
        recordCreditPayment,
        warranties,
        addWarrantyClaim,
        updateWarrantyStatus,
        expenses,
        addExpense,
        users,
        toggleUserActive,
        addUser,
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
