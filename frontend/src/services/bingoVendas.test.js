import test from 'node:test'
import assert from 'node:assert/strict'
import { lerLinkDeVendas } from './bingoVendas.js'

const caminho = '/api/conferencia/ab12cd34/' + 'a'.repeat(32)

test('aceita só o link de conferência, por https', () => {
  assert.equal(lerLinkDeVendas(`  https://vendas.exemplo.app${caminho}?x=1 `), `https://vendas.exemplo.app${caminho}`)
  assert.equal(lerLinkDeVendas(`http://localhost:3000${caminho}`), `http://localhost:3000${caminho}`)
  assert.throws(() => lerLinkDeVendas(`http://vendas.exemplo.app${caminho}`), /https/)
  assert.throws(() => lerLinkDeVendas('https://vendas.exemplo.app/#/b/ab12cd34'), /Ligar à conferência/)
  assert.throws(() => lerLinkDeVendas('vendas'), /link completo/)
})
