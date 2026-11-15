// Firestore Rules Security Verification Spec (Dirty Dozen Adversarial Suite)
// Validates structural invariants and rules guards against firestore.rules.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const rules = fs.readFileSync('firestore.rules', 'utf8');

test('Dirty Dozen & Eight Pillars rules assertions', () => {
  // Global safety net & rules_version
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match\s*\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);

  // 1. Identity spoofing guard
  assert.match(rules, /incoming\(\)\.uid\s*==\s*request\.auth\.uid/);

  // 2. Self-verification privilege escalation guard
  assert.match(rules, /incoming\(\)\.isVerified\s*==\s*false/);
  assert.match(rules, /incoming\(\)\.verifiedBadge\s*==\s*false/);
  assert.match(rules, /incoming\(\)\.goldSupplier\s*==\s*false/);

  // 3. Ghost field / shadow update guard (hasOnly)
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);

  // 4. Supplier ownership spoofing on product creation
  assert.match(rules, /get\(\/databases\/\$\(database\)\/documents\/suppliers\/\$\(incoming\(\)\.supplierId\)\)\.data\.ownerUid\s*==\s*request\.auth\.uid/);

  // 5. Unverified email write guard
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);

  // 6. PII isolation
  assert.match(rules, /match\s*\/users\/\{userId\}\/private\/\{docId\}/);

  // 7. No blanket list scraping on orders
  assert.match(rules, /match\s*\/orders\/\{orderId\}[\s\S]*allow\s+list:\s*if\s+isSignedIn\(\)\s*&&\s*\(existing\(\)\.buyerUid\s*==\s*request\.auth\.uid/);

  // 8. Terminal state locking on orders and RFQs
  assert.match(rules, /!\(existing\(\)\.status\s+in\s+\['delivered',\s*'cancelled'\]\)/);
  assert.match(rules, /!\(existing\(\)\.status\s+in\s+\['closed',\s*'awarded'\]\)/);

  // 9. Temporal integrity
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);

  // 10. ID poisoning & string size limits
  assert.match(rules, /function\s+isValidId\(id\)/);
  assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);

  // 11. Conversation participant hijack guard
  assert.match(rules, /match\s*\/messages\/\{messageId\}[\s\S]*incoming\(\)\.buyerUid\s*==\s*request\.auth\.uid\s*\|\|\s*incoming\(\)\.sellerUid\s*==\s*request\.auth\.uid/);

  // 12. Admin escalation write guard
  assert.match(rules, /match\s*\/admins\/\{userId\}[\s\S]*allow\s+list,\s*create,\s*update,\s*delete:\s*if\s+false;/);
});
