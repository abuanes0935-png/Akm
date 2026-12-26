import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './client';
import { handleFirestoreError, OperationType } from './errors';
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
  Product,
  PurchaseOrder,
  Sale,
  ShopSettings,
  Supplier,
  UserRole,
  WarrantyClaim,
  WarrantyStatus,
} from '../../types/shop';

const sanitizeId = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

export const generateInviteCode = (): string => {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let token = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      token += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 12; i += 1) {
      token += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `inv-${token}`;
};

const clampStr = (val: string | undefined, max: number, fallback = ''): string =>
  (val ?? fallback).trim().slice(0, max);

const toIso = (val: unknown): string => {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
};

const roundMoney = (val: number): number => {
  const safe = Number(val);
  if (!Number.isFinite(safe)) return 0;
  return Math.round(safe * 100) / 100;
};

const stripUndefined = <T extends Record<string, unknown>>(obj: T): Partial<T> => {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as Partial<T>;
};

export interface LoadedShopWorkspace {
  branches: Branch[];
  categories: Category[];
  brands: Brand[];
  products: Product[];
  imeiUnits: ImeiUnit[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  customers: Customer[];
  sales: Sale[];
  creditPayments: CreditPayment[];
  warranties: WarrantyClaim[];
  expenses: Expense[];
  staffMembers: AppUser[];
  settings: ShopSettings | null;
}

export function resolveUserEmail(user: User, fallbackEmail?: string): string {
  const candidates = [
    user.email,
    ...(user.providerData?.map((p) => p?.email) ?? []),
    fallbackEmail,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim().toLowerCase();
    }
  }
  return '';
}

export async function syncAuthenticatedUser(user: User, fallbackEmail?: string): Promise<void> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/profile`;
  const userRef = doc(db, 'users', user.uid);
  const resolvedEmail = resolveUserEmail(user, fallbackEmail);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: clampStr(user.displayName ?? resolvedEmail.split('@')[0], 100, 'Shop Owner'),
        role: 'owner',
        activeBranchId: 'all',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }

  if (!resolvedEmail) {
    return;
  }

  try {
    const privateRef = doc(db, 'users', user.uid, 'private', 'profile');
    await setDoc(
      privateRef,
      {
        ownerId: user.uid,
        email: clampStr(resolvedEmail, 200),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export interface WorkspaceResolution {
  workspaceOwnerId: string;
  isStaffMember: boolean;
  memberProfile?: {
    id: string;
    staffId: string;
    name: string;
    email: string;
    role: UserRole;
    branchId: string;
    active: boolean;
  };
}

export async function resolveWorkspaceAccess(user: User): Promise<WorkspaceResolution> {
  try {
    const memberSnap = await getDoc(doc(db, 'workspace_members', user.uid));
    if (memberSnap.exists()) {
      const data = memberSnap.data() as {
        ownerId: string;
        staffId: string;
        name: string;
        email: string;
        role: UserRole;
        branchId: string;
        active: boolean;
      };
      if (data.active && data.ownerId) {
        return {
          workspaceOwnerId: data.ownerId,
          isStaffMember: true,
          memberProfile: {
            id: data.staffId,
            staffId: data.staffId,
            name: data.name,
            email: data.email,
            role: data.role,
            branchId: data.branchId,
            active: data.active,
          },
        };
      }
    }
  } catch (error) {
    console.warn('Could not read workspace membership, falling back to personal workspace:', error);
  }
  return {
    workspaceOwnerId: user.uid,
    isStaffMember: false,
  };
}

export async function claimStaffInvite(
  user: User,
  rawInviteCode: string
): Promise<{
  ok: boolean;
  errorCode?: 'invalid' | 'not_found' | 'inactive' | 'email_mismatch' | 'failed';
  expectedEmail?: string;
  shopName?: string;
}> {
  const inviteCode = rawInviteCode.trim();
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(inviteCode)) {
    return { ok: false, errorCode: 'invalid' };
  }
  try {
    const inviteSnap = await getDoc(doc(db, 'staff_invites', inviteCode));
    if (!inviteSnap.exists()) {
      return { ok: false, errorCode: 'not_found' };
    }
    const invite = inviteSnap.data() as {
      ownerId: string;
      staffId: string;
      staffName: string;
      staffEmail: string;
      role: UserRole;
      branchId: string;
      shopName: string;
      active: boolean;
    };
    if (!invite.active) {
      return { ok: false, errorCode: 'inactive', shopName: invite.shopName };
    }
    const userEmail = resolveUserEmail(user);
    const expectedEmail = (invite.staffEmail ?? '').trim().toLowerCase();
    if (!userEmail || userEmail !== expectedEmail) {
      return {
        ok: false,
        errorCode: 'email_mismatch',
        expectedEmail,
        shopName: invite.shopName,
      };
    }
    if (invite.ownerId === user.uid) {
      return { ok: true, shopName: invite.shopName };
    }

    await setDoc(doc(db, 'workspace_members', user.uid), {
      ownerId: invite.ownerId,
      memberUid: user.uid,
      staffId: invite.staffId,
      inviteCode,
      name: clampStr(user.displayName ?? invite.staffName, 120, invite.staffName),
      email: userEmail,
      role: invite.role,
      branchId: invite.branchId,
      active: true,
      joinedAt: serverTimestamp(),
    });
    return { ok: true, shopName: invite.shopName };
  } catch (error) {
    console.error('Failed to claim staff invite:', error);
    return { ok: false, errorCode: 'failed' };
  }
}

async function fetchScopedCollection<T>(
  collectionName: string,
  uid: string,
  maxDocs = 150
): Promise<(T & { id: string })[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('ownerId', '==', uid),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function loadShopWorkspace(uid: string): Promise<LoadedShopWorkspace> {
  const [
    branchesRaw,
    categoriesRaw,
    brandsRaw,
    productsRaw,
    imeiRaw,
    suppliersRaw,
    purchasesRaw,
    customersRaw,
    salesRaw,
    creditPaymentsRaw,
    warrantiesRaw,
    expensesRaw,
    staffRaw,
    settingsRaw,
  ] = await Promise.all([
    fetchScopedCollection<Branch & { createdAt?: unknown }>('branches', uid, 50),
    fetchScopedCollection<Category & { createdAt?: unknown }>('categories', uid, 50),
    fetchScopedCollection<Brand & { createdAt?: unknown }>('brands', uid, 50),
    fetchScopedCollection<Product & { createdAt?: unknown }>('products', uid, 200),
    fetchScopedCollection<ImeiUnit & { addedAt?: unknown }>('imei_units', uid, 300),
    fetchScopedCollection<Supplier & { createdAt?: unknown }>('suppliers', uid, 100),
    fetchScopedCollection<PurchaseOrder & { createdAt?: unknown }>('purchases', uid, 100),
    fetchScopedCollection<Customer & { createdAt?: unknown }>('customers', uid, 150),
    fetchScopedCollection<Sale & { createdAt?: unknown }>('sales', uid, 150),
    fetchScopedCollection<CreditPayment & { createdAt?: unknown }>('credit_payments', uid, 150),
    fetchScopedCollection<WarrantyClaim & { createdAt?: unknown }>('warranties', uid, 100),
    fetchScopedCollection<Expense & { createdAt?: unknown }>('expenses', uid, 150),
    fetchScopedCollection<AppUser & { createdAt?: unknown }>('staff_members', uid, 50),
    fetchScopedCollection<ShopSettings & { updatedAt?: unknown }>('shop_settings', uid, 1),
  ]);

  return {
    branches: branchesRaw,
    categories: categoriesRaw,
    brands: brandsRaw,
    products: productsRaw.map((p) => ({
      ...p,
      createdAt: toIso(p.createdAt),
      isDemoRecord: false,
    })),
    imeiUnits: imeiRaw.map((u) => ({
      ...u,
      addedAt: toIso(u.addedAt),
      isDemoRecord: false,
    })),
    suppliers: suppliersRaw.map((s) => ({ ...s, isDemoRecord: false })),
    purchases: purchasesRaw.map((p) => ({ ...p, isDemoRecord: false })),
    customers: customersRaw.map((c) => ({ ...c, isDemoRecord: false })),
    sales: salesRaw
      .map((s) => ({ ...s, isDemoRecord: false }))
      .sort((a, b) => (a.date < b.date ? 1 : -1)),
    creditPayments: creditPaymentsRaw
      .map((p) => ({ ...p, isDemoRecord: false }))
      .sort((a, b) => (a.date < b.date ? 1 : -1)),
    warranties: warrantiesRaw.map((w) => ({
      ...w,
      createdAt: toIso(w.createdAt),
      isDemoRecord: false,
    })),
    expenses: expensesRaw
      .map((e) => ({ ...e, isDemoRecord: false }))
      .sort((a, b) => (a.date < b.date ? 1 : -1)),
    staffMembers: staffRaw.map((u) => ({ ...u, isDemoRecord: false })),
    settings: settingsRaw[0] ?? null,
  };
}

export async function initializeStarterWorkspace(
  uid: string,
  userEmail: string,
  userName: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const branchId = `branch-main-${uid.slice(0, 6)}`;
    batch.set(doc(db, 'branches', branchId), {
      ownerId: uid,
      name: 'Main Storefront',
      code: 'MAIN-01',
      city: 'Addis Ababa',
      address: 'Bole Medhanialem',
      isPrimary: true,
      createdAt: serverTimestamp(),
    });

    const suffix = uid.slice(0, 6);
    const starterCats = [
      {
        id: `cat-smartphones-${suffix}`,
        nameEn: 'Smartphones',
        nameAm: 'ስማርትፎኖች',
        trackingType: 'imei',
        description: 'IMEI-tracked smartphones (Single & Dual-SIM)',
      },
      {
        id: `cat-chargers-${suffix}`,
        nameEn: 'Chargers & Cables',
        nameAm: 'ቻርጀር እና ገመድ',
        trackingType: 'quantity',
        description: 'Fast wall chargers and USB cables',
      },
      {
        id: `cat-powerbanks-${suffix}`,
        nameEn: 'Powerbanks',
        nameAm: 'ፓወርባንክ',
        trackingType: 'quantity',
        description: 'Portable powerbanks',
      },
      {
        id: `cat-screens-${suffix}`,
        nameEn: 'Screens & Glass',
        nameAm: 'ስክሪን እና መከላከያ',
        trackingType: 'quantity',
        description: 'Replacement screens and tempered glass',
      },
      {
        id: `cat-flash-${suffix}`,
        nameEn: 'Flash Drives & Memory',
        nameAm: 'ፍላሽ እና ሚሞሪ',
        trackingType: 'quantity',
        description: 'USB/OTG flash drives and memory cards',
      },
      {
        id: `cat-batteries-${suffix}`,
        nameEn: 'Phone Batteries',
        nameAm: 'የስልክ ባትሪ',
        trackingType: 'quantity',
        description: 'Replacement smartphone batteries',
      },
      {
        id: `cat-electronics-${suffix}`,
        nameEn: 'Electronics',
        nameAm: 'ኤሌክትሮኒክስ',
        trackingType: 'quantity',
        description: 'General electronics, gadgets, and accessories',
      },
    ];
    starterCats.forEach((cat) => {
      batch.set(doc(db, 'categories', cat.id), {
        ownerId: uid,
        nameEn: cat.nameEn,
        nameAm: cat.nameAm,
        trackingType: cat.trackingType,
        description: cat.description,
        createdAt: serverTimestamp(),
      });
    });

    const brandSamsungId = `brand-samsung-${uid.slice(0, 6)}`;
    const brandAppleId = `brand-apple-${uid.slice(0, 6)}`;
    batch.set(doc(db, 'brands', brandSamsungId), {
      ownerId: uid,
      name: 'Samsung',
      country: 'South Korea',
      supportNote: 'Samsung Care East Africa',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'brands', brandAppleId), {
      ownerId: uid,
      name: 'Apple',
      country: 'USA',
      supportNote: '1-Year Apple Limited Warranty',
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'staff_members', `staff-owner-${uid.slice(0, 6)}`), {
      ownerId: uid,
      name: clampStr(userName, 120, 'Shop Owner'),
      email: clampStr(userEmail, 180, 'owner@shop.et'),
      role: 'owner',
      branchId,
      active: true,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'shop_settings', `settings-${uid}`), {
      ownerId: uid,
      shopName: 'ab mobil.com',
      tinNumber: '',
      phone: '',
      currency: 'ETB',
      defaultTaxRate: 15,
      allowNegativeAccessoryStock: false,
      enforceUniqueImei: true,
      activeBranchId: 'all',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'starter-workspace');
  }
}

export async function createBranchDoc(
  uid: string,
  branch: Omit<Branch, 'id'>
): Promise<Branch> {
  const id = sanitizeId('branch');
  try {
    await setDoc(doc(db, 'branches', id), {
      ownerId: uid,
      name: clampStr(branch.name, 120),
      code: clampStr(branch.code, 32),
      city: clampStr(branch.city, 80),
      address: clampStr(branch.address, 200),
      isPrimary: Boolean(branch.isPrimary),
      createdAt: serverTimestamp(),
    });
    return { ...branch, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `branches/${id}`);
  }
}

export async function createCategoryDoc(
  uid: string,
  cat: Omit<Category, 'id'>
): Promise<Category> {
  const id = sanitizeId('cat');
  try {
    await setDoc(doc(db, 'categories', id), {
      ownerId: uid,
      nameEn: clampStr(cat.nameEn, 80),
      nameAm: clampStr(cat.nameAm, 80, cat.nameEn),
      trackingType: cat.trackingType,
      description: clampStr(cat.description, 240),
      createdAt: serverTimestamp(),
    });
    return { ...cat, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `categories/${id}`);
  }
}

export async function createBrandDoc(uid: string, brand: Omit<Brand, 'id'>): Promise<Brand> {
  const id = sanitizeId('brand');
  try {
    await setDoc(doc(db, 'brands', id), {
      ownerId: uid,
      name: clampStr(brand.name, 80),
      country: clampStr(brand.country, 80),
      supportNote: clampStr(brand.supportNote, 200),
      createdAt: serverTimestamp(),
    });
    return { ...brand, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${id}`);
  }
}

export async function createProductDoc(
  uid: string,
  product: Omit<Product, 'id' | 'createdAt' | 'isDemoRecord'>
): Promise<Product> {
  const id = sanitizeId('prod');
  try {
    await setDoc(doc(db, 'products', id), {
      ownerId: uid,
      branchId: product.branchId,
      name: clampStr(product.name, 160),
      sku: clampStr(product.sku, 64),
      brandId: product.brandId,
      categoryId: product.categoryId,
      model: clampStr(product.model, 80, '-'),
      color: clampStr(product.color, 60, '-'),
      ram: clampStr(product.ram, 32, '-'),
      storage: clampStr(product.storage, 32, '-'),
      purchasePrice: Math.max(0, Number(product.purchasePrice) || 0),
      sellingPrice: Math.max(0, Number(product.sellingPrice) || 0),
      barcode: clampStr(product.barcode, 64),
      imageUrl: clampStr(product.imageUrl, 400),
      trackingType: product.trackingType,
      stockQuantity: Math.max(0, Number(product.stockQuantity) || 0),
      lowStockThreshold: Math.max(1, Number(product.lowStockThreshold) || 2),
      dualSim: Boolean(product.dualSim),
      createdAt: serverTimestamp(),
    });
    return {
      ...product,
      id,
      createdAt: new Date().toISOString(),
      isDemoRecord: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${id}`);
  }
}

export async function createImeiUnitAtomic(
  uid: string,
  input: {
    productId: string;
    branchId: string;
    imei1: string;
    imei2?: string;
    condition: ImeiUnit['condition'];
    costPrice: number;
    notes?: string;
  }
): Promise<ImeiUnit> {
  const imei1 = input.imei1.trim().replace(/\D/g, '');
  const imei2 = input.imei2?.trim().replace(/\D/g, '') || '';
  if (!/^[0-9]{15}$/.test(imei1) || (imei2 && !/^[0-9]{15}$/.test(imei2))) {
    throw new Error('INVALID_IMEI_FORMAT');
  }
  if (imei2 && imei1 === imei2) {
    throw new Error('DUPLICATE_IMEI');
  }

  // Also check legacy imei_units documents that may predate imei_locks
  const candidateImeis = imei2 ? [imei1, imei2] : [imei1];
  try {
    const legacyChecks = await Promise.all([
      getDocs(
        query(
          collection(db, 'imei_units'),
          where('ownerId', '==', uid),
          where('imei1', 'in', candidateImeis),
          limit(1)
        )
      ),
      getDocs(
        query(
          collection(db, 'imei_units'),
          where('ownerId', '==', uid),
          where('imei2', 'in', candidateImeis),
          limit(1)
        )
      ),
    ]);
    if (legacyChecks.some((snap) => !snap.empty)) {
      throw new Error('DUPLICATE_IMEI');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_IMEI') {
      throw error;
    }
    const errCode = (error as { code?: string } | null)?.code ?? '';
    const errMsg = error instanceof Error ? error.message.toLowerCase() : '';
    if (errCode === 'failed-precondition' || errMsg.includes('index')) {
      try {
        const allUnitsSnap = await getDocs(
          query(collection(db, 'imei_units'), where('ownerId', '==', uid), limit(500))
        );
        const hasDuplicate = allUnitsSnap.docs.some((d) => {
          const data = d.data() as { imei1?: string; imei2?: string };
          return (
            (data.imei1 && candidateImeis.includes(String(data.imei1).replace(/\D/g, ''))) ||
            (data.imei2 && candidateImeis.includes(String(data.imei2).replace(/\D/g, '')))
          );
        });
        if (hasDuplicate) {
          throw new Error('DUPLICATE_IMEI');
        }
      } catch (fallbackErr) {
        if (fallbackErr instanceof Error && fallbackErr.message === 'DUPLICATE_IMEI') {
          throw fallbackErr;
        }
        handleFirestoreError(fallbackErr, OperationType.LIST, 'imei_units');
      }
    } else {
      handleFirestoreError(error, OperationType.LIST, 'imei_units');
    }
  }

  const unitId = sanitizeId('imei');
  const lock1Ref = doc(db, 'imei_locks', `${uid}_${imei1}`);
  const lock2Ref = imei2 ? doc(db, 'imei_locks', `${uid}_${imei2}`) : null;
  const unitRef = doc(db, 'imei_units', unitId);

  try {
    await runTransaction(db, async (tx) => {
      const snap1 = await tx.get(lock1Ref);
      if (snap1.exists()) {
        throw new Error('DUPLICATE_IMEI');
      }
      if (lock2Ref) {
        const snap2 = await tx.get(lock2Ref);
        if (snap2.exists()) {
          throw new Error('DUPLICATE_IMEI');
        }
      }

      const unitPayload: Record<string, unknown> = {
        ownerId: uid,
        productId: input.productId,
        branchId: input.branchId,
        imei1,
        condition: input.condition,
        status: 'in_stock',
        costPrice: Math.max(0, roundMoney(input.costPrice)),
        addedAt: serverTimestamp(),
      };
      if (imei2) unitPayload.imei2 = imei2;
      if (input.notes?.trim()) unitPayload.notes = clampStr(input.notes, 300);

      tx.set(unitRef, unitPayload);
      tx.set(lock1Ref, {
        ownerId: uid,
        imei: imei1,
        unitId,
        createdAt: serverTimestamp(),
      });
      if (lock2Ref && imei2) {
        tx.set(lock2Ref, {
          ownerId: uid,
          imei: imei2,
          unitId,
          createdAt: serverTimestamp(),
        });
      }
    });

    return {
      id: unitId,
      productId: input.productId,
      branchId: input.branchId,
      imei1,
      imei2: imei2 || undefined,
      condition: input.condition,
      status: 'in_stock',
      costPrice: Math.max(0, roundMoney(input.costPrice)),
      notes: input.notes?.trim() || undefined,
      addedAt: new Date().toISOString(),
      isDemoRecord: false,
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_IMEI') {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `imei_units/${unitId}`);
  }
}

export async function updateImeiStatusDoc(unitId: string, status: ImeiStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'imei_units', unitId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `imei_units/${unitId}`);
  }
}

export async function createSupplierDoc(
  uid: string,
  sup: Omit<Supplier, 'id' | 'isDemoRecord'>
): Promise<Supplier> {
  const id = sanitizeId('sup');
  try {
    await setDoc(doc(db, 'suppliers', id), {
      ownerId: uid,
      name: clampStr(sup.name, 140),
      contactPerson: clampStr(sup.contactPerson, 100),
      phone: clampStr(sup.phone, 40),
      email: clampStr(sup.email, 160),
      city: clampStr(sup.city, 80),
      balancePayable: Math.max(0, Number(sup.balancePayable) || 0),
      createdAt: serverTimestamp(),
    });
    return { ...sup, id, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `suppliers/${id}`);
  }
}

export async function createPurchaseAtomic(
  uid: string,
  po: Omit<PurchaseOrder, 'id' | 'isDemoRecord'>
): Promise<PurchaseOrder> {
  const id = sanitizeId('po');
  try {
    await runTransaction(db, async (tx) => {
      // Read phase first (Firestore transactions require all reads before any writes)
      const supplierRef = doc(db, 'suppliers', po.supplierId);
      const supplierSnap = po.paymentStatus === 'unpaid' ? await tx.get(supplierRef) : null;

      const qtyAdds = new Map<string, { quantity: number; unitCost: number }>();
      for (const item of po.items) {
        const prev = qtyAdds.get(item.productId);
        qtyAdds.set(item.productId, {
          quantity: (prev?.quantity ?? 0) + item.quantity,
          unitCost: item.unitCost,
        });
      }

      const productUpdates = new Map<string, { stockQuantity: number; purchasePrice: number }>();
      for (const [productId, delta] of qtyAdds.entries()) {
        const prodSnap = await tx.get(doc(db, 'products', productId));
        if (prodSnap.exists()) {
          const data = prodSnap.data() as Product;
          if (data.trackingType === 'quantity') {
            productUpdates.set(productId, {
              stockQuantity: (data.stockQuantity || 0) + delta.quantity,
              purchasePrice: delta.unitCost,
            });
          }
        }
      }

      const safeTotalCost = Math.max(0, roundMoney(po.totalCost));
      const cleanItems = po.items.map((item) =>
        stripUndefined({
          productId: item.productId,
          productName: clampStr(item.productName, 160),
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
          unitCost: Math.max(0, roundMoney(item.unitCost)),
        })
      );

      // Write phase
      for (const [productId, next] of productUpdates.entries()) {
        tx.update(doc(db, 'products', productId), next);
      }

      if (po.paymentStatus === 'unpaid' && supplierSnap?.exists() && safeTotalCost > 0) {
        const currentPayable = (supplierSnap.data() as Supplier).balancePayable || 0;
        tx.update(supplierRef, {
          balancePayable: roundMoney(currentPayable + safeTotalCost),
        });
      }

      tx.set(doc(db, 'purchases', id), {
        ownerId: uid,
        branchId: po.branchId,
        reference: clampStr(po.reference, 64),
        supplierId: po.supplierId,
        date: po.date,
        items: cleanItems,
        totalCost: safeTotalCost,
        paymentStatus: po.paymentStatus,
        createdAt: serverTimestamp(),
      });
    });
    return { ...po, id, totalCost: Math.max(0, roundMoney(po.totalCost)), isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `purchases/${id}`);
  }
}

export async function createCustomerDoc(
  uid: string,
  cust: Omit<Customer, 'id' | 'isDemoRecord'>
): Promise<Customer> {
  const id = sanitizeId('cust');
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      branchId: cust.branchId,
      name: clampStr(cust.name, 140),
      phone: clampStr(cust.phone, 40),
      address: clampStr(cust.address, 200),
      creditLimit: Math.max(0, Number(cust.creditLimit) || 0),
      outstandingDebt: Math.max(0, Number(cust.outstandingDebt) || 0),
      createdAt: serverTimestamp(),
    };
    if (cust.email?.trim()) payload.email = clampStr(cust.email, 160);
    if (cust.notes?.trim()) payload.notes = clampStr(cust.notes, 300);

    await setDoc(doc(db, 'customers', id), payload);
    return { ...cust, id, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customers/${id}`);
  }
}

export async function createSaleAtomic(
  uid: string,
  sale: Omit<Sale, 'id' | 'isDemoRecord'>
): Promise<Sale> {
  const saleId = sanitizeId('sale');
  try {
    await runTransaction(db, async (tx) => {
      // Read phase first (Firestore transactions require all reads before writes)
      const customerSnap = sale.customerId
        ? await tx.get(doc(db, 'customers', sale.customerId))
        : null;

      const qtyDeductions = new Map<string, number>();
      for (const item of sale.items) {
        if (item.trackingType === 'quantity') {
          qtyDeductions.set(
            item.productId,
            (qtyDeductions.get(item.productId) ?? 0) + item.quantity
          );
        }
      }

      const productSnapshots = new Map<string, number>();
      for (const [productId, qty] of qtyDeductions.entries()) {
        const pSnap = await tx.get(doc(db, 'products', productId));
        if (pSnap.exists()) {
          const current = (pSnap.data() as Product).stockQuantity || 0;
          productSnapshots.set(productId, Math.max(0, current - qty));
        }
      }

      const imeiUnitIds = Array.from(
        new Set(sale.items.map((item) => item.imeiUnitId).filter((id): id is string => Boolean(id)))
      );
      for (const unitId of imeiUnitIds) {
        const unitSnap = await tx.get(doc(db, 'imei_units', unitId));
        if (!unitSnap.exists() || (unitSnap.data() as ImeiUnit).status !== 'in_stock') {
          throw new Error('Selected IMEI unit is no longer available in stock.');
        }
      }

      // Write phase
      for (const unitId of imeiUnitIds) {
        tx.update(doc(db, 'imei_units', unitId), {
          status: 'sold',
          saleId,
        });
      }

      for (const [productId, nextQty] of productSnapshots.entries()) {
        tx.update(doc(db, 'products', productId), {
          stockQuantity: nextQty,
        });
      }

      if (sale.debtAmount > 0 && sale.customerId) {
        if (!customerSnap?.exists()) {
          throw new Error('CUSTOMER_NOT_FOUND');
        }
        const currentDebt = (customerSnap.data() as Customer).outstandingDebt || 0;
        tx.update(doc(db, 'customers', sale.customerId), {
          outstandingDebt: Math.max(0, roundMoney(currentDebt + sale.debtAmount)),
        });
      }

      // Firestore rejects undefined values inside array element objects (e.g. Single-SIM imei2)
      const cleanItems = sale.items.map((item) =>
        stripUndefined({
          productId: item.productId,
          productName: clampStr(item.productName, 160),
          trackingType: item.trackingType,
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
          unitPrice: Math.max(0, roundMoney(item.unitPrice)),
          costPrice: Math.max(0, roundMoney(item.costPrice)),
          imeiUnitId: item.imeiUnitId || undefined,
          imei1: item.imei1 || undefined,
          imei2: item.imei2 || undefined,
        })
      );

      const safeSubtotal = Math.max(0, roundMoney(sale.subtotal));
      const safeDiscount = Math.min(safeSubtotal, Math.max(0, roundMoney(sale.discount)));
      const safeTotal = Math.max(0, roundMoney(safeSubtotal - safeDiscount));
      const safePaid = Math.min(safeTotal, Math.max(0, roundMoney(sale.paidAmount)));
      const safeDebt = Math.max(0, roundMoney(safeTotal - safePaid));

      const salePayload: Record<string, unknown> = {
        ownerId: uid,
        branchId: sale.branchId,
        invoiceNumber: clampStr(sale.invoiceNumber, 64),
        customerName: clampStr(sale.customerName, 140),
        date: sale.date,
        items: cleanItems,
        subtotal: safeSubtotal,
        discount: safeDiscount,
        total: safeTotal,
        paidAmount: safePaid,
        debtAmount: safeDebt,
        paymentMethod: sale.paymentMethod,
        cashierName: clampStr(sale.cashierName, 100),
        createdAt: serverTimestamp(),
      };
      if (sale.customerId) salePayload.customerId = sale.customerId;

      tx.set(doc(db, 'sales', saleId), salePayload);
    });

    const finalSubtotal = Math.max(0, roundMoney(sale.subtotal));
    const finalDiscount = Math.min(finalSubtotal, Math.max(0, roundMoney(sale.discount)));
    const finalTotal = Math.max(0, roundMoney(finalSubtotal - finalDiscount));
    const finalPaid = Math.min(finalTotal, Math.max(0, roundMoney(sale.paidAmount)));
    const finalDebt = Math.max(0, roundMoney(finalTotal - finalPaid));

    return {
      ...sale,
      id: saleId,
      subtotal: finalSubtotal,
      discount: finalDiscount,
      total: finalTotal,
      paidAmount: finalPaid,
      debtAmount: finalDebt,
      isDemoRecord: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sales/${saleId}`);
  }
}

export async function createCreditPaymentAtomic(
  uid: string,
  payment: Omit<CreditPayment, 'id' | 'isDemoRecord'>
): Promise<CreditPayment> {
  const id = sanitizeId('cp');
  const safeAmount = roundMoney(payment.amount);
  if (safeAmount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  try {
    let appliedAmount = safeAmount;
    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'customers', payment.customerId);
      const custSnap = await tx.get(custRef);
      if (!custSnap.exists()) {
        throw new Error('CUSTOMER_NOT_FOUND');
      }
      const currentDebt = Math.max(0, roundMoney((custSnap.data() as Customer).outstandingDebt || 0));
      appliedAmount = currentDebt > 0 ? Math.min(currentDebt, safeAmount) : safeAmount;
      tx.update(custRef, {
        outstandingDebt: Math.max(0, roundMoney(currentDebt - appliedAmount)),
      });
      tx.set(doc(db, 'credit_payments', id), {
        ownerId: uid,
        branchId: payment.branchId,
        customerId: payment.customerId,
        amount: appliedAmount,
        method: payment.method,
        date: payment.date,
        note: clampStr(payment.note, 240),
        createdAt: serverTimestamp(),
      });
    });
    return { ...payment, id, amount: appliedAmount, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `credit_payments/${id}`);
  }
}

export async function createWarrantyClaimAtomic(
  uid: string,
  claim: Omit<WarrantyClaim, 'id' | 'createdAt' | 'isDemoRecord'>
): Promise<WarrantyClaim> {
  const id = sanitizeId('war');
  try {
    await runTransaction(db, async (tx) => {
      if (claim.imeiUnitId) {
        tx.update(doc(db, 'imei_units', claim.imeiUnitId), {
          status: 'warranty_return',
        });
      }
      const payload: Record<string, unknown> = {
        ownerId: uid,
        branchId: claim.branchId,
        claimNumber: clampStr(claim.claimNumber, 64),
        productId: claim.productId,
        customerId: claim.customerId,
        issueDescription: clampStr(claim.issueDescription, 400),
        status: claim.status,
        warrantyExpiry: claim.warrantyExpiry,
        createdAt: serverTimestamp(),
      };
      if (claim.imeiUnitId) payload.imeiUnitId = claim.imeiUnitId;
      if (claim.imei1) payload.imei1 = claim.imei1;
      tx.set(doc(db, 'warranties', id), payload);
    });

    return {
      ...claim,
      id,
      createdAt: new Date().toISOString(),
      isDemoRecord: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `warranties/${id}`);
  }
}

export async function updateWarrantyStatusDoc(
  claimId: string,
  status: WarrantyStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'warranties', claimId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `warranties/${claimId}`);
  }
}

export async function createExpenseDoc(
  uid: string,
  exp: Omit<Expense, 'id' | 'isDemoRecord'>
): Promise<Expense> {
  const id = sanitizeId('exp');
  const safeAmount = Math.max(0.01, roundMoney(exp.amount));
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      branchId: exp.branchId,
      title: clampStr(exp.title, 140),
      category: exp.category,
      amount: safeAmount,
      date: exp.date,
      paidBy: clampStr(exp.paidBy, 100),
      createdAt: serverTimestamp(),
    };
    if (exp.note?.trim()) payload.note = clampStr(exp.note, 240);
    await setDoc(doc(db, 'expenses', id), payload);
    return { ...exp, id, amount: safeAmount, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function createStaffMemberDoc(
  uid: string,
  staff: Omit<AppUser, 'id' | 'isDemoRecord'>,
  shopName = 'ab mobil.com'
): Promise<AppUser> {
  const id = sanitizeId('staff');
  const inviteCode = staff.inviteCode?.trim() || generateInviteCode();
  const normalizedEmail = clampStr(staff.email, 180).toLowerCase();
  const safeName = clampStr(staff.name, 120);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staff_members', id), {
      ownerId: uid,
      name: safeName,
      email: normalizedEmail,
      role: staff.role,
      branchId: staff.branchId,
      active: Boolean(staff.active),
      inviteCode,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'staff_invites', inviteCode), {
      ownerId: uid,
      staffId: id,
      staffName: safeName,
      staffEmail: normalizedEmail,
      role: staff.role,
      branchId: staff.branchId,
      shopName: clampStr(shopName, 120, 'ab mobil.com'),
      active: Boolean(staff.active),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { ...staff, email: normalizedEmail, id, inviteCode, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `staff_members/${id}`);
  }
}

export async function ensureStaffInviteDoc(
  uid: string,
  staff: AppUser,
  shopName = 'ab mobil.com'
): Promise<string> {
  const inviteCode = staff.inviteCode?.trim() || generateInviteCode();
  const normalizedEmail = clampStr(staff.email, 180).toLowerCase();
  const safeName = clampStr(staff.name, 120);
  try {
    const inviteRef = doc(db, 'staff_invites', inviteCode);
    const existingInvite = await getDoc(inviteRef);
    const batch = writeBatch(db);
    if (!staff.inviteCode) {
      batch.update(doc(db, 'staff_members', staff.id), { inviteCode });
    }
    if (!existingInvite.exists()) {
      batch.set(inviteRef, {
        ownerId: uid,
        staffId: staff.id,
        staffName: safeName,
        staffEmail: normalizedEmail,
        role: staff.role,
        branchId: staff.branchId,
        shopName: clampStr(shopName, 120, 'ab mobil.com'),
        active: Boolean(staff.active),
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(inviteRef, {
        staffName: safeName,
        staffEmail: normalizedEmail,
        role: staff.role,
        branchId: staff.branchId,
        shopName: clampStr(shopName, 120, 'ab mobil.com'),
        active: Boolean(staff.active),
      });
    }
    await batch.commit();
    return inviteCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_invites/${inviteCode}`);
  }
}

export async function updateStaffActiveDoc(
  uid: string,
  staffId: string,
  active: boolean,
  inviteCode?: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_members', staffId), { active });
    if (inviteCode) {
      const inviteRef = doc(db, 'staff_invites', inviteCode);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        batch.update(inviteRef, { active });
      }
    }
    const membersSnap = await getDocs(
      query(
        collection(db, 'workspace_members'),
        where('ownerId', '==', uid),
        where('staffId', '==', staffId)
      )
    );
    membersSnap.docs.forEach((memberDoc) => {
      batch.update(memberDoc.ref, { active });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_members/${staffId}`);
  }
}

export async function saveShopSettingsDoc(uid: string, settings: ShopSettings): Promise<void> {
  const id = `settings-${uid}`;
  try {
    await setDoc(doc(db, 'shop_settings', id), {
      ownerId: uid,
      shopName: clampStr(settings.shopName, 120, 'ab mobil.com'),
      tinNumber: clampStr(settings.tinNumber, 40),
      phone: clampStr(settings.phone, 40),
      currency: 'ETB',
      defaultTaxRate: Math.max(0, Number(settings.defaultTaxRate) || 0),
      allowNegativeAccessoryStock: Boolean(settings.allowNegativeAccessoryStock),
      enforceUniqueImei: true,
      activeBranchId: settings.activeBranchId || 'all',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shop_settings/${id}`);
  }
}

export async function updateCategoryDoc(
  categoryId: string,
  updates: Omit<Category, 'id'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'categories', categoryId), {
      nameEn: clampStr(updates.nameEn, 80),
      nameAm: clampStr(updates.nameAm, 80, updates.nameEn),
      trackingType: updates.trackingType,
      description: clampStr(updates.description, 240),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `categories/${categoryId}`);
  }
}

export async function deleteCategoryDoc(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function updateBrandDoc(brandId: string, updates: Omit<Brand, 'id'>): Promise<void> {
  try {
    await updateDoc(doc(db, 'brands', brandId), {
      name: clampStr(updates.name, 80),
      country: clampStr(updates.country, 80),
      supportNote: clampStr(updates.supportNote, 200),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `brands/${brandId}`);
  }
}

export async function deleteBrandDoc(brandId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}`);
  }
}

export async function updateProductDoc(
  productId: string,
  updates: Omit<Product, 'id' | 'createdAt' | 'isDemoRecord' | 'trackingType'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'products', productId), {
      branchId: updates.branchId,
      name: clampStr(updates.name, 160),
      sku: clampStr(updates.sku, 64),
      brandId: updates.brandId,
      categoryId: updates.categoryId,
      model: clampStr(updates.model, 80, '-'),
      color: clampStr(updates.color, 60, '-'),
      ram: clampStr(updates.ram, 32, '-'),
      storage: clampStr(updates.storage, 32, '-'),
      purchasePrice: Math.max(0, Number(updates.purchasePrice) || 0),
      sellingPrice: Math.max(0, Number(updates.sellingPrice) || 0),
      barcode: clampStr(updates.barcode, 64),
      imageUrl: clampStr(updates.imageUrl, 400),
      stockQuantity: Math.max(0, Number(updates.stockQuantity) || 0),
      lowStockThreshold: Math.max(1, Number(updates.lowStockThreshold) || 2),
      dualSim: Boolean(updates.dualSim),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function deleteProductDoc(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function updateImeiUnitDoc(
  unitId: string,
  updates: {
    condition: ImeiUnit['condition'];
    costPrice: number;
    status: ImeiStatus;
    notes?: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'imei_units', unitId), {
      condition: updates.condition,
      costPrice: Math.max(0, Number(updates.costPrice) || 0),
      status: updates.status,
      notes: clampStr(updates.notes, 300),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `imei_units/${unitId}`);
  }
}

export async function deleteImeiUnitAtomic(uid: string, unit: ImeiUnit): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'imei_units', unit.id));
    const lockCandidates = [unit.imei1, unit.imei2]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.replace(/\D/g, ''));
    const uniqueLocks = Array.from(new Set(lockCandidates));
    const lockSnaps = await Promise.all(
      uniqueLocks.map((imei) => getDoc(doc(db, 'imei_locks', `${uid}_${imei}`)))
    );
    lockSnaps.forEach((snap) => {
      if (snap.exists()) {
        batch.delete(snap.ref);
      }
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `imei_units/${unit.id}`);
  }
}

export async function updateSupplierDoc(
  supplierId: string,
  updates: Omit<Supplier, 'id' | 'isDemoRecord'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'suppliers', supplierId), {
      name: clampStr(updates.name, 140),
      contactPerson: clampStr(updates.contactPerson, 100),
      phone: clampStr(updates.phone, 40),
      email: clampStr(updates.email, 160),
      city: clampStr(updates.city, 80),
      balancePayable: Math.max(0, Number(updates.balancePayable) || 0),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `suppliers/${supplierId}`);
  }
}

export async function deleteSupplierDoc(supplierId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'suppliers', supplierId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${supplierId}`);
  }
}

export async function updateCustomerDoc(
  customerId: string,
  updates: {
    name: string;
    phone: string;
    email?: string;
    address: string;
    creditLimit: number;
    notes?: string;
  }
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      name: clampStr(updates.name, 140),
      phone: clampStr(updates.phone, 40),
      address: clampStr(updates.address, 200),
      creditLimit: Math.max(0, Number(updates.creditLimit) || 0),
      email: clampStr(updates.email, 160),
      notes: clampStr(updates.notes, 300),
    };
    await updateDoc(doc(db, 'customers', customerId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${customerId}`);
  }
}

export async function deleteCustomerDoc(customerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customers/${customerId}`);
  }
}

export async function updateExpenseDoc(
  expenseId: string,
  updates: Omit<Expense, 'id' | 'isDemoRecord'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'expenses', expenseId), {
      branchId: updates.branchId,
      title: clampStr(updates.title, 140),
      category: updates.category,
      amount: Math.max(0.01, roundMoney(updates.amount)),
      date: updates.date,
      paidBy: clampStr(updates.paidBy, 100),
      note: clampStr(updates.note, 240),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${expenseId}`);
  }
}

export async function deleteExpenseDoc(expenseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${expenseId}`);
  }
}

export async function updateStaffMemberDoc(
  uid: string,
  staffId: string,
  updates: Omit<AppUser, 'id' | 'isDemoRecord'>,
  inviteCode?: string,
  shopName = 'ab mobil.com'
): Promise<void> {
  const safeName = clampStr(updates.name, 120);
  const normalizedEmail = clampStr(updates.email, 180).toLowerCase();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_members', staffId), {
      name: safeName,
      email: normalizedEmail,
      role: updates.role,
      branchId: updates.branchId,
      active: Boolean(updates.active),
    });
    if (inviteCode) {
      const inviteRef = doc(db, 'staff_invites', inviteCode);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        batch.update(inviteRef, {
          staffName: safeName,
          staffEmail: normalizedEmail,
          role: updates.role,
          branchId: updates.branchId,
          shopName: clampStr(shopName, 120, 'ab mobil.com'),
          active: Boolean(updates.active),
        });
      }
    }
    const membersSnap = await getDocs(
      query(
        collection(db, 'workspace_members'),
        where('ownerId', '==', uid),
        where('staffId', '==', staffId)
      )
    );
    membersSnap.docs.forEach((memberDoc) => {
      batch.update(memberDoc.ref, {
        name: safeName,
        email: normalizedEmail,
        role: updates.role,
        branchId: updates.branchId,
        active: Boolean(updates.active),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_members/${staffId}`);
  }
}

export async function deleteStaffMemberDoc(
  uid: string,
  staffId: string,
  inviteCode?: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'staff_members', staffId));
    if (inviteCode) {
      batch.delete(doc(db, 'staff_invites', inviteCode));
    }
    const membersSnap = await getDocs(
      query(
        collection(db, 'workspace_members'),
        where('ownerId', '==', uid),
        where('staffId', '==', staffId)
      )
    );
    membersSnap.docs.forEach((memberDoc) => {
      batch.delete(memberDoc.ref);
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff_members/${staffId}`);
  }
}


