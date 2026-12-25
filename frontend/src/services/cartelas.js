import {
  arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, limit, onSnapshot,
  orderBy, query, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore'
import { db } from './firebase'
import { TAMANHO_BLOCO, blocoDe } from '../utils/conferencia'

// bingos/{id}/cartelas/{bloco}      { inicio, cartelas: { [numero]: number[24] } }
// bingos/{id}/conferencia/vendas    { vendidas: number[] }
// bingos/{id}/conferencia/sorteio   { sorteados: number[] }  na ordem do sorteio
const refBingo = (id) => doc(db, 'bingos', id)
const refBlocos = (id) => collection(db, 'bingos', id, 'cartelas')
const refVendas = (id) => doc(db, 'bingos', id, 'conferencia', 'vendas')
const refSorteio = (id) => doc(db, 'bingos', id, 'conferencia', 'sorteio')

const comId = (snap) => ({ id: snap.id, ...snap.data() })

function juntarBlocos(snap) {
  const cartelas = new Map()
  snap.forEach(bloco => {
    for (const [numero, numeros] of Object.entries(bloco.data().cartelas || {}))
      cartelas.set(Number(numero), numeros)
  })
  return cartelas
}

export async function buscarBingo(id) {
  const snap = await getDoc(refBingo(id))
  return snap.exists() ? comId(snap) : null
}

export async function buscarBingoMaisRecente() {
  const snap = await getDocs(query(collection(db, 'bingos'), orderBy('createdAt', 'desc'), limit(1)))
  return snap.empty ? null : comId(snap.docs[0])
}

/** Acompanha em tempo real tudo o que a conferência usa. Devolve a função que encerra. */
export function ouvirConferencia(id, { aoMudar, aoFalhar }) {
  const encerrar = [
    onSnapshot(refBlocos(id), s => aoMudar({ cartelas: juntarBlocos(s) }), aoFalhar),
    onSnapshot(refVendas(id), s => aoMudar({ vendidas: new Set(s.data()?.vendidas) }), aoFalhar),
    onSnapshot(refSorteio(id), s => aoMudar({ sorteados: s.data()?.sorteados || [] }), aoFalhar),
  ]
  return () => encerrar.forEach(f => f())
}

export const marcarVendas = (id, numeros, vendida) =>
  setDoc(refVendas(id), { vendidas: vendida ? arrayUnion(...numeros) : arrayRemove(...numeros) }, { merge: true })

export const marcarSorteado = (id, numero, sorteado) =>
  setDoc(refSorteio(id), { sorteados: sorteado ? arrayUnion(numero) : arrayRemove(numero) }, { merge: true })

export const zerarSorteio = (id) => setDoc(refSorteio(id), { sorteados: [] })

/** Grava os números lidos do PDF impresso por cima dos que houver. */
export async function salvarCartelasImportadas(bingo, cartelas) {
  const blocos = new Map()
  for (const [numero, numeros] of cartelas) {
    const b = blocoDe(numero)
    if (!blocos.has(b)) blocos.set(b, {})
    blocos.get(b)[numero] = numeros
  }
  const lote = writeBatch(db)
  for (const [b, doBloco] of blocos)
    lote.set(doc(refBlocos(bingo.id), String(b)), { inicio: b * TAMANHO_BLOCO + 1, cartelas: doBloco }, { merge: true })
  await lote.commit()

  const ultima = Math.max(...cartelas.keys())
  if (ultima > (bingo.totalCartelas || 0)) await updateDoc(refBingo(bingo.id), { totalCartelas: ultima })
}

/**
 * Cartelas já impressas antes de o sistema salvar os números sairiam com números
 * novos, diferentes do papel. Pergunta antes de deixar isso acontecer.
 */
export async function confirmarReimpressao(id, inicio, fim) {
  let faltam = true
  try {
    const cartelas = juntarBlocos(await getDocs(refBlocos(id)))
    faltam = Array.from({ length: Math.max(0, fim - inicio + 1) }, (_, i) => inicio + i).some(n => !cartelas.has(n))
  } catch (err) {
    console.warn('Não foi possível verificar os números salvos:', err)
  }
  return !faltam || window.confirm(
    `Não encontrei os números salvos de todas as cartelas de ${inicio} a ${fim}.\n\n` +
    'Se elas já foram impressas, este PDF vai sair com números DIFERENTES dos do papel. ' +
    'Para manter os mesmos, cancele e importe o PDF original em Cartelas.\n\nGerar mesmo assim?')
}

/** Apagar o bingo no Firestore não apaga as subcoleções; isto apaga. */
export async function excluirBingo(id) {
  const blocos = await getDocs(refBlocos(id))
  const lote = writeBatch(db)
  blocos.forEach(b => lote.delete(b.ref))
  lote.delete(refVendas(id))
  lote.delete(refSorteio(id))
  lote.delete(refBingo(id))
  await lote.commit()
}
