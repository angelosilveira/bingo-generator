import test from 'node:test'
import assert from 'node:assert/strict'
import { apurar, cartelaValida, compararVendas, faixasDe, formatarFaixas, lerFaixas, letraDe, numerosDoBingo } from './conferencia.js'

// Cartela "deslocada": coluna B usa d+1..d+5, I usa d+16..d+20, etc.
function cartela(d = 0) {
  const linhas = Array.from({ length: 5 }, (_, l) => [0, 15, 30, 45, 60].map(base => base + d + l + 1))
  const numeros = linhas.flat()
  numeros.splice(12, 1)
  return numeros
}

test('letra de cada número nas bordas das colunas', () => {
  assert.equal([1, 15, 16, 30, 31, 45, 46, 60, 61, 75].map(letraDe).join(''), 'BBIINNGGOO')
})

test('valida cartela e recusa número fora da coluna ou repetido', () => {
  assert.ok(cartelaValida(cartela(3)))
  const trocada = cartela(); [trocada[0], trocada[1]] = [trocada[1], trocada[0]]
  assert.ok(!cartelaValida(trocada))
  const repetida = cartela(); repetida[5] = repetida[0]
  assert.ok(!cartelaValida(repetida))
  assert.ok(!cartelaValida(cartela().slice(1)))
})

test('conta por 2, por 1 e vencedora', () => {
  const nums = cartela()
  const cartelas = new Map([[7, nums]])
  const r = k => apurar(cartelas, [7], nums.slice(0, k))
  assert.deepEqual([r(21).porDuas, r(21).porUma], [[], []])
  assert.deepEqual(r(22).porDuas, [7])
  assert.deepEqual([r(23).porUma, r(23).porDuas], [[7], []])
  assert.deepEqual([r(24).vencedoras, r(24).bolaDaVitoria, r(24).porUma], [[7], 24, []])
})

test('cartela não vendida fica fora, mesmo completa', () => {
  const cartelas = new Map([[1, cartela(0)], [2, cartela(10)]])
  const r = apurar(cartelas, [2], cartela(0))
  assert.deepEqual(r.vencedoras, [])
  assert.equal(r.emJogo, 1)
})

test('vence só quem fecha primeiro; empate na mesma bola vale para as duas', () => {
  const cartelas = new Map([[1, cartela(0)], [2, cartela(10)], [3, cartela(0)]])
  const r = apurar(cartelas, [1, 2, 3], [...cartela(0), ...cartela(10)])
  assert.deepEqual(r.vencedoras, [1, 3])
  assert.equal(r.bolaDaVitoria, 24)
})

test('vendida sem números salvos é denunciada, não ignorada', () => {
  const r = apurar(new Map(), [9, 4], [])
  assert.deepEqual(r.semNumeros, [4, 9])
  assert.equal(r.emJogo, 0)
})

test('lê faixas digitadas de vários jeitos', () => {
  assert.deepEqual(lerFaixas('1-3, 7; 9 a 10  3', 700), [1, 2, 3, 7, 9, 10])
  assert.deepEqual(lerFaixas('0001 – 0002', 700), [1, 2])
  assert.deepEqual(lerFaixas('  ', 700), [])
  assert.throws(() => lerFaixas('1-701', 700), /passa da última/)
  assert.throws(() => lerFaixas('10-5', 700), /invertida/)
  assert.throws(() => lerFaixas('abc', 700), /Não entendi "abc"/)
})

test('resume números em faixas', () => {
  assert.equal(formatarFaixas(faixasDe([7, 3, 2, 1, 10, 11])), '1-3, 7, 10-11')
  assert.equal(formatarFaixas(faixasDe([])), '')
})

test('bingo antigo conta as cartelas sem números; o novo só tem as salvas', () => {
  const salvas = new Map([[4, []], [5, []]])
  assert.deepEqual(numerosDoBingo({ totalCartelas: 5 }, salvas), [1, 2, 3, 4, 5])
  assert.deepEqual(numerosDoBingo({ totalCartelas: 5, numerosSalvos: true }, salvas), [4, 5])
  assert.deepEqual(numerosDoBingo({ status: 'draft', quantidadeCartelas: 100 }, new Map()), [])
})

test('vendas de fora: soma as novas, retira as devolvidas e preserva as marcadas à mão', () => {
  const r = compararVendas({
    doVendas: [1, 2, 3, 999],
    vendidas: new Set([1, 4, 50]), // 4 veio da última busca e foi devolvida; 50 foi marcada aqui
    importadas: [1, 4],
    existentes: Array.from({ length: 100 }, (_, i) => i + 1),
  })
  assert.deepEqual(r, { novas: [2, 3], retiradas: [4], inexistentes: [999], soAqui: [50] })
})
