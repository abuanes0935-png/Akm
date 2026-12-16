export type Language = 'en' | 'am';

export type PageId =
  | 'login'
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'brands'
  | 'inventory'
  | 'imei'
  | 'purchases'
  | 'pos'
  | 'customers'
  | 'credit'
  | 'suppliers'
  | 'warranty'
  | 'expenses'
  | 'finance'
  | 'reports'
  | 'calendar'
  | 'chat'
  | 'users'
  | 'settings';

export type TrackingType = 'imei' | 'quantity';
export type PaymentMethod = 'cash' | 'telebirr' | 'cbe_transfer' | 'credit';
export type UserRole = 'owner' | 'manager' | 'cashier' | 'inventory_clerk';

export interface Branch {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  isPrimary: boolean;
}

export interface Category {
  id: string;
  nameEn: string;
  nameAm: string;
  trackingType: TrackingType;
  description: string;
}

export interface Brand {
  id: string;
  name: string;
  country: string;
  supportNote: string;
}

export interface Product {
  id: string;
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
  trackingType: TrackingType;
  stockQuantity: number;
  lowStockThreshold: number;
  dualSim: boolean;
  createdAt: string;
  isDemoRecord: boolean;
}

export type ImeiStatus = 'in_stock' | 'sold' | 'reserved' | 'warranty_return';
export type DeviceCondition = 'brand_new' | 'open_box' | 'used';

export interface ImeiUnit {
  id: string;
  productId: string;
  branchId: string;
  imei1: string;
  imei2?: string;
  condition: DeviceCondition;
  status: ImeiStatus;
  costPrice: number;
  purchaseId?: string;
  saleId?: string;
  addedAt: string;
  notes?: string;
  isDemoRecord: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  balancePayable: number;
  isDemoRecord: boolean;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrder {
  id: string;
  branchId: string;
  reference: string;
  supplierId: string;
  date: string;
  items: PurchaseItem[];
  totalCost: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  isDemoRecord: boolean;
}

export interface Customer {
  id: string;
  branchId: string;
  name: string;
  phone: string;
  email?: string;
  address: string;
  creditLimit: number;
  outstandingDebt: number;
  notes?: string;
  isDemoRecord: boolean;
}

export interface SaleItem {
  productId: string;
  productName: string;
  trackingType: TrackingType;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  imeiUnitId?: string;
  imei1?: string;
  imei2?: string;
}

export interface Sale {
  id: string;
  branchId: string;
  invoiceNumber: string;
  customerId?: string;
  customerName: string;
  date: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  debtAmount: number;
  paymentMethod: PaymentMethod;
  cashierName: string;
  isDemoRecord: boolean;
}

export interface CreditPayment {
  id: string;
  branchId: string;
  customerId: string;
  amount: number;
  method: 'cash' | 'telebirr' | 'cbe_transfer';
  date: string;
  note: string;
  isDemoRecord: boolean;
}

export type WarrantyStatus = 'intake' | 'diagnosing' | 'supplier_rma' | 'resolved';

export interface WarrantyClaim {
  id: string;
  branchId: string;
  claimNumber: string;
  productId: string;
  imeiUnitId?: string;
  imei1?: string;
  customerId: string;
  issueDescription: string;
  status: WarrantyStatus;
  warrantyExpiry: string;
  createdAt: string;
  isDemoRecord: boolean;
}

export type ExpenseCategory =
  | 'rent'
  | 'utilities'
  | 'salaries'
  | 'marketing'
  | 'logistics'
  | 'other';

export interface Expense {
  id: string;
  branchId: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  paidBy: string;
  note?: string;
  isDemoRecord: boolean;
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  branchId: string;
  active: boolean;
  inviteCode?: string;
  isDemoRecord: boolean;
}

export interface ShopSettings {
  shopName: string;
  tinNumber: string;
  phone: string;
  currency: 'ETB';
  defaultTaxRate: number;
  allowNegativeAccessoryStock: boolean;
  enforceUniqueImei: boolean;
  activeBranchId: string;
}
