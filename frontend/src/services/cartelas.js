import {
  arrayRemove, arrayUnion, collection, deleteField, doc, getDoc, getDocs, limit, onSnapshot,
  orderBy, query, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore'
import { db } from './firebase'
import { TAMANHO_BLOCO, blocoDe, faixasDe, formatarFaixas, ultimaCartela } from '../utils/conferencia'

// bingos/{id}/cartelas/{bloco}      { inicio, cartelas: { [numero]: number[24] } }
// bingos/{id}/conferencia/vendas    { vendidas: number[] }
// bingos/{id}/vendas/{bloco}        { vendas: { [numero]: comprador } }  gravado pelo back-end
// bingos/{id}/conferencia/sorteio   { ordem: { [pedra]: posição }, anterior? }
//
// Sem internet, o Firestore aplica a escrita aqui na hora e envia quando a conexão
// volta, mas a promessa só termina no envio. Por isso marcações não são aguardadas.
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

export async function listarBingos() {
  const snap = await getDocs(query(collection(db, 'bingos'), orderBy('createdAt', 'desc')))
  return snap.docs.map(comId)
}

export async function buscarIdMaisRecente() {
  const snap = await getDocs(query(collection(db, 'bingos'), orderBy('createdAt', 'desc'), limit(1)))
  return snap.docs[0]?.id ?? null
}

/** `aoMudar(bingo | null, { doDisco })`: responde do disco na hora, mesmo sem internet. */
export const ouvirBingo = (id, aoMudar, aoFalhar) =>
  onSnapshot(refBingo(id), s => aoMudar(s.exists() ? comId(s) : null, { doDisco: s.metadata.fromCache }), aoFalhar)

export const buscarCartelas = async (id) => juntarBlocos(await getDocs(refBlocos(id)))

/** Acompanha em tempo real tudo o que a conferência usa. Devolve a função que encerra. */
export function ouvirConferencia(id, { aoMudar, aoFalhar }) {
  const comEstado = { includeMetadataChanges: true }
  const salvo = ({ metadata }) => !metadata.fromCache && !metadata.hasPendingWrites
  const encerrar = [
    onSnapshot(refBlocos(id), comEstado, s => aoMudar({ cartelas: juntarBlocos(s), cartelasSalvas: salvo(s) }), aoFalhar),
    onSnapshot(refVendas(id), comEstado,
      s => aoMudar({
        vendidas: new Set(s.data()?.vendidas),
        vendasSalvas: salvo(s),
      }), aoFalhar),
    onSnapshot(refSorteio(id), comEstado, s => aoMudar({
      ordem: s.data()?.ordem || {},
      anterior: s.data()?.anterior || null,
      sorteioSalvo: salvo(s),
      // Sem internet e sem cópia no disco: pode haver sorteio que este aparelho não conhece.
      sorteioDesconhecido: s.metadata.fromCache && !s.exists(),
    }), aoFalhar),
  ]
  return () => encerrar.forEach(f => f())
}

const refCompradores = (id, bloco) => doc(db, 'bingos', id, 'vendas', String(bloco))

function porBloco(numeros) {
  const blocos = new Map()
  for (const n of numeros) blocos.set(blocoDe(n), [...(blocos.get(blocoDe(n)) || []), n])
  return blocos
}

/** Marcar não pede comprador; desmarcar apaga o cadastro dele, se houver. */
export function marcarVendas(id, numeros, vendida) {
  const lote = writeBatch(db)
  lote.set(refVendas(id), { vendidas: vendida ? arrayUnion(...numeros) : arrayRemove(...numeros) }, { merge: true })
  if (!vendida) {
    for (const [bloco, doBloco] of porBloco(numeros))
      lote.set(refCompradores(id, bloco), { vendas: Object.fromEntries(doBloco.map(n => [n, deleteField()])) }, { merge: true })
  }
  return lote.commit()
}

export async function buscarCompradores(id, numeros) {
  const achados = await Promise.all([...porBloco(numeros)].map(async ([bloco, doBloco]) => {
    const vendas = (await getDoc(refCompradores(id, bloco))).data()?.vendas || {}
    return doBloco.filter(n => vendas[n]).map(n => ({ numero: n, nome: vendas[n].nome }))
  }))
  return achados.flat()
}

const mudarOrdem = (id, mudancas) => setDoc(refSorteio(id), { ordem: mudancas }, { merge: true })
export const marcarPedra = (id, pedra, posicao) => mudarOrdem(id, { [pedra]: posicao })
export const desmarcarPedra = (id, pedra) => mudarOrdem(id, { [pedra]: deleteField() })
/** Zerar guarda o sorteio que havia, para poder desfazer. */
export const zerarSorteio = (id, ordem) => setDoc(refSorteio(id), { ordem: {}, anterior: ordem })
export const restaurarSorteio = (id, anterior) => setDoc(refSorteio(id), { ordem: anterior })

/** Grava cartelas em um bingo, por cima das de mesmo número. Devolve o que mudou no bingo. */
export async function salvarCartelas(bingo, cartelas) {
  exigirInternet()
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

  const anterior = ultimaCartela(bingo)
  const mudancas = { totalCartelas: Math.max(anterior, ...cartelas.keys()), ...(anterior === 0 && { numerosSalvos: true }) }
  await updateDoc(refBingo(bingo.id), mudancas)
  return mudancas
}

/**
 * Copia cartelas de um bingo para outro, com o mesmo número e os mesmos 24 números
 * do papel. As vendas não vão junto: cada bingo tem as suas.
 */
export function vincularCartelas(destino, cartelasDoDestino, escolhidas) {
  const conflitos = [...escolhidas.keys()].filter(n => cartelasDoDestino.has(n)
    ? String(cartelasDoDestino.get(n)) !== String(escolhidas.get(n))
    : !destino.numerosSalvos && n <= ultimaCartela(destino))
  if (conflitos.length) {
    throw new Error(`Este bingo já tem outras cartelas com estes números: ${formatarFaixas(faixasDe(conflitos))}. ` +
      'Duas cartelas diferentes com o mesmo número não podem jogar juntas.')
  }
  return salvarCartelas(destino, escolhidas)
}

function exigirInternet() {
  if (!navigator.onLine) throw Object.assign(new Error('Sem internet'), { code: 'unavailable' })
}

/**
 * Cartelas impressas antes de o sistema salvar os números sairiam com números
 * novos, diferentes do papel. Pergunta antes de deixar isso acontecer.
 */
export async function confirmarReimpressao(bingo, inicio, fim) {
  if (bingo.numerosSalvos) return true
  const ultima = Math.min(fim, ultimaCartela(bingo))
  if (inicio > ultima) return true
  let faltam = true
  try {
    const cartelas = await buscarCartelas(bingo.id)
    faltam = Array.from({ length: ultima - inicio + 1 }, (_, i) => inicio + i).some(n => !cartelas.has(n))
  } catch (err) {
    console.warn('Não foi possível verificar os números salvos:', err)
  }
  return !faltam || window.confirm(
    `Não encontrei os números salvos de todas as cartelas de ${inicio} a ${ultima}.\n\n` +
    'Se elas já foram impressas, este PDF vai sair com números DIFERENTES dos do papel. ' +
    'Para manter os mesmos, cancele e importe o PDF original em Cartelas.\n\nGerar mesmo assim?')
}

/** O que a lista de bingos mostra de cada um. */
export async function resumirBingo(id) {
  const [cartelas, vendas] = await Promise.all([buscarCartelas(id), getDoc(refVendas(id))])
  return { cartelas, vendidas: vendas.data()?.vendidas?.length || 0 }
}

/** Apagar o bingo no Firestore não apaga as subcoleções; isto apaga. */
export async function excluirBingo(id) {
  const [blocos, compradores] = await Promise.all([getDocs(refBlocos(id)), getDocs(collection(db, 'bingos', id, 'vendas'))])
  const lote = writeBatch(db)
  blocos.forEach(b => lote.delete(b.ref))
  compradores.forEach(b => lote.delete(b.ref))
  lote.delete(refVendas(id))
  lote.delete(refSorteio(id))
  lote.delete(refBingo(id))
  await lote.commit()
}
