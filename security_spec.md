# Security Specification — Mobile Shop Manager (Firestore Rules TDD)

## 1. Data Invariants
1. Every business document (`branches`, `categories`, `brands`, `products`, `imei_units`, `imei_locks`, `suppliers`, `purchases`, `customers`, `sales`, `credit_payments`, `warranties`, `expenses`, `staff_members`, `shop_settings`) MUST have `ownerId == request.auth.uid` and `request.auth.token.email_verified == true` (except `isAdmin()` override for bootstrapped admin).
2. All document IDs (`{productId}`, `{unitId}`, `{saleId}`, etc.) MUST match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
3. User PII (`email`) is isolated in `/users/{userId}/private/{docId}` and never readable by other users.
4. Users cannot self-assign or escalate `role` on `/users/{userId}` (only `'cashier'` or `'owner'` initial summary with immutable `uid` and server `createdAt == request.time`).
5. `imei_units` requires a 15-digit `imei1`, optional 15-digit `imei2` distinct from `imei1`, and `imei_locks` locks each IMEI string per owner atomically.
6. `sales` invoices are terminal once created (no client updates to completed invoices; `debtAmount` and `total` cannot be tampered with after checkout).
7. `warranty` claims lock in `resolved` terminal state unless modified by `isAdmin()`.
8. `allow list` rules explicitly enforce `resource.data.ownerId == request.auth.uid` (never blanket `isSignedIn()`).

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: `get /products/prod-1` with `auth: null` -> DENIED.
2. **Unverified email write**: `create /products/prod-1` with `email_verified: false` -> DENIED.
3. **Cross-tenant owner spoofing**: `create /products/prod-1` with `ownerId: "victim-uid"` as `"attacker-uid"` -> DENIED.
4. **Cross-tenant list scraping**: `list /customers` querying without `where("ownerId", "==", uid)` -> DENIED.
5. **Shadow field injection on create**: `create /products/prod-1` with extra field `isApproved: true` -> DENIED (`keys().hasOnly(...)`).
6. **Value poisoning on update**: `update /products/prod-1` setting `stockQuantity: "unlimited"` -> DENIED (`isValidProduct`).
7. **ID poisoning**: `create /products/<1500-char-junk-id>` -> DENIED (`isValidId`).
8. **Invalid IMEI format**: `create /imei_units/u1` with `imei1: "12345"` -> DENIED (`matches('^[0-9]{15}$')`).
9. **Identical Dual-SIM IMEI**: `create /imei_units/u1` with `imei1 == imei2` -> DENIED.
10. **Tampering completed Sale invoice**: `update /sales/sale-1` changing `total: 1` -> DENIED (terminal lock).
11. **Resolved warranty reopening**: `update /warranties/war-1` from `status: "resolved"` back to `"intake"` as non-admin -> DENIED.
12. **Client-forged timestamp**: `create /expenses/exp-1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
