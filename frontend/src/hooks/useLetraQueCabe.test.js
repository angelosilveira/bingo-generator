import test from 'node:test'
import assert from 'node:assert/strict'
import { letraQueCabe } from './useLetraQueCabe.js'

test('poucas cartelas usam a letra maior; muitas encolhem até o limite legível', () => {
  assert.equal(letraQueCabe(1, 300, 150, 30), 30)
  const nove = letraQueCabe(9, 300, 150, 30)
  assert.ok(nove >= 20 && nove <= 30)
  assert.ok(letraQueCabe(30, 300, 150, 30) < nove)
  assert.equal(letraQueCabe(500, 300, 150, 30), 13)
})
