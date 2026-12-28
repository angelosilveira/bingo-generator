// Regras da conferência. Funções puras: nada de React nem de Firebase aqui.

// Mesmo formato gravado por backend/src/services/cartelasStore.js.
export const TAMANHO_BLOCO = 100
export const blocoDe = (numero) => Math.floor((numero - 1) / TAMANHO_BLOCO)

export const LETRAS = ['B', 'I', 'N', 'G', 'O']
export const TOTAL_NUMEROS = 75
const POR_LETRA = 15

export const letraDe = (n) => LETRAS[Math.floor((n - 1) / POR_LETRA)]
export const numerosDaLetra = (i) => Array.from({ length: POR_LETRA }, (_, k) => i * POR_LETRA + k + 1)
export const formatarCartela = (n) => String(n).padStart(4, '0')

/** Uma cartela válida, na ordem de leitura: 24 números distintos, cada um na sua coluna. */
export function cartelaValida(numeros) {
  if (!Array.isArray(numeros) || numeros.length !== 24 || new Set(numeros).size !== 24) return false
  return numeros.every((n, i) => {
    const posicao = i < 12 ? i : i + 1 // pula o LIVRE do centro
    return Number.isInteger(n) && letraDe(n) === LETRAS[posicao % 5]
  })
}

/**
 * Confere as cartelas vendidas contra os números sorteados (cartela cheia).
 *
 * Vence quem fechar com menos bolas; se duas fecham na mesma bola, há empate.
 * Quem completar depois não é vencedor.
 *
 * @param {Map<number, number[]>} cartelas  número da cartela → 24 números
 * @param {Iterable<number>} vendidas
 * @param {number[]} sorteados  na ordem do sorteio
 */
export function apurar(cartelas, vendidas, sorteados) {
  const ordem = new Map(sorteados.map((n, i) => [n, i + 1]))
  const porUma = []
  const porDuas = []
  const semNumeros = []
  let vencedoras = []
  let bolaDaVitoria = null
  let emJogo = 0

  for (const numero of vendidas) {
    const numeros = cartelas.get(numero)
    if (!numeros) { semNumeros.push(numero); continue }
    emJogo++

    let faltam = 0
    let ultimaBola = 0
    for (const n of numeros) {
      const bola = ordem.get(n)
      if (bola === undefined) faltam++
      else if (bola > ultimaBola) ultimaBola = bola
    }

    if (faltam === 1) porUma.push(numero)
    else if (faltam === 2) porDuas.push(numero)
    else if (faltam === 0) {
      if (bolaDaVitoria === null || ultimaBola < bolaDaVitoria) {
        bolaDaVitoria = ultimaBola
        vencedoras = [numero]
      } else if (ultimaBola === bolaDaVitoria) vencedoras.push(numero)
    }
  }

  const crescente = (a, b) => a - b
  return {
    emJogo,
    porUma: porUma.sort(crescente),
    porDuas: porDuas.sort(crescente),
    vencedoras: vencedoras.sort(crescente),
    bolaDaVitoria,
    semNumeros: semNumeros.sort(crescente),
  }
}

/** [1,2,3,7] → [{ inicio: 1, fim: 3 }, { inicio: 7, fim: 7 }] */
export function faixasDe(numeros) {
  const faixas = []
  for (const n of [...numeros].sort((a, b) => a - b)) {
    const ultima = faixas.at(-1)
    if (ultima && n === ultima.fim + 1) ultima.fim = n
    else faixas.push({ inicio: n, fim: n })
  }
  return faixas
}

export const formatarFaixas = (faixas) =>
  faixas.map(({ inicio, fim }) => inicio === fim ? `${inicio}` : `${inicio}-${fim}`).join(', ')

/** Maior número de cartela do bingo; a próxima geração continua daí. */
export const ultimaCartela = (bingo) =>
  bingo.totalCartelas || (bingo.status === 'done' ? Number(bingo.quantidadeCartelas) : 0) || 0

/**
 * Números das cartelas do bingo. Os criados antes de o sistema salvar os números
 * (sem `numerosSalvos`) têm cartelas impressas que só conhecemos pela contagem.
 */
export function numerosDoBingo(bingo, cartelas) {
  const numeros = new Set(cartelas.keys())
  if (!bingo.numerosSalvos) for (let n = 1; n <= ultimaCartela(bingo); n++) numeros.add(n)
  return [...numeros].sort((a, b) => a - b)
}

/**
 * Lê "1-350, 402, 410 a 420" e devolve os números, sem repetição e em ordem.
 * Lança um erro com a parte que não deu para entender, ou que passa de `maximo`.
 */
export function lerFaixas(texto, maximo) {
  const partes = texto
    .replace(/\s*(?:-|–|\ba\b|\baté\b)\s*/gi, '-')
    .split(/[\s,;]+/)
    .filter(Boolean)
  const numeros = new Set()

  for (const parte of partes) {
    const m = parte.match(/^(\d+)(?:-(\d+))?$/)
    if (!m) throw new Error(`Não entendi "${parte}". Use números e faixas, como 1-350, 402.`)
    const inicio = Number(m[1])
    const fim = Number(m[2] ?? m[1])
    if (inicio < 1 || fim < inicio) throw new Error(`A faixa "${parte}" está invertida ou começa em zero.`)
    if (fim > maximo) throw new Error(`"${parte}" passa da última cartela, que é a ${maximo}.`)
    for (let n = inicio; n <= fim; n++) numeros.add(n)
  }
  return [...numeros].sort((a, b) => a - b)
}

/**
 * O que muda aqui ao trazer as vendas do Bingo Vendas.
 *
 * Só retira o que veio de lá na busca anterior (`importadas`): cartela marcada à mão
 * neste sistema continua vendida, mesmo sem aparecer lá.
 */
export function compararVendas({ doVendas, vendidas, importadas, existentes }) {
  const la = new Set(doVendas)
  const aqui = new Set(existentes)
  return {
    novas: doVendas.filter(n => aqui.has(n) && !vendidas.has(n)),
    retiradas: importadas.filter(n => !la.has(n) && vendidas.has(n)),
    inexistentes: doVendas.filter(n => !aqui.has(n)),
    soAqui: [...vendidas].filter(n => !la.has(n) && !importadas.includes(n)).sort((a, b) => a - b),
  }
}
