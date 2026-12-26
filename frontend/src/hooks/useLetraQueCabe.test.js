import test from 'node:test'
import assert from 'node:assert/strict'
import { letraQueCabe } from './useLetraQueCabe.js'

const cabe = (total, w, h, { letra, colunas }) => {
  const linhas = Math.ceil(total / colunas)
  return letra * (colunas * 3 + (colunas - 1) * 0.25) <= w + 0.01 && letra * (linhas * 1.5 + (linhas - 1) * 0.25) <= h + 0.01
}

test('usa pelo menos 4 por linha e nunca passa da caixa', () => {
  for (const total of [1, 3, 4, 9, 14, 40]) {
    const m = letraQueCabe(total, 450, 160, 40, 4)
    assert.ok(m.colunas >= 4, `${total}: ${m.colunas} colunas`)
    assert.ok(cabe(total, 450, 160, m), `${total} não coube`)
  }
})

test('mais cartelas, letra menor, até o limite legível', () => {
  const letra = n => letraQueCabe(n, 450, 160, 40).letra
  assert.ok(letra(4) >= letra(14) && letra(14) > letra(40))
  assert.deepEqual(letraQueCabe(500, 450, 160, 40), { letra: 13, colunas: 10 })
})
