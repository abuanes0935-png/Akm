import type {
  ImeiUnit,
  Product,
  Sale,
  Customer,
  CreditPayment,
  Expense,
  PurchaseOrder,
  WarrantyClaim,
} from '../../types/shop';

/**
 * Phase 2 Data Repository Contract.
 * Phase 1 uses the local in-memory React store (`ShopStoreContext`) marked clearly as demo data.
 * Phase 2 will swap this interface with `@supabase/supabase-js` PostgreSQL queries & RPC calls.
 */
export interface ShopDataRepository {
  readonly mode: 'demo-memory' | 'supabase-postgres';
  listProducts(branchId?: string): Promise<Product[]>;
  createProduct(product: Omit<Product, 'id' | 'createdAt' | 'isDemoRecord'>): Promise<Product>;
  listImeiUnits(branchId?: string): Promise<ImeiUnit[]>;
  registerImeiUnit(unit: Omit<ImeiUnit, 'id' | 'addedAt' | 'isDemoRecord'>): Promise<ImeiUnit>;
  recordSale(sale: Omit<Sale, 'id' | 'isDemoRecord'>): Promise<Sale>;
  listCustomers(branchId?: string): Promise<Customer[]>;
  recordCreditPayment(payment: Omit<CreditPayment, 'id' | 'isDemoRecord'>): Promise<CreditPayment>;
  recordPurchase(order: Omit<PurchaseOrder, 'id' | 'isDemoRecord'>): Promise<PurchaseOrder>;
  recordExpense(expense: Omit<Expense, 'id' | 'isDemoRecord'>): Promise<Expense>;
  createWarrantyClaim(claim: Omit<WarrantyClaim, 'id' | 'createdAt' | 'isDemoRecord'>): Promise<WarrantyClaim>;
}
