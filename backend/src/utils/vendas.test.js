import test from 'node:test'
import assert from 'node:assert/strict'
import { codigoDaSessao, criarFreio, criarSessao, gerarHashDaSenha, lerAcesso, lerVenda, senhaConfere, sessaoValida } from './vendas.js'

test('senha: confere a certa, recusa a errada', async () => {
  const hash = await gerarHashDaSenha('1234')
  assert.ok(!hash.includes('1234'))
  assert.equal(await senhaConfere('1234', hash), true)
  assert.equal(await senhaConfere('12345', hash), false)
})

test('sessão: vale até vencer, só para o próprio código, e cai ao trocar a senha', () => {
  const vendedor = { codigo: 'abc123', senhaHash: 'sal:hash' }
  const token = criarSessao(vendedor, 1000)
  assert.equal(codigoDaSessao(token), 'abc123')
  assert.equal(sessaoValida(token, vendedor, 2000), true)
  assert.equal(sessaoValida(token, vendedor, 1000 + 31 * 86400000), false)
  assert.equal(sessaoValida(token, { ...vendedor, senhaHash: 'sal:outro' }, 2000), false)
  assert.equal(sessaoValida(token.replace('abc123', 'xyz999'), { ...vendedor, codigo: 'xyz999' }, 2000), false)
  assert.equal(codigoDaSessao('eyJhbGciOi.qualquer.coisa'), null)
})

test('venda: limpa os textos e diz o que falta', () => {
  assert.deepEqual(lerVenda({ numero: '7', nome: ' Maria ', endereco: 'Rua X', telefone: '86', pago: true }),
    { numero: 7, venda: { nome: 'Maria', endereco: 'Rua X', telefone: '86', obs: '', pago: true } })
  assert.throws(() => lerVenda({ numero: 7, nome: 'Maria' }), /endereço, telefone/)
  assert.throws(() => lerVenda({ numero: 0, nome: 'a', endereco: 'b', telefone: 'c' }), /número/)
})

test('acesso: senha só é obrigatória na criação', () => {
  assert.equal(lerAcesso({ nome: 'João', usuario: 'Joao' }, { exigirSenha: false }).usuario, 'joao')
  assert.throws(() => lerAcesso({ nome: 'João', usuario: 'joao' }, { exigirSenha: true }), /senha/)
  assert.throws(() => lerAcesso({ nome: 'João', usuario: 'joao', senha: '12' }, { exigirSenha: true }), /4 a 100/)
})

test('freio: bloqueia após o limite e libera depois da janela', () => {
  const freio = criarFreio(2, 1000)
  freio.errou('x', 0); assert.equal(freio.bloqueado('x', 1), false)
  freio.errou('x', 1); assert.equal(freio.bloqueado('x', 2), true)
  assert.equal(freio.bloqueado('y', 2), false)
  assert.equal(freio.bloqueado('x', 1001), false)
})
