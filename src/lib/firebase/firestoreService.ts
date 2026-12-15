import {
  collection,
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
  WarrantyClaim,
  WarrantyStatus,
} from '../../types/shop';

const sanitizeId = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

const clampStr = (val: string | undefined, max: number, fallback = ''): string =>
  (val ?? fallback).trim().slice(0, max);

const toIso = (val: unknown): string => {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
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

export async function syncAuthenticatedUser(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/profile`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: clampStr(user.displayName ?? user.email?.split('@')[0], 100, 'Shop Owner'),
        role: 'owner',
        activeBranchId: 'all',
        createdAt: serverTimestamp(),
      });
    }
    const privateRef = doc(db, 'users', user.uid, 'private', 'profile');
    await setDoc(
      privateRef,
      {
        ownerId: user.uid,
        email: clampStr(user.email ?? '', 200, 'unknown@example.com'),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${privatePath}`);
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

    const catSmartphoneId = `cat-smartphones-${uid.slice(0, 6)}`;
    const catAccessoryId = `cat-accessories-${uid.slice(0, 6)}`;
    batch.set(doc(db, 'categories', catSmartphoneId), {
      ownerId: uid,
      nameEn: 'Smartphones',
      nameAm: 'ስማርትፎኖች',
      trackingType: 'imei',
      description: 'IMEI-tracked smartphones (Single & Dual-SIM)',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'categories', catAccessoryId), {
      ownerId: uid,
      nameEn: 'Chargers & Audio',
      nameAm: 'ቻርጀሮች እና የጆሮ ማዳመጫ',
      trackingType: 'quantity',
      description: 'Quantity-tracked mobile accessories',
      createdAt: serverTimestamp(),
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
  },
  enforceUniqueImei: boolean
): Promise<ImeiUnit> {
  const unitId = sanitizeId('imei');
  const lock1Ref = doc(db, 'imei_locks', `${uid}_${input.imei1}`);
  const lock2Ref = input.imei2 ? doc(db, 'imei_locks', `${uid}_${input.imei2}`) : null;
  const unitRef = doc(db, 'imei_units', unitId);

  try {
    await runTransaction(db, async (tx) => {
      if (enforceUniqueImei) {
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
      }

      const unitPayload: Record<string, unknown> = {
        ownerId: uid,
        productId: input.productId,
        branchId: input.branchId,
        imei1: input.imei1,
        condition: input.condition,
        status: 'in_stock',
        costPrice: Math.max(0, Number(input.costPrice) || 0),
        addedAt: serverTimestamp(),
      };
      if (input.imei2) unitPayload.imei2 = input.imei2;
      if (input.notes?.trim()) unitPayload.notes = clampStr(input.notes, 300);

      tx.set(unitRef, unitPayload);
      tx.set(lock1Ref, {
        ownerId: uid,
        imei: input.imei1,
        unitId,
        createdAt: serverTimestamp(),
      });
      if (lock2Ref && input.imei2) {
        tx.set(lock2Ref, {
          ownerId: uid,
          imei: input.imei2,
          unitId,
          createdAt: serverTimestamp(),
        });
      }
    });

    return {
      id: unitId,
      productId: input.productId,
      branchId: input.branchId,
      imei1: input.imei1,
      imei2: input.imei2,
      condition: input.condition,
      status: 'in_stock',
      costPrice: Math.max(0, Number(input.costPrice) || 0),
      notes: input.notes,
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
      for (const item of po.items) {
        const prodRef = doc(db, 'products', item.productId);
        const prodSnap = await tx.get(prodRef);
        if (prodSnap.exists()) {
          const data = prodSnap.data() as Product;
          if (data.trackingType === 'quantity') {
            tx.update(prodRef, {
              stockQuantity: (data.stockQuantity || 0) + item.quantity,
              purchasePrice: item.unitCost,
            });
          }
        }
      }
      tx.set(doc(db, 'purchases', id), {
        ownerId: uid,
        branchId: po.branchId,
        reference: clampStr(po.reference, 64),
        supplierId: po.supplierId,
        date: po.date,
        items: po.items,
        totalCost: Math.max(0, Number(po.totalCost) || 0),
        paymentStatus: po.paymentStatus,
        createdAt: serverTimestamp(),
      });
    });
    return { ...po, id, isDemoRecord: false };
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

      if (sale.debtAmount > 0 && sale.customerId && customerSnap?.exists()) {
        const currentDebt = (customerSnap.data() as Customer).outstandingDebt || 0;
        tx.update(doc(db, 'customers', sale.customerId), {
          outstandingDebt: currentDebt + sale.debtAmount,
        });
      }

      const salePayload: Record<string, unknown> = {
        ownerId: uid,
        branchId: sale.branchId,
        invoiceNumber: clampStr(sale.invoiceNumber, 64),
        customerName: clampStr(sale.customerName, 140),
        date: sale.date,
        items: sale.items,
        subtotal: Math.max(0, sale.subtotal),
        discount: Math.max(0, sale.discount),
        total: Math.max(0, sale.total),
        paidAmount: Math.max(0, sale.paidAmount),
        debtAmount: Math.max(0, sale.debtAmount),
        paymentMethod: sale.paymentMethod,
        cashierName: clampStr(sale.cashierName, 100),
        createdAt: serverTimestamp(),
      };
      if (sale.customerId) salePayload.customerId = sale.customerId;

      tx.set(doc(db, 'sales', saleId), salePayload);
    });

    return { ...sale, id: saleId, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sales/${saleId}`);
  }
}

export async function createCreditPaymentAtomic(
  uid: string,
  payment: Omit<CreditPayment, 'id' | 'isDemoRecord'>
): Promise<CreditPayment> {
  const id = sanitizeId('cp');
  try {
    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'customers', payment.customerId);
      const custSnap = await tx.get(custRef);
      if (custSnap.exists()) {
        const currentDebt = (custSnap.data() as Customer).outstandingDebt || 0;
        tx.update(custRef, {
          outstandingDebt: Math.max(0, currentDebt - payment.amount),
        });
      }
      tx.set(doc(db, 'credit_payments', id), {
        ownerId: uid,
        branchId: payment.branchId,
        customerId: payment.customerId,
        amount: payment.amount,
        method: payment.method,
        date: payment.date,
        note: clampStr(payment.note, 240),
        createdAt: serverTimestamp(),
      });
    });
    return { ...payment, id, isDemoRecord: false };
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
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      branchId: exp.branchId,
      title: clampStr(exp.title, 140),
      category: exp.category,
      amount: Math.max(1, Number(exp.amount) || 1),
      date: exp.date,
      paidBy: clampStr(exp.paidBy, 100),
      createdAt: serverTimestamp(),
    };
    if (exp.note?.trim()) payload.note = clampStr(exp.note, 240);
    await setDoc(doc(db, 'expenses', id), payload);
    return { ...exp, id, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function createStaffMemberDoc(
  uid: string,
  staff: Omit<AppUser, 'id' | 'isDemoRecord'>
): Promise<AppUser> {
  const id = sanitizeId('staff');
  try {
    await setDoc(doc(db, 'staff_members', id), {
      ownerId: uid,
      name: clampStr(staff.name, 120),
      email: clampStr(staff.email, 180),
      role: staff.role,
      branchId: staff.branchId,
      active: Boolean(staff.active),
      createdAt: serverTimestamp(),
    });
    return { ...staff, id, isDemoRecord: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `staff_members/${id}`);
  }
}

export async function updateStaffActiveDoc(staffId: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'staff_members', staffId), { active });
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
      enforceUniqueImei: Boolean(settings.enforceUniqueImei),
      activeBranchId: settings.activeBranchId || 'all',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shop_settings/${id}`);
  }
}
