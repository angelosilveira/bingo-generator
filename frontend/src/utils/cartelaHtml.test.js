import test from 'node:test'
import assert from 'node:assert/strict'
import { gerarCartela } from './bingoGenerator.js'
import { TEMPLATE_PADRAO, montarCartela, templateCompleto } from './cartelaHtml.js'
import { cartelaValida, numerosParaRows, rowsParaNumeros } from './conferencia.js'

const bingo = { premio: 'TV 55" <b>', local: 'Clube & Cia', data: '2027-01-17', horario: '19:00', valorCartela: 'R$ 10,00', contato: '86' }

test('cartela sorteada é válida, e salvar e recuperar devolve a mesma', () => {
  const rows = gerarCartela()
  assert.ok(cartelaValida(rowsParaNumeros(rows)))
  assert.deepEqual(numerosParaRows(rowsParaNumeros(rows)), rows)
})

test('modelo do sistema: 24 números, LIVRE, nº e textos escapados', () => {
  const html = montarCartela({ numero: 7, rows: gerarCartela(), bingo })
  assert.equal(html.match(/<div class="cell">\d+<\/div>/g).length, 24)
  assert.match(html, /LIVRE/)
  assert.match(html, /<strong>0007<\/strong>/)
  assert.match(html, /TV 55&quot; &lt;b&gt;/)
  assert.match(html, /17\/01\/2027/)
  assert.ok(!/undefined|\$\{/.test(html))
})

test('template do organizador: troca os campos e não interpreta "$&" do texto', () => {
  const template = '{{NUMERO}}|{{PREMIO}}|{{DATA}}|{{HORARIO}}|{{LOCAL}}|{{VALOR}}|{{CONTATO}}|{{TABELA}}|{{OUTRO}}'
  assert.ok(templateCompleto(template))
  assert.ok(!templateCompleto('{{NUMERO}}'))
  const html = montarCartela({ numero: 12, rows: gerarCartela(), bingo: { ...bingo, premio: 'A $& B' }, template })
  assert.ok(html.startsWith('0012|A $&amp; B|17/01/2027|19:00|Clube &amp; Cia|R$ 10,00|86|'))
  assert.ok(html.endsWith('|{{OUTRO}}'))
})

test('template padrão do editor gera a mesma cartela do modelo do sistema', () => {
  assert.ok(templateCompleto(TEMPLATE_PADRAO))
  const dados = { numero: 9, rows: gerarCartela(), bingo }
  assert.equal(montarCartela({ ...dados, template: TEMPLATE_PADRAO }), montarCartela(dados))
})
