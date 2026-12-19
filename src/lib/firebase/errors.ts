import { auth } from './client';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatReadableError(error: unknown, lang: 'en' | 'am' = 'en'): string {
  const isAm = lang === 'am';
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // Not a JSON-wrapped Firestore error
  }

  const lower = inner.toLowerCase();
  if (lower.includes('duplicate_imei')) {
    return isAm
      ? 'ይህ IMEI ቁጥር ቀድሞ ተመዝግቧል። ተመሳሳይ IMEI ማስገባት አይፈቀድም።'
      : 'This IMEI number is already registered. Duplicate IMEIs are blocked.';
  }
  if (lower.includes('imei_unavailable') || lower.includes('no longer available')) {
    return isAm
      ? 'የተመረጠው ስልክ (IMEI) ቀድሞ ተሽጧል ወይም በክምችት የለም።'
      : 'Selected IMEI unit is no longer available in stock.';
  }
  if (lower.includes('customer_not_found')) {
    return isAm
      ? 'የተመረጠው ደንበኛ በዳታቤዝ ውስጥ አልተገኘም።'
      : 'Selected customer was not found in the database.';
  }
  if (lower.includes('cannot_delete_sold_imei')) {
    return isAm
      ? 'የተሸጠ ስልክ (IMEI) የሽያጭ ታሪክ እንዳይጠፋ መሰረዝ አይፈቀድም።'
      : 'Sold IMEI records cannot be deleted so your sales history stays protected.';
  }
  if (lower.includes('cannot_delete_customer_with_debt')) {
    return isAm
      ? 'ያልተከፈለ ዕዳ ያለበት ደንበኛ መሰረዝ አይፈቀድም። መጀመሪያ ዕዳውን ያወራርዱ።'
      : 'Customers with unpaid debt cannot be deleted until the balance is settled.';
  }
  if (lower.includes('cannot_delete_supplier_with_debt')) {
    return isAm
      ? 'ቀሪ ክፍያ ያለበት አቅራቢ መሰረዝ አይፈቀድም። መጀመሪያ ሂሳቡን ያወራርዱ።'
      : 'Suppliers with an unpaid balance cannot be deleted until settled.';
  }
  if (lower.includes('owner_only_delete')) {
    return isAm
      ? 'መረጃን መሰረዝ የሚችለው የሱቁ ባለቤት ብቻ ነው።'
      : 'Only the shop owner can permanently delete records.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return isAm
      ? 'ይህን ተግባር ለመፈጸም ፈቃድ የለዎትም። እባክዎ በባለቤት ወይም በተፈቀደ መለያ ይግቡ።'
      : 'Permission denied. Please verify your account access and try again.';
  }
  if (lower.includes('quota')) {
    return isAm
      ? 'የዳታቤዝ ዕለታዊ ገደብ ተሞልቷል። እባክዎ ነገ እንደገና ይሞክሩ።'
      : 'Database daily quota exceeded. Please try again after quota resets.';
  }
  if (lower.includes('offline') || lower.includes('network')) {
    return isAm
      ? 'ኢንተርኔት ግንኙነት የለም ወይም ዳታቤዝ አልተገኘም። እባክዎ ግንኙነትዎን ያረጋግጡ።'
      : 'Network error or client is offline. Please check your connection.';
  }
  return inner || (isAm ? 'ያልታወቀ ስህተት ተፈጥሯል።' : 'An unexpected error occurred.');
}

