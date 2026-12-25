// O mesmo formato é lido e escrito em frontend/src/utils/conferencia.js.
export const TAMANHO_BLOCO = 100

export const blocoDe = (numero) => Math.floor((numero - 1) / TAMANHO_BLOCO)

export function blocosDaFaixa(inicio, quantidade) {
  const primeiro = blocoDe(inicio)
  const ultimo = blocoDe(inicio + quantidade - 1)
  return Array.from({ length: ultimo - primeiro + 1 }, (_, i) => primeiro + i)
}

/** Matriz 5x5 → 24 números na ordem de leitura (linha a linha, sem o LIVRE). */
export const rowsParaNumeros = (rows) => rows.flat().filter(c => !c.free).map(c => c.value)

/** 24 números na ordem de leitura → matriz 5x5 com o LIVRE no centro. */
export function numerosParaRows(numeros) {
  const celulas = numeros.map(value => ({ value, free: false }))
  celulas.splice(12, 0, { value: 'FREE', free: true })
  return Array.from({ length: 5 }, (_, i) => celulas.slice(i * 5, i * 5 + 5))
}
