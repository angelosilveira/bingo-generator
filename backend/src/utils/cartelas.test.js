import test from 'node:test'
import assert from 'node:assert/strict'
import { gerarCartela } from '../services/bingoGenerator.js'
import { blocosDaFaixa, numerosParaRows, rowsParaNumeros } from './cartelas.js'

test('salvar e recuperar uma cartela devolve a mesma matriz', () => {
  const rows = gerarCartela()
  const numeros = rowsParaNumeros(rows)
  assert.equal(numeros.length, 24)
  assert.deepEqual(numerosParaRows(numeros), rows)
})

test('blocos de 100, inclusive quando a faixa cruza dois blocos', () => {
  assert.deepEqual(blocosDaFaixa(1, 100), [0])
  assert.deepEqual(blocosDaFaixa(101, 1), [1])
  assert.deepEqual(blocosDaFaixa(51, 100), [0, 1])
  assert.deepEqual(blocosDaFaixa(1, 700), [0, 1, 2, 3, 4, 5, 6])
})
