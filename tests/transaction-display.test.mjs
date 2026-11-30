import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toAccountTransaction } from '../lib/transaction-display.ts'

const transaction = (overrides = {}) => ({
  transaction_id: 'tx-001',
  amount: '20.00',
  transaction_type: 'charge',
  status: 'completed',
  created_at: '2026-11-29T08:30:00Z',
  ...overrides,
})

test('transaction IDs come from the RPC transaction_id field (used as React keys)', () => {
  const a = toAccountTransaction(transaction())
  const b = toAccountTransaction(transaction({ transaction_id: 'tx-002' }))
  assert.equal(a.id, 'tx-001')
  assert.equal(b.id, 'tx-002')
  assert.notEqual(a.id, b.id)
})

test('completed charge and insurance transactions are labeled as paid', () => {
  const { title, status, subtitle } = toAccountTransaction(transaction())
  assert.deepEqual({ title, status, subtitle }, {
    title: 'Booking payment', status: 'Paid', subtitle: '$20 · 2026-11-29',
  })
  const insurance = toAccountTransaction(transaction({ transaction_type: 'insurance' }))
  assert.equal(insurance.title, 'Cancellation insurance')
  assert.equal(insurance.status, 'Paid')
})

test('completed credits are displayed as points refunds, not another payment', () => {
  const credited = toAccountTransaction(transaction({ transaction_type: 'credit', amount: '132.50' }))
  assert.equal(credited.title, 'Refund as points')
  assert.equal(credited.status, 'Credited as points')
  assert.match(credited.subtitle, /\$132\.50/)
})

test('legacy refunds are distinct from points credits and pending credits stay pending', () => {
  const refund = toAccountTransaction(transaction({ transaction_type: 'refund' }))
  assert.equal(refund.status, 'Refunded')
  assert.equal(toAccountTransaction(transaction({ transaction_type: 'credit', status: 'pending' })).status, 'pending')
})
