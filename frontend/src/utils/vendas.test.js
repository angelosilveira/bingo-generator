import test from 'node:test'
import assert from 'node:assert/strict'
import { filtrarVendas, lerArquivoDeVendas, mensagemParaVendedor } from './vendas.js'

const vendas = [
  { numero: 7, nome: 'Maria', telefone: '86 9999', endereco: 'Rua A', obs: '' },
  { numero: 12, nome: 'João', telefone: '86 1207', endereco: 'Rua B', obs: 'paga sábado' },
]

test('busca por número, nome, telefone e observação', () => {
  const nums = b => filtrarVendas(vendas, b).map(v => v.numero)
  assert.deepEqual(nums(''), [7, 12])
  assert.deepEqual(nums('0007'), [7])
  assert.deepEqual(nums('maria'), [7])
  assert.deepEqual(nums('sábado'), [12])
  assert.deepEqual(nums('1207'), [12])
})

test('arquivo: aceita só o que o Bingo Vendas exporta', () => {
  assert.equal(lerArquivoDeVendas('{"formato":"bingo-vendas","titulo":"X","vendas":[]}').titulo, 'X')
  assert.throws(() => lerArquivoDeVendas('{"vendas":[]}'), /não é um arquivo/)
  assert.throws(() => lerArquivoDeVendas('lixo'), /não é um arquivo/)
})

test('mensagem só leva a senha quando ela acabou de ser definida', () => {
  const base = { bingo: { premio: 'Moto', data: '2027-01-20', horario: '19:00', local: 'Clube' }, acesso: { nome: 'João', usuario: 'joao' }, link: 'https://x/vender/abc' }
  assert.match(mensagemParaVendedor({ ...base, senha: '1234' }), /Senha: 1234/)
  assert.match(mensagemParaVendedor(base), /a que combinamos/)
  assert.match(mensagemParaVendedor(base), /https:\/\/x\/vender\/abc/)
})
