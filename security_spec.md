# GlobalTrade Hub Firestore Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`userProfiles`, `users/{uid}/private/info`, `cartItems`, `wishlistItems`, `sourcedProducts`, `storeConnections`, `productListings`) must bind its owner field (`uid`, `userId`, `ownerUid`, `buyerUid`) strictly to `request.auth.uid`.
2. **Email Verification Enforcement**: All standard write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation (Split Collection)**: Public `userProfiles/{userId}` stores only non-PII display fields (`uid`, `fullName`, `role`, `companyName`, `country`, `isVerified`, `createdAt`, `updatedAt`). Sensitive PII (`email`, `phone`, `shippingAddress`) lives exclusively in `/users/{userId}/private/info` and is readable/writable only by the owning user or an admin.
4. **Privilege Escalation Guard**: Self-assigned admin or verified status is forbidden. Users cannot set `isVerified: true` on `userProfiles` creation or update, cannot set `verifiedBadge: true` or `goldSupplier: true` on `suppliers`, and cannot write to `/admins/{userId}`.
5. **Relational Master Gate**:
   - A `Product` cannot be created unless the referenced `supplierId` exists in `/suppliers/{supplierId}` and belongs to `request.auth.uid`.
   - Sub-collections `/products/{productId}/priceTiers` require ownership of the parent `/products/{productId}`.
   - `/rfqs/{rfqId}/quotes/{quoteId}` requires the parent RFQ to exist and have `status == 'open'`, and the referenced `supplierId` to exist and belong to `request.auth.uid`.
   - `/orders/{orderId}` is readable only when `resource.data.buyerUid == request.auth.uid || resource.data.supplierOwnerUid == request.auth.uid || isAdmin()`.
   - `/orders/{orderId}/items/{itemId}` inherits access strictly from `get(/databases/$(database)/documents/orders/$(orderId))`.
   - `/conversations/{conversationId}/messages/{messageId}` requires membership (`buyerUid` or `sellerUid`) on the parent conversation.
6. **Terminal State Locking**:
   - Once an `Order` reaches `status in ['delivered', 'cancelled']`, non-admin updates are rejected.
   - Once an `RFQ` reaches `status in ['closed', 'awarded']`, non-admin updates and new quotes are rejected.
7. **Temporal Integrity & Immutability**:
   - `createdAt` must equal `request.time` on creation and remain immutable (`incoming().createdAt == existing().createdAt`) on update.
   - `updatedAt` must equal `request.time` on creation and update.
   - Ownership keys (`uid`, `userId`, `ownerUid`, `buyerUid`, `supplierId`, `supplierOwnerUid`, `sellerUid`) are immutable after creation.
8. **Path Variable & Payload Size Hardening**:
   - Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, length 1..128).
   - Every string field enforces `.size()` bounds matching `firebase-blueprint.json`.
   - Every `create` enforces `keys().hasAll(...) && keys().hasOnly(...)`; every `update` uses action-based `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on User Profile**:
   `{ "uid": "victim_uid", "fullName": "Attacker", "role": "buyer", "isVerified": false, "createdAt": "<request.time>", "updatedAt": "<request.time>" }` written to `/userProfiles/attacker_uid` -> **PERMISSION_DENIED** (`uid != request.auth.uid`).
2. **Self-Verification Privilege Escalation**:
   `{ "uid": "attacker_uid", "fullName": "Attacker", "role": "manufacturer", "isVerified": true, "createdAt": "<request.time>", "updatedAt": "<request.time>" }` written to `/userProfiles/attacker_uid` -> **PERMISSION_DENIED** (`isVerified` must be `false` for non-admin creates).
3. **Ghost Field / Shadow Update on Product**:
   `{ "title": "Legit Widget", "ghostAdminFlag": true, "updatedAt": "<request.time>" }` updating `/products/prod_1` -> **PERMISSION_DENIED** (`affectedKeys().hasOnly(...)` blocks unknown fields).
4. **Supplier Ownership Spoofing on Product Creation**:
   `{ "id": "prod_evil", "supplierId": "victim_supplier_1", "ownerUid": "attacker_uid", "title": "Fake Item", "slug": "fake-item", "priceMin": 1, "status": "active", "createdAt": "<request.time>", "updatedAt": "<request.time>" }` -> **PERMISSION_DENIED** (`get(/suppliers/victim_supplier_1).data.ownerUid != request.auth.uid`).
5. **Unverified Email Write**:
   Any authenticated user with `request.auth.token.email_verified == false` attempting to create `/rfqs/rfq_1` -> **PERMISSION_DENIED**.
6. **PII Snooping Across Users**:
   Authenticated `user_B` attempting `get` on `/users/user_A/private/info` -> **PERMISSION_DENIED**.
7. **Blanket List Scraping on Orders**:
   Authenticated `user_B` executing `list` on `/orders` without `where('buyerUid', '==', 'user_B')` or `where('supplierOwnerUid', '==', 'user_B')` -> **PERMISSION_DENIED**.
8. **Terminal State Bypass on Order**:
   Supplier updating `/orders/order_delivered` (already `status: "delivered"`) with `{ "status": "pending", "updatedAt": "<request.time>" }` -> **PERMISSION_DENIED**.
9. **Timestamp Forgery**:
   Creating `/rfqs/rfq_1` with `{ ..., "createdAt": "2020-01-01T00:00:00Z", "updatedAt": "2020-01-01T00:00:00Z" }` instead of `request.time` -> **PERMISSION_DENIED**.
10. **ID Poisoning / Resource Exhaustion**:
    Creating a document at `/products/${"A".repeat(500)}` or with `title: "X".repeat(5000)` -> **PERMISSION_DENIED** (`isValidId` and string `.size()` limits reject).
11. **Conversation Participant Hijack**:
    `user_C` (neither `buyerUid` nor `sellerUid` of `/conversations/conv_1`) posting a message to `/conversations/conv_1/messages/msg_1` -> **PERMISSION_DENIED**.
12. **Admin Escalation Write**:
    Non-admin user attempting to create `/admins/attacker_uid` or update `verifiedBadge: true` on `/suppliers/sup_1` -> **PERMISSION_DENIED**.

## 3. Test Runner
See `firestore.rules.test.ts` for executable rules-validation assertions covering all 12 adversarial payloads.
