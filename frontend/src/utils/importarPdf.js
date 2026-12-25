import { LETRAS, cartelaValida, letraDe } from './conferencia.js'

/**
 * Recupera uma cartela do texto de uma página do PDF.
 * `itens` são os textos do pdf.js: { str, transform: [,,,, x, y], height }.
 *
 * A grade é reconhecida por conteúdo (24 números do mesmo tamanho de letra que
 * formam uma cartela válida), e não por posição fixa, para funcionar também com
 * templates personalizados. O nº da cartela é o maior texto com 4+ dígitos,
 * que no modelo é o do canhoto.
 */
export function extrairCartela(itens) {
  const textos = itens
    .map(i => ({ str: i.str.trim(), x: i.transform[4], y: i.transform[5], altura: Math.round(i.height) }))
    .filter(i => /^\d+$/.test(i.str))

  const numero = textos
    .filter(t => t.str.length >= 4 && t.str.length <= 6)
    .sort((a, b) => b.altura - a.altura)[0]
  if (!numero) return null

  const porAltura = new Map()
  for (const t of textos) {
    const n = Number(t.str)
    if (t.str.length > 2 || n < 1 || n > 75) continue
    if (!porAltura.has(t.altura)) porAltura.set(t.altura, [])
    porAltura.get(t.altura).push({ ...t, n })
  }

  for (const grupo of porAltura.values()) {
    if (grupo.length !== 24) continue
    // y do PDF cresce para cima; dentro da linha, a letra já dá a coluna.
    const linhas = []
    for (const t of grupo.sort((a, b) => b.y - a.y)) {
      const linha = linhas.at(-1)
      if (linha && Math.abs(linha[0].y - t.y) < t.altura / 2) linha.push(t)
      else linhas.push([t])
    }
    const coluna = t => LETRAS.indexOf(letraDe(t.n))
    const numeros = linhas.flatMap(l => l.sort((a, b) => coluna(a) - coluna(b))).map(t => t.n)
    if (cartelaValida(numeros)) return { numero: Number(numero.str), numeros }
  }
  return null
}

/**
 * Lê todas as cartelas de um PDF gerado pelo sistema, no próprio navegador.
 * @returns {{ cartelas: Map<number, number[]>, paginasIlegiveis: number[], repetidas: number[] }}
 */
export async function lerCartelasDoPdf(arquivo, aoProgredir) {
  const [pdfjs, { default: workerSrc }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

  // Lê do disco só os pedaços com texto: os PDFs antigos passam de 1 GB em fotos.
  const pedacos = new pdfjs.PDFDataRangeTransport(arquivo.size, null)
  let erroDeLeitura = null
  let tarefa
  pedacos.requestDataRange = (inicio, fim) => {
    arquivo.slice(inicio, fim).arrayBuffer().then(
      dados => pedacos.onDataRange(inicio, new Uint8Array(dados)),
      erro => { erroDeLeitura = erro; tarefa.destroy() })
  }
  tarefa = pdfjs.getDocument({ range: pedacos, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144 })
  try {
    const pdf = await tarefa.promise
    const cartelas = new Map()
    const paginasIlegiveis = []
    const repetidas = []
    for (let p = 1; p <= pdf.numPages; p++) {
      const pagina = await pdf.getPage(p)
      const cartela = extrairCartela((await pagina.getTextContent()).items)
      pagina.cleanup()
      if (!cartela) paginasIlegiveis.push(p)
      else if (cartelas.has(cartela.numero)) repetidas.push(cartela.numero)
      else cartelas.set(cartela.numero, cartela.numeros)
      aoProgredir?.(p, pdf.numPages)
    }
    return { cartelas, paginasIlegiveis, repetidas }
  } catch (erro) {
    throw erroDeLeitura || erro
  } finally {
    await tarefa.destroy()
  }
}
