import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveRole, accountLabel } from '../lib/account/role.ts'
const base = { signedIn: true, accountType: null, readFailed: false }
test('signed-out status ignores the stored type', () => assert.equal(resolveRole({ ...base, signedIn: false, accountType: 'business' }), 'signed-out'))
test('a failed database read cannot grant access', () => {
  assert.equal(resolveRole({ ...base, readFailed: true }), 'unknown')
  assert.equal(resolveRole({ ...base, accountType: 'business', readFailed: true }), 'unknown')
})
test('only the saved account type determines the role', () => {
  assert.equal(resolveRole({ ...base, accountType: 'business' }), 'business')
  assert.equal(resolveRole({ ...base, accountType: 'personal' }), 'personal')
  assert.equal(resolveRole(base), 'unchosen')
})
test('account labels remain consistent', () => {
  assert.equal(accountLabel('personal'), 'Personal account')
  assert.equal(accountLabel('business'), 'Business account')
  assert.equal(accountLabel('unchosen'), null)
  assert.equal(accountLabel('unknown'), null)
  assert.equal(accountLabel('signed-out'), null)
})
