const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const user = '12345678-1234-1234-1234-123456789abc';
const other = '87654321-1234-1234-1234-123456789abc';
const token = 'marked-synthetic-play-token';
const now = Date.UTC(2026, 10, 26, 12);
const config = { accountSecret: 'a'.repeat(64), testUserIds: [] };

async function fixture() {
  const policy = await import('../supabase/functions/play-billing/play-policy.mjs');
  const core = await import('../supabase/functions/play-billing/lifetime-core.mjs');
  const account = await policy.obfuscatedAccountId(user, config.accountSecret);
  const hash = await policy.tokenHash(token);
  const receipt = {
    productLineItem: [{
      productId: policy.LIFETIME_PRODUCT,
      productOfferDetails: { quantity: 1, refundableQuantity: 1, consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED' }
    }],
    purchaseStateContext: { purchaseState: 'PURCHASED' },
    acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
    purchaseCompletionTime: new Date(now - 60_000).toISOString(),
    obfuscatedExternalAccountId: account
  };
  let stored = null, acknowledgements = 0, reads = 0;
  const dependencies = {
    now: () => now,
    bindAccount: async () => ({ ok: true }),
    ownsLifetime: async () => stored?.state === 'active' && !stored.test_purchase,
    canStartLifetime: async () => true,
    lifetimeQaStatus: async () => 'none',
    getLifetime: async () => stored,
    getProduct: async () => { reads++; return receipt; },
    accountUser: async id => id === account ? user : null,
    acknowledgeLifetime: async () => {
      acknowledgements++;
      receipt.acknowledgementState = 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
    },
    recordLifetime: async (id, owner, state, isTest) => {
      if (stored?.state === 'revoked') return { ok: true, state: 'revoked' };
      stored = { token_hash: id, user_id: owner, state, test_purchase: isTest };
      return { ok: true, state };
    }
  };
  return { policy, core, hash, receipt, dependencies, stats: () => ({ acknowledgements, reads, stored }),
    verify: overrides => core.verifyLifetimePurchase({ purchaseToken: token, expectedUserId: user, config, ...overrides }, dependencies) };
}

test('bind, acknowledge, restore and revoke a single verified lifetime purchase', async () => {
  const f = await fixture();
  const session = await f.core.createLifetimeSession(user, config, f.dependencies);
  assert.equal(session.productId, f.policy.LIFETIME_PRODUCT);
  assert.equal(session.purchasesEnabled, true);
  assert.equal((await f.verify()).entitled, true);
  assert.equal((await f.verify()).entitled, true);
  assert.equal(f.stats().acknowledgements, 1);
  assert.equal((await f.core.createLifetimeSession(user, config, f.dependencies)).purchasesEnabled, false);
  await assert.rejects(f.verify({ expectedUserId: other }), { code: 'purchase_not_owned' });
  const reads = f.stats().reads;
  assert.equal((await f.verify({ expectedUserId: null, voided: true })).entitled, false);
  assert.equal(f.stats().reads, reads);
  assert.equal((await f.verify()).entitled, false);
});

test('pending, refused acknowledgement and invalid purchases do not create an entitlement', async () => {
  const f = await fixture();
  f.receipt.purchaseStateContext.purchaseState = 'PENDING';
  assert.equal((await f.verify()).pending, true);
  assert.equal(f.stats().stored, null);
  f.receipt.purchaseStateContext.purchaseState = 'PURCHASED';
  f.receipt.productLineItem[0].productOfferDetails.quantity = 2;
  await assert.rejects(f.verify(), { code: 'invalid_provider_receipt' });
  f.receipt.productLineItem[0].productOfferDetails.quantity = 1;
  f.receipt.productLineItem[0].productId = 'unrelated';
  await assert.rejects(f.verify(), { code: 'unsupported_product' });
  f.receipt.productLineItem[0].productId = f.policy.LIFETIME_PRODUCT;
  f.dependencies.acknowledgeLifetime = async () => { throw new Error('synthetic failure'); };
  await assert.rejects(f.verify(), /synthetic failure/);
  assert.equal(f.stats().stored.state, 'verified');
});

test('test cards do not grant production AdFree, including upon restoration', async () => {
  const f = await fixture();
  const testConfig = { ...config, testUserIds: [user] };
  await assert.rejects(f.verify({ config: testConfig }), { code: 'test_purchase_required' });
  assert.equal(f.stats().acknowledgements, 0);
  f.receipt.testPurchaseContext = null;
  await assert.rejects(f.verify({ config: testConfig }), { code: 'invalid_provider_receipt' });
  f.receipt.testPurchaseContext = { fopType: 'TEST' };
  await assert.rejects(f.verify(), { code: 'test_purchase_not_allowed' });
  const result = await f.verify({ config: testConfig });
  assert.equal(result.entitled, false);
  assert.equal(result.testVerified, true);
  assert.equal((await f.verify({ config: testConfig })).entitled, false);
  assert.equal(await f.dependencies.ownsLifetime(user), false);
});

test('a private lifetime window admits only test receipts and restores the recorded test after closing', async () => {
  const f = await fixture();
  f.dependencies.lifetimeQaStatus = async () => 'open';
  await assert.rejects(f.verify(), { code: 'test_purchase_required' });
  f.receipt.testPurchaseContext = { fopType: 'TEST' };
  f.dependencies.lifetimeQaStatus = async () => 'closed';
  await assert.rejects(f.verify(), { code: 'test_purchase_not_allowed' });
  f.dependencies.lifetimeQaStatus = async () => 'finishing';
  assert.equal((await f.verify()).testVerified, true);
  f.dependencies.lifetimeQaStatus = async () => 'closed';
  const restored = await f.verify();
  assert.equal(restored.testVerified, true);
  assert.equal(restored.entitled, false);
  assert.equal(f.stats().acknowledgements, 1);
});

test('a refund observed after acknowledgement never becomes an active entitlement', async () => {
  const f = await fixture();
  f.dependencies.acknowledgeLifetime = async () => {
    f.receipt.acknowledgementState = 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
    f.receipt.productLineItem[0].productOfferDetails.refundableQuantity = 0;
  };
  assert.equal((await f.verify()).entitled, false);
  assert.equal(f.stats().stored.state, 'revoked');
});

test('parse only the lifetime product and supported refund notification types', async () => {
  const { policy } = await fixture();
  const eventTimeMillis = String(now - 1000);
  function notice(value) {
    const data = Buffer.from(JSON.stringify({ packageName: policy.PLAY_PACKAGE, eventTimeMillis, ...value })).toString('base64');
    return policy.rtdnEnvelope({ subscription: 'fixture', message: { data, messageId: 'fixture-id' } }, 'fixture', now);
  }
  const valid = { notificationType: 2, purchaseToken: token, sku: policy.LIFETIME_PRODUCT };
  assert.equal(notice({ oneTimeProductNotification: valid }).voided, true);
  assert.equal(notice({ oneTimeProductNotification: { ...valid, sku: 'unrelated' } }).kind, 'ignored');
  assert.equal(notice({ voidedPurchaseNotification: { purchaseToken: token, productType: 2, refundType: 1 } }).voided, true);
  assert.equal(notice({ voidedPurchaseNotification: { purchaseToken: token, productType: 1 } }).kind, 'subscription');
  assert.throws(() => policy.requestBody({ action: 'verify_lifetime', productId: 'wrong', purchaseToken: token }, 'pro'));
});
