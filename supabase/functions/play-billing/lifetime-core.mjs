import {
  LIFETIME_PRODUCT, PlayValidationError, object, obfuscatedAccountId, timestamp, tokenHash,
  validHash, validPurchaseToken, validUserId
} from './play-policy.mjs';

export async function createLifetimeSession(userId, config, dependencies) {
  const accountId = await obfuscatedAccountId(userId, config.accountSecret);
  const bound = await dependencies.bindAccount(userId, accountId);
  if (bound?.ok !== true) throw new PlayValidationError('account_binding_unavailable', 503);
  const owned = await dependencies.ownsLifetime(userId);
  if (typeof owned !== 'boolean') throw new PlayValidationError('status_unavailable', 503);
  let purchasesEnabled = false;
  if (!owned) {
    try { purchasesEnabled = await dependencies.canStartLifetime(userId) === true; }
    catch (_) { /* Verification and restoration stay available while sales are paused. */ }
  }
  return {
    ok: true, userId, obfuscatedAccountId: accountId, productId: LIFETIME_PRODUCT,
    expiresAt: dependencies.now() + 600_000, owned,
    purchasesEnabled
  };
}

function inspectLifetime(receipt, now) {
  if (!object(receipt) || !Array.isArray(receipt.productLineItem) ||
      receipt.productLineItem.length !== 1 ||
      receipt.productLineItem[0]?.productId !== LIFETIME_PRODUCT) {
    throw new PlayValidationError('unsupported_product', 409);
  }
  const item = receipt.productLineItem[0];
  const state = receipt.purchaseStateContext?.purchaseState;
  const test = Object.prototype.hasOwnProperty.call(receipt, 'testPurchaseContext');
  if (!['PURCHASED', 'PENDING', 'CANCELLED'].includes(state) ||
      (test && receipt.testPurchaseContext?.fopType !== 'TEST')) {
    throw new PlayValidationError('invalid_provider_receipt', 503);
  }
  if (state !== 'PURCHASED') return { state, test, acknowledged: false };
  const offer = item.productOfferDetails, completed = timestamp(receipt.purchaseCompletionTime);
  if (!object(offer) || offer.quantity !== 1 || offer.rentOfferDetails != null ||
      offer.preorderOfferDetails != null || completed === null || completed > now + 300_000 ||
      !['ACKNOWLEDGEMENT_STATE_PENDING', 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'].includes(receipt.acknowledgementState)) {
    throw new PlayValidationError('invalid_provider_receipt', 503);
  }
  if (offer.refundableQuantity === 0) return { state: 'CANCELLED', test, acknowledged: false };
  if (offer.refundableQuantity !== 1 || offer.consumptionState !== 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED') {
    throw new PlayValidationError('invalid_provider_receipt', 503);
  }
  return { state, test, acknowledged: receipt.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' };
}

/** @param {{purchaseToken: string, expectedUserId?: string | null, voided?: boolean,
 *           config: {accountSecret: string, testUserIds: string[]}}} request */
export async function verifyLifetimePurchase({ purchaseToken, expectedUserId = null, voided = false, config }, dependencies) {
  if (!validPurchaseToken(purchaseToken) || (expectedUserId !== null && !validUserId(expectedUserId))) {
    throw new PlayValidationError('invalid_request');
  }
  const hash = await tokenHash(purchaseToken);
  const stored = await dependencies.getLifetime(hash);
  if (stored !== null && (!object(stored) || stored.token_hash !== hash ||
      !validUserId(stored.user_id) || typeof stored.test_purchase !== 'boolean' ||
      !['verified', 'active', 'revoked'].includes(stored.state))) {
    throw new PlayValidationError('verification_unavailable', 503);
  }
  if (stored && expectedUserId !== null && stored.user_id !== expectedUserId) {
    throw new PlayValidationError('purchase_not_owned', 403);
  }
  // Full voids from authenticated RTDN can revoke a known entitlement even when
  // Google no longer serves that receipt. An unknown token still needs a SKU check.
  const knownVoid = voided && stored !== null;
  const receipt = knownVoid ? null : await dependencies.getProduct(purchaseToken);
  const source = knownVoid ? { state: 'CANCELLED', test: stored.test_purchase, acknowledged: false } :
    inspectLifetime(receipt, dependencies.now());
  const accountId = receipt?.obfuscatedExternalAccountId;
  const userId = receipt && validHash(accountId) ? await dependencies.accountUser(accountId) : stored?.user_id;
  if (!validUserId(userId) || (stored && (stored.user_id !== userId || stored.test_purchase !== source.test)) ||
      (expectedUserId !== null && expectedUserId !== userId) ||
      (receipt && accountId !== await obfuscatedAccountId(userId, config.accountSecret))) {
    throw new PlayValidationError('purchase_not_owned', 403);
  }
  const qaStatus = stored ? 'none' : await dependencies.lifetimeQaStatus(userId);
  if (!['none', 'open', 'finishing', 'closed'].includes(qaStatus)) {
    throw new PlayValidationError('verification_unavailable', 503);
  }
  if (source.test && qaStatus === 'closed' && !voided && source.state !== 'CANCELLED') {
    throw new PlayValidationError('test_purchase_not_allowed', 403);
  }
  const testUser = config.testUserIds.includes(userId) || qaStatus !== 'none';
  if (source.test && !testUser && !stored) {
    throw new PlayValidationError('test_purchase_not_allowed', 403);
  }
  async function captureOrder(state) {
    const at=timestamp(receipt?.purchaseCompletionTime);
    if (at!==null && at<=dependencies.now()+300000 && dependencies.captureLifetime) {
      await dependencies.captureLifetime({p_order_key:hash,p_user_id:userId,p_product:LIFETIME_PRODUCT,
        p_purchased_at:new Date(at).toISOString(),p_status:state,p_test:source.test,p_event_at:new Date(dependencies.now()).toISOString()});
    }
  }
  const result = { ok: true, userId, productId: LIFETIME_PRODUCT, purchaseTokenHash: hash,
    entitled: false, testVerified: false, acknowledged: false, pending: false };
  if (voided || source.state === 'CANCELLED') {
    await persist('revoked');
    await captureOrder('refunded');
    return result;
  }
  if (stored?.state === 'revoked') return result;
  if (testUser && !source.test && !stored) throw new PlayValidationError('test_purchase_required', 403);
  if (source.state === 'PENDING') return { ...result, pending: true };
  if (!source.acknowledged) {
    const prepared = await persist('verified');
    if (prepared.state === 'revoked') return result;
    await dependencies.acknowledgeLifetime(purchaseToken);
    const refreshed = await dependencies.getProduct(purchaseToken);
    const current = inspectLifetime(refreshed, dependencies.now());
    if (refreshed.obfuscatedExternalAccountId !== accountId || current.test !== source.test) {
      throw new PlayValidationError('purchase_not_owned', 403);
    }
    if (current.state === 'CANCELLED') {
      await persist('revoked');
      return result;
    }
    if (current.state !== 'PURCHASED' || !current.acknowledged) {
      throw new PlayValidationError('acknowledgement_pending', 503);
    }
  }
  const applied = await persist('active');
  if(applied.state==='active') await captureOrder('processed');
  return { ...result, acknowledged: true,
    entitled: applied.state === 'active' && !source.test,
    testVerified: applied.state === 'active' && source.test };

  async function persist(state) {
    const value = await dependencies.recordLifetime(hash, userId, state, source.test);
    if (value?.ok !== true || !['verified', 'active', 'revoked'].includes(value.state)) {
      throw new PlayValidationError('verification_unavailable', 503);
    }
    return value;
  }
}
