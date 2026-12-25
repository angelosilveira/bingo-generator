import { db } from './firebase.js'
import { gerarCartela } from './bingoGenerator.js'
import { TAMANHO_BLOCO, blocoDe, blocosDaFaixa, numerosParaRows, rowsParaNumeros } from '../utils/cartelas.js'

/**
 * Devolve as cartelas da faixa pedida, criando só as que ainda não existem.
 *
 * Uma cartela já salva NUNCA é sorteada de novo: ela pode estar impressa e vendida,
 * e a conferência depende de o número salvo ser igual ao do papel.
 *
 * Ficam em bingos/{id}/cartelas/{bloco}, 100 por documento (o doc do bingo já
 * carrega as fotos em base64 e está perto do limite de 1 MB do Firestore).
 */
export async function obterCartelas(bingoId, inicio, quantidade) {
  const colecao = db.collection('bingos').doc(bingoId).collection('cartelas')
  const blocos = blocosDaFaixa(inicio, quantidade)

  return db.runTransaction(async (tx) => {
    const refs = blocos.map(b => colecao.doc(String(b)))
    const snaps = await tx.getAll(...refs)
    const salvas = new Map(blocos.map((b, i) => [b, { ...(snaps[i].data()?.cartelas || {}) }]))
    const alterados = new Set()

    const cartelas = Array.from({ length: quantidade }, (_, i) => {
      const numero = inicio + i
      const bloco = blocoDe(numero)
      const doBloco = salvas.get(bloco)
      if (!doBloco[numero]) {
        doBloco[numero] = rowsParaNumeros(gerarCartela())
        alterados.add(bloco)
      }
      return { numero, rows: numerosParaRows(doBloco[numero]) }
    })

    for (const bloco of alterados)
      tx.set(colecao.doc(String(bloco)), { inicio: bloco * TAMANHO_BLOCO + 1, cartelas: salvas.get(bloco) })

    return cartelas
  })
}
