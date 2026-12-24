-- JEEVA AI Corporate OS: database roles for the AI worker (prepared in Phase 1, used from Phase 2).
-- Run it yourself (it is NOT a migration and never runs automatically):
--   npm run db:ai-roles
-- Safe to run again. Both roles are created WITHOUT login; to use one, the owner sets a password himself
-- in psql (\password jeeva_ai_worker) and runs: ALTER ROLE jeeva_ai_worker LOGIN;
--
-- jeeva_ai_ro      reads marketplace data ONLY through the masked views in schema ai_ro. No direct table access.
-- jeeva_ai_worker  = jeeva_ai_ro + writes to its own Ai* tables. It can never write an approval decision,
--                  approve its own request, edit or delete audit events, or touch any marketplace table.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jeeva_ai_ro') THEN CREATE ROLE jeeva_ai_ro NOLOGIN; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jeeva_ai_worker') THEN CREATE ROLE jeeva_ai_worker NOLOGIN; END IF;
END $$;

DO $$ BEGIN EXECUTE format('GRANT CONNECT ON DATABASE %I TO jeeva_ai_ro, jeeva_ai_worker', current_database()); END $$;
GRANT jeeva_ai_ro TO jeeva_ai_worker;

CREATE SCHEMA IF NOT EXISTS ai_ro;
REVOKE ALL ON SCHEMA ai_ro FROM PUBLIC;
GRANT USAGE ON SCHEMA ai_ro TO jeeva_ai_ro;

-- Masked read-only views. No passwords, 2FA secrets, bank details, PAN, KYC documents, addresses or full contact details.
CREATE OR REPLACE VIEW ai_ro.customers AS
  SELECT "id", "role", "isActive", "isDemo", "createdAt",
         ("emailVerified" IS NOT NULL) AS "emailVerified",
         left("email", 2) || '***@' || split_part("email", '@', 2) AS "emailMasked",
         CASE WHEN "phone" IS NULL THEN NULL ELSE '******' || right("phone", 4) END AS "phoneLast4"
  FROM "User";

CREATE OR REPLACE VIEW ai_ro.orders AS
  SELECT "id", "orderNumber", "userId", "status", "subtotal", "discountTotal", "shippingTotal", "taxTotal", "codFee", "grandTotal",
         "couponId", "shippingMethodName", "paymentMethodLabel", "codVerificationRequired", "codVerifiedAt", "estimatedDeliveryAt",
         "cancelReason", "isDemo", "placedAt", "updatedAt"
  FROM "Order";

CREATE OR REPLACE VIEW ai_ro.order_items AS
  SELECT "id", "orderId", "productId", "variantId", "titleSnapshot", "skuSnapshot", "sizeSnapshot", "colorSnapshot", "unitPrice", "quantity",
         "discountAmount", "taxAmount", "lineTotal", "commissionTypeSnapshot", "commissionValueSnapshot", "sellerId", "sellerBusinessNameSnapshot",
         "supplierAccruedAt", "settlementModeSnapshot", "listPriceSnapshot", "promotionIdSnapshot", "offerTitleSnapshot", "sellerOfferDiscount", "sellerShippingWaiver"
  FROM "OrderItem";

CREATE OR REPLACE VIEW ai_ro.products AS
  SELECT "id", "title", "slug", "description", "categoryId", "brandId", "gender", "hsnCode", "tags", "price", "compareAtPrice", "taxRate",
         "weightGrams", "status", "isFeatured", "isTrending", "isNewArrival", "isBestSeller", "badge", "salesCount", "ratingAvg", "ratingCount",
         "isDemo", "deletedAt", "createdAt", "updatedAt", "commissionType", "commissionValue", "sellerId"
  FROM "Product";

CREATE OR REPLACE VIEW ai_ro.sellers AS
  SELECT "id", "name", "businessName", "status", "commissionType", "commissionValue", "settlementMode", "createdAt", "updatedAt", "approvedAt",
         ("gstin" IS NOT NULL) AS "hasGstin"
  FROM "Seller";

CREATE OR REPLACE VIEW ai_ro.seller_applications AS
  SELECT "id", "status", "businessName", "city", "state", "createdAt", "updatedAt", "reviewedAt", ("gstin" IS NOT NULL) AS "hasGstin"
  FROM "SellerApplication";

CREATE OR REPLACE VIEW ai_ro.payments AS
  SELECT "id", "orderId", "provider", "method", "status", "amount", "currency", "providerOrderId", "providerPaymentId", "signatureVerifiedAt",
         "failureReason", "capturedAt", "providerStatus", "lastVerifiedAt", "createdAt", "updatedAt"
  FROM "Payment";

CREATE OR REPLACE VIEW ai_ro.refunds AS
  SELECT "id", "orderId", "paymentId", "returnRequestId", "amount", "reason", "status", "providerRefundId", "processedAt", "createdAt"
  FROM "Refund";

CREATE OR REPLACE VIEW ai_ro.return_requests AS
  SELECT "id", "orderItemId", "userId", "quantity", "reason", "details", "status", "decisionNote", "createdAt", "updatedAt"
  FROM "ReturnRequest";

CREATE OR REPLACE VIEW ai_ro.shipments AS
  SELECT "id", "orderId", "courier", "status", "estimatedDeliveryAt", "shippedAt", "deliveredAt", "createdAt", "sellerId", "bookingState",
         "providerStatus", "lastEventAt", "lastSyncedAt", "ndrReason", "ndrAttempts", "rtoInitiatedAt", "cancelledAt", "weightGrams", "parcelValue"
  FROM "Shipment";

CREATE OR REPLACE VIEW ai_ro.support_tickets AS
  SELECT "id", "userId", "subject", "orderRef", "status", "createdAt", "updatedAt", "sellerId"
  FROM "SupportTicket";

CREATE OR REPLACE VIEW ai_ro.disputes AS
  SELECT "id", "orderId", "orderItemId", "userId", "sellerId", "reason", "status", "description", "respondBy", "resolution", "resolvedAmount",
         "resolvedAt", "createdAt", "updatedAt"
  FROM "Dispute";

CREATE OR REPLACE VIEW ai_ro.reviews AS
  SELECT "id", "productId", "userId", "orderItemId", "rating", "title", "body", "status", "createdAt"
  FROM "Review";

GRANT SELECT ON ALL TABLES IN SCHEMA ai_ro TO jeeva_ai_ro;

-- Worker: its own Ai* tables only.
GRANT USAGE ON SCHEMA public TO jeeva_ai_worker;
GRANT SELECT ON "AiDepartment", "AiAgent", "AiPolicy", "AiApprovalDecision", "AiAlertRule" TO jeeva_ai_worker;
GRANT SELECT, INSERT, UPDATE ON "AiProject", "AiTask", "AiTaskDependency", "AiTaskMessage", "AiToolCall", "AiEvidence", "AiVerification",
  "AiMemoryFact", "AiReport", "AiMetricDaily", "AiAlert", "AiUsage" TO jeeva_ai_worker;
GRANT SELECT, INSERT ON "AiApprovalRequest", "AiAuditEvent" TO jeeva_ai_worker;
-- The executor may only stamp an approval as used; it can never change its status to APPROVED.
GRANT UPDATE ("usedAt") ON "AiApprovalRequest" TO jeeva_ai_worker;
GRANT USAGE, SELECT ON SEQUENCE "AiTask_number_seq" TO jeeva_ai_worker;
