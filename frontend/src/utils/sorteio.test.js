import test from 'node:test'
import assert from 'node:assert/strict'
import { listarPedras, proximaPosicao } from './sorteio.js'

test('lista na ordem em que as pedras saíram, não na ordem numérica', () => {
  assert.deepEqual(listarPedras({ 10: 2, 75: 1, 3: 3 }), [75, 10, 3])
  assert.deepEqual(listarPedras(undefined), [])
})

test('próxima posição continua do maior, mesmo com pedra desmarcada no meio', () => {
  assert.equal(proximaPosicao(undefined), 1)
  assert.equal(proximaPosicao({ 10: 1, 20: 5 }), 6)
})

test('trocar uma pedra errada mantém a posição dela', () => {
  const { 10: posicao, ...resto } = { 75: 1, 10: 2, 3: 3 }
  assert.deepEqual(listarPedras({ ...resto, 11: posicao }), [75, 11, 3])
})

test('duas pessoas marcando na mesma posição dá sempre a mesma ordem', () => {
  assert.deepEqual(listarPedras({ 40: 7, 12: 7 }), listarPedras({ 12: 7, 40: 7 }))
})
