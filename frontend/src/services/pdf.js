import { juntarPdfs } from '../utils/juntarPdfs'
import { formatarFaixas } from '../utils/conferencia'

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/+$/, '')
const POR_LOTE = 100

/**
 * Gera e baixa um único PDF com as faixas pedidas, em lotes de 100 cartelas.
 * @param {{ inicio: number, fim: number }[]} faixas
 */
export async function baixarPdf(bingoId, dados, faixas, aoProgredir) {
  const lotes = faixas.flatMap(({ inicio, fim }) =>
    Array.from({ length: Math.ceil((fim - inicio + 1) / POR_LOTE) }, (_, i) => {
      const de = inicio + i * POR_LOTE
      return { inicio: de, fim: Math.min(de + POR_LOTE - 1, fim) }
    }))

  const pdfs = []
  for (const [i, lote] of lotes.entries()) {
    aoProgredir?.({ done: i, total: lotes.length, current: `${lote.inicio}–${lote.fim}` })
    const res = await fetch(`${API_URL}/api/bingo/gerar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...dados, bingoId, quantidadeCartelas: lote.fim - lote.inicio + 1, cartelajInicio: lote.inicio }),
    })
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || `Falha nas cartelas ${lote.inicio} a ${lote.fim}.`)
    pdfs.push(await res.arrayBuffer())
  }
  aoProgredir?.({ done: lotes.length, total: lotes.length, current: null })

  const url = URL.createObjectURL(new Blob([await juntarPdfs(pdfs)], { type: 'application/pdf' }))
  Object.assign(document.createElement('a'), {
    href: url,
    download: `bingo-${bingoId}-${formatarFaixas(faixas).replaceAll(', ', '_')}.pdf`,
  }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
