-- Phase 2 Supabase PostgreSQL Schema for Mobile Shop Manager
-- Prepared in Phase 1; not executed against a live database yet.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Multi-branch foundation
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Catalog taxonomy
CREATE TABLE IF NOT EXISTS brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  country TEXT,
  support_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_en TEXT NOT NULL,
  name_am TEXT NOT NULL,
  tracking_type TEXT NOT NULL CHECK (tracking_type IN ('imei', 'quantity')),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Products (smartphones & accessories)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  sku TEXT NOT NULL UNIQUE,
  brand_id UUID NOT NULL REFERENCES brands(id),
  category_id UUID NOT NULL REFERENCES categories(id),
  model TEXT NOT NULL,
  color TEXT,
  ram TEXT,
  storage TEXT,
  purchase_price NUMERIC(14, 2) NOT NULL CHECK (purchase_price >= 0),
  selling_price NUMERIC(14, 2) NOT NULL CHECK (selling_price >= 0),
  barcode TEXT,
  image_url TEXT,
  tracking_type TEXT NOT NULL CHECK (tracking_type IN ('imei', 'quantity')),
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 3,
  dual_sim BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Individual IMEI Tracking with Dual-SIM & Duplicate Prevention
CREATE TABLE IF NOT EXISTS imei_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  imei_1 CHAR(15) NOT NULL UNIQUE CHECK (imei_1 ~ '^[0-9]{15}$'),
  imei_2 CHAR(15) UNIQUE CHECK (imei_2 IS NULL OR imei_2 ~ '^[0-9]{15}$'),
  condition TEXT NOT NULL CHECK (condition IN ('brand_new', 'open_box', 'used')),
  status TEXT NOT NULL CHECK (status IN ('in_stock', 'sold', 'reserved', 'warranty_return')),
  cost_price NUMERIC(14, 2) NOT NULL CHECK (cost_price >= 0),
  purchase_id UUID,
  sale_id UUID,
  notes TEXT,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT imei_distinct_slots CHECK (imei_2 IS NULL OR imei_1 <> imei_2)
);

-- Cross-column trigger to prevent an IMEI 2 from matching another unit's IMEI 1 and vice versa
CREATE OR REPLACE FUNCTION enforce_global_unique_imei()
RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM imei_units
    WHERE id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
      AND (imei_1 = NEW.imei_1 OR imei_2 = NEW.imei_1 OR (NEW.imei_2 IS NOT NULL AND (imei_1 = NEW.imei_2 OR imei_2 = NEW.imei_2)))
  ) THEN
    RAISE EXCEPTION 'Duplicate IMEI number detected across SIM slots.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_unique_imei
BEFORE INSERT OR UPDATE ON imei_units
FOR EACH ROW EXECUTE FUNCTION enforce_global_unique_imei();

-- 5. Suppliers & Purchases
CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  city TEXT,
  balance_payable NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  reference TEXT NOT NULL UNIQUE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id),
  total_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Customers, Sales & Credit
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT,
  credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  outstanding_debt NUMERIC(14, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  invoice_number TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES customers(id),
  subtotal NUMERIC(14, 2) NOT NULL,
  discount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total NUMERIC(14, 2) NOT NULL,
  paid_amount NUMERIC(14, 2) NOT NULL,
  debt_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'telebirr', 'cbe_transfer', 'credit')),
  cashier_id UUID,
  sold_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  imei_unit_id UUID REFERENCES imei_units(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(14, 2) NOT NULL,
  cost_price NUMERIC(14, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  customer_id UUID NOT NULL REFERENCES customers(id),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'telebirr', 'cbe_transfer')),
  note TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Warranty, Expenses & Staff
CREATE TABLE IF NOT EXISTS warranties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  claim_number TEXT NOT NULL UNIQUE,
  product_id UUID NOT NULL REFERENCES products(id),
  imei_unit_id UUID REFERENCES imei_units(id),
  customer_id UUID NOT NULL REFERENCES customers(id),
  issue_description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('intake', 'diagnosing', 'supplier_rma', 'resolved')),
  warranty_expiry DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('rent', 'utilities', 'salaries', 'marketing', 'logistics', 'other')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  paid_by TEXT,
  note TEXT,
  incurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier', 'inventory_clerk')),
  branch_id UUID NOT NULL REFERENCES branches(id),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
