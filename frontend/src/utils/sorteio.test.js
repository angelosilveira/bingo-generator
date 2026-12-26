import test from 'node:test'
import assert from 'node:assert/strict'
import { listarPedras, posicaoAoMarcar, proximaPosicao } from './sorteio.js'

test('lista na ordem em que as pedras saíram, não na ordem numérica', () => {
  assert.deepEqual(listarPedras({ 10: 2, 75: 1, 3: 3 }), [75, 10, 3])
  assert.deepEqual(listarPedras(undefined), [])
})

test('próxima posição continua do maior, mesmo com pedra desmarcada no meio', () => {
  assert.equal(proximaPosicao(undefined), 1)
  assert.equal(proximaPosicao({ 10: 1, 20: 5 }), 6)
})

test('desmarcar sem querer e marcar de novo mantém a posição', () => {
  const ordem = { 75: 1, 3: 3 }
  assert.equal(posicaoAoMarcar(10, ordem, { pedra: 10, posicao: 2 }), 2)
  assert.equal(posicaoAoMarcar(11, ordem, { pedra: 10, posicao: 2 }), 4)
  assert.equal(posicaoAoMarcar(11, ordem, null, 6), 7)
})

test('duas pessoas marcando na mesma posição dá sempre a mesma ordem', () => {
  assert.deepEqual(listarPedras({ 40: 7, 12: 7 }), listarPedras({ 12: 7, 40: 7 }))
})
