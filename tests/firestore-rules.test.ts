/**
 * Real Executable Firestore Security Rules Emulator Test Suite
 *
 * Requires Java 17+ and @firebase/rules-unit-testing on your local machine or CI:
 *   npm i -D @firebase/rules-unit-testing
 *   firebase emulators:exec --only firestore "npx tsx tests/firestore-rules.test.ts"
 *
 * Covers tenant isolation, email verification, RBAC/ownerId immutability, default-deny,
 * schema validation, transactional `slot_locks`, `idempotency`, and `voiceEngine` enum rules.
 */

import fs from 'fs';
import path from 'path';

export interface RulesAssertionMeta {
  id: string;
  description: string;
  expected: 'ALLOW' | 'DENY';
}

export const FIRESTORE_RULES_TEST_MATRIX: RulesAssertionMeta[] = [
  { id: 'R1', description: 'Unauthenticated user cannot read tenant workspace', expected: 'DENY' },
  { id: 'R2', description: 'Cross-tenant user Bob cannot read Alice agents', expected: 'DENY' },
  { id: 'R3', description: 'Cross-tenant user Bob cannot list Alice calls', expected: 'DENY' },
  { id: 'R4', description: 'Unverified email owner cannot create agent', expected: 'DENY' },
  { id: 'R5', description: 'Verified owner Alice can read & create own workspace (incl. voiceEngine)', expected: 'ALLOW' },
  { id: 'R6', description: 'Verified owner cannot mutate ownerId on agent update', expected: 'DENY' },
  { id: 'R7', description: 'Default-deny catch-all blocks arbitrary root collection', expected: 'DENY' },
  { id: 'R8', description: 'Invalid agent industry enum is rejected', expected: 'DENY' },
  { id: 'R9', description: 'Oversized KB doc (>15,000 chars) is rejected', expected: 'DENY' },
  { id: 'R10', description: 'Invalid voiceEngine enum on workspace update is rejected', expected: 'DENY' },
  { id: 'R11', description: 'Owner Alice can create & update own slot_lock; Bob is denied', expected: 'ALLOW' },
  { id: 'R12', description: 'Owner Alice can create idempotency record; overwrite/delete is denied', expected: 'DENY' },
  { id: 'R13', description: 'Owner Alice can update authorized order dataset shard; Bob is denied', expected: 'DENY' },
];

async function run() {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;

  if (!emulatorHost) {
    console.log(`Loaded firestore.rules (${rules.length} bytes) with ${FIRESTORE_RULES_TEST_MATRIX.length} assertions.`);
    console.log('BLOCKED: FIRESTORE_EMULATOR_HOST is not set (Java 17+ / Firestore Emulator not running).');
    console.log('Run on Windows/CI with: firebase emulators:exec --only firestore "npx tsx tests/firestore-rules.test.ts"');
    process.exitCode = 2;
    return;
  }

  // Dynamic import so repo lint/build passes even before installing @firebase/rules-unit-testing locally
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let rut: any;
  try {
    // @ts-ignore Optional dev dependency installed when running emulator suite locally
    rut = await import('@firebase/rules-unit-testing');
  } catch {
    console.error('Missing package: @firebase/rules-unit-testing. Install with: npm i -D @firebase/rules-unit-testing');
    process.exit(1);
  }

  const { initializeTestEnvironment, assertFails, assertSucceeds } = rut;
  const [host, portStr] = emulatorHost.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'voxdesk-rules-test',
    firestore: { rules, host, port: Number(portStr || 8080) },
  });

  const now = new Date().toISOString();
  const baseWorkspace = {
    ownerId: 'alice',
    workspaceName: 'Alice Support',
    defaultLanguage: 'auto',
    recordingConsentRequired: true,
    strictPrivacyGuard: true,
    voiceEngine: 'gemini_live',
    seeded: true,
    createdAt: now,
    updatedAt: now,
  };
  const baseAgent = {
    id: 'a1',
    ownerId: 'alice',
    name: 'Priya',
    businessName: 'ShopDemo',
    industry: 'ecommerce',
    voiceName: 'Zephyr',
    voiceGender: 'female',
    language: 'auto',
    systemPrompt: 'Helpful synthetic agent.',
    createdAt: now,
    updatedAt: now,
  };

  let passed = 0;
  let failed = 0;
  const record = async (id: string, desc: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed += 1;
      console.log(`PASS [${id}] ${desc}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL [${id}] ${desc}:`, err instanceof Error ? err.message : err);
    }
  };

  try {
    await testEnv.withSecurityRulesDisabled(async (ctx: { firestore: () => unknown }) => {
      // Seed baseline documents using compat API exposed by rules-unit-testing
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = ctx.firestore() as any;
      await db.doc('users/alice').set(baseWorkspace);
      await db.doc('users/alice/agents/a1').set(baseAgent);
      await db.doc('users/alice/datasets/ecommerce_orders_a').set({
        ownerId: 'alice',
        kind: 'ecommerce_orders',
        items: [{ id: 'ORD-10001', status: 'processing' }],
        updatedAt: now,
      });
    });

    const unauthDb = testEnv.unauthenticatedContext().firestore();
    const aliceVerified = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true }).firestore();
    const aliceUnverified = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: false }).firestore();
    const bobVerified = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true }).firestore();

    await record('R1', 'Unauthenticated user cannot read tenant workspace', () =>
      assertFails(unauthDb.doc('users/alice').get())
    );
    await record('R2', 'Cross-tenant user Bob cannot read Alice agents', () =>
      assertFails(bobVerified.doc('users/alice/agents/a1').get())
    );
    await record('R3', 'Cross-tenant user Bob cannot list Alice calls', () =>
      assertFails(bobVerified.collection('users/alice/calls').get())
    );
    await record('R4', 'Unverified email owner cannot create agent', () =>
      assertFails(aliceUnverified.doc('users/alice/agents/a_unv').set({ ...baseAgent, id: 'a_unv' }))
    );
    await record('R5', 'Verified owner Alice can read & update own workspace (voiceEngine)', async () => {
      await assertSucceeds(aliceVerified.doc('users/alice').get());
      await assertSucceeds(aliceVerified.doc('users/alice').update({ voiceEngine: 'local_engine', updatedAt: now }));
    });
    await record('R6', 'Verified owner cannot mutate ownerId on agent update', () =>
      assertFails(aliceVerified.doc('users/alice/agents/a1').update({ ownerId: 'bob', updatedAt: now }))
    );
    await record('R7', 'Default-deny catch-all blocks arbitrary root collection', () =>
      assertFails(aliceVerified.doc('global_secrets/key1').get())
    );
    await record('R8', 'Invalid agent industry enum is rejected', () =>
      assertFails(aliceVerified.doc('users/alice/agents/a2').set({ ...baseAgent, id: 'a2', industry: 'crypto' }))
    );
    await record('R9', 'Oversized KB doc (>15,000 chars) is rejected', () =>
      assertFails(
        aliceVerified.doc('users/alice/knowledge/k1').set({
          id: 'k1',
          ownerId: 'alice',
          title: 'Too Big',
          sourceType: 'manual',
          category: 'general',
          content: 'x'.repeat(16000),
          charCount: 16000,
          createdAt: now,
        })
      )
    );
    await record('R10', 'Invalid voiceEngine enum on workspace update is rejected', () =>
      assertFails(aliceVerified.doc('users/alice').update({ voiceEngine: 'unknown_engine', updatedAt: now }))
    );
    await record('R11', 'Owner Alice can create/update own slot_lock; Bob is denied', async () => {
      await assertSucceeds(
        aliceVerified.doc('users/alice/slot_locks/DOC-01_2026-12-30_10-00').set({
          ownerId: 'alice',
          appointmentId: 'APT-1',
          active: true,
          updatedAt: now,
        })
      );
      await assertFails(
        bobVerified.doc('users/alice/slot_locks/DOC-01_2026-12-30_10-00').set({
          ownerId: 'alice',
          appointmentId: 'APT-EVIL',
          active: true,
          updatedAt: now,
        })
      );
    });
    await record('R12', 'Owner Alice can create idempotency record once; overwrite/delete is denied', async () => {
      const ref = aliceVerified.doc('users/alice/idempotency/ord_ORD-10001_cancel');
      await assertSucceeds(ref.set({ ownerId: 'alice', targetId: 'ORD-10001', createdAt: now }));
      await assertFails(ref.update({ targetId: 'ORD-99999' }));
      await assertFails(ref.delete());
    });
    await record('R13', 'Owner Alice can update order dataset shard; Bob is denied', async () => {
      await assertSucceeds(
        aliceVerified.doc('users/alice/datasets/ecommerce_orders_a').update({
          items: [{ id: 'ORD-10001', status: 'cancelled' }],
          updatedAt: now,
        })
      );
      await assertFails(
        bobVerified.doc('users/alice/datasets/ecommerce_orders_a').update({
          items: [{ id: 'ORD-10001', status: 'hacked' }],
          updatedAt: now,
        })
      );
    });
  } finally {
    await testEnv.cleanup();
  }

  console.log(`\nFirestore Rules Emulator Suite: ${passed}/${passed + failed} PASSED`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
