import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getCountFromServer, getDoc, getDocs, limit,
  onSnapshot, orderBy, query, runTransaction, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore'
import { db } from './firebase'
import { gerarCartela } from '../utils/bingoGenerator'
import { templateCompleto } from '../utils/cartelaHtml'
import { TAMANHO_BLOCO, blocoDe, faixasDe, formatarFaixas, numerosParaRows, rowsParaNumeros, ultimaCartela } from '../utils/conferencia'

// bingos/{id}/cartelas/{bloco}      { inicio, cartelas: { [numero]: number[24] } }
// bingos/{id}/vendas/{numero}       venda com comprador, ver services/vendas.js
// bingos/{id}/conferencia/vendas    { vendidas: number[] }  marcadas à mão, sem comprador
// bingos/{id}/conferencia/sorteio   { ordem: { [pedra]: posição }, anterior? }
//
// Sem internet, o Firestore aplica a escrita aqui na hora e envia quando a conexão
// volta, mas a promessa só termina no envio. Por isso marcações não são aguardadas.
const refBingo = (id) => doc(db, 'bingos', id)
const refBlocos = (id) => collection(db, 'bingos', id, 'cartelas')
const refVendas = (id) => doc(db, 'bingos', id, 'conferencia', 'vendas')
const refCompradores = (id) => collection(db, 'bingos', id, 'vendas')
const refTemplate = doc(db, 'config', 'template')
const refSorteio = (id) => doc(db, 'bingos', id, 'conferencia', 'sorteio')

const comId = (snap) => ({ id: snap.id, ...snap.data() })

export function juntarCompradores(snap) {
  return new Map(snap.docs.map(d => d.data()).filter(v => v.numero).map(v => [v.numero, v]))
}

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
    onSnapshot(refCompradores(id), comEstado,
      s => aoMudar({ compradores: juntarCompradores(s), compradoresSalvos: salvo(s) }), aoFalhar),
    onSnapshot(refVendas(id), comEstado,
      s => aoMudar({
        marcadas: s.data()?.vendidas || [],
        marcadasSalvas: salvo(s),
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

/** O Firestore aceita até 500 operações por lote. */
async function emLotes(itens, aplicar) {
  const envios = []
  for (let i = 0; i < itens.length; i += 400) {
    const lote = writeBatch(db)
    itens.slice(i, i + 400).forEach(item => aplicar(lote, item))
    envios.push(lote.commit())
  }
  await Promise.all(envios)
}

/** Marca como vendidas sem dizer de quem são. */
export const marcarVendidas = (id, numeros) =>
  setDoc(refVendas(id), { vendidas: arrayUnion(...numeros) }, { merge: true })

/** `comComprador`: as que têm cadastro, que é apagado junto. */
export const desmarcarVendidas = (id, numeros, comComprador) => Promise.all([
  setDoc(refVendas(id), { vendidas: arrayRemove(...numeros) }, { merge: true }),
  emLotes(comComprador, (lote, n) => lote.delete(doc(refCompradores(id), String(n)))),
])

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

  const mudancas = totaisCom(bingo, Math.max(...cartelas.keys()))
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
  const [cartelas, marcadas, compradores] = await Promise.all([
    buscarCartelas(id), getDoc(refVendas(id)), getCountFromServer(refCompradores(id)),
  ])
  return { cartelas, vendidas: (marcadas.data()?.vendidas?.length || 0) + compradores.data().count }
}

/**
 * Devolve as cartelas de `inicio` a `fim`, sorteando só as que ainda não existem.
 *
 * Uma cartela já salva NUNCA é sorteada de novo: ela pode estar impressa e vendida,
 * e a conferência depende de o número salvo ser igual ao do papel.
 */
export async function criarCartelas(id, inicio, fim) {
  exigirInternet()
  const blocos = Array.from({ length: blocoDe(fim) - blocoDe(inicio) + 1 }, (_, i) => blocoDe(inicio) + i)
  return runTransaction(db, async (tx) => {
    const bingo = (await tx.get(refBingo(id))).data()
    const lidos = await Promise.all(blocos.map(b => tx.get(doc(refBlocos(id), String(b)))))
    const salvas = new Map(blocos.map((b, i) => [b, { ...lidos[i].data()?.cartelas }]))
    const alterados = new Set()

    const cartelas = Array.from({ length: fim - inicio + 1 }, (_, i) => {
      const numero = inicio + i
      const doBloco = salvas.get(blocoDe(numero))
      if (!doBloco[numero]) {
        doBloco[numero] = rowsParaNumeros(gerarCartela())
        alterados.add(blocoDe(numero))
      }
      return { numero, rows: numerosParaRows(doBloco[numero]) }
    })

    for (const b of alterados) tx.set(doc(refBlocos(id), String(b)), { inicio: b * TAMANHO_BLOCO + 1, cartelas: salvas.get(b) })
    tx.update(refBingo(id), { status: 'done', ...totaisCom(bingo, fim) })
    return cartelas
  })
}

/**
 * Reimprimir uma faixa antiga não diminui o total. `numerosSalvos` diz que nada foi
 * impresso antes de o sistema guardar os números: a lista de cartelas está completa.
 */
function totaisCom(bingo, ultima) {
  const anterior = ultimaCartela(bingo)
  return { totalCartelas: Math.max(anterior, ultima), ...(anterior === 0 && { numerosSalvos: true }) }
}

/** Template salvo pelo organizador, ou null para usar o modelo do sistema. */
export async function buscarTemplate() {
  const html = (await getDoc(refTemplate)).data()?.html
  return templateCompleto(html) ? html : null
}
export const salvarTemplate = (html) => setDoc(refTemplate, { html, updatedAt: new Date() })
export const apagarTemplate = () => deleteDoc(refTemplate)

/** Apagar o bingo no Firestore não apaga as subcoleções; isto apaga. */
export async function excluirBingo({ id, vendedor }) {
  const [blocos, compradores] = await Promise.all([getDocs(refBlocos(id)), getDocs(refCompradores(id))])
  const refs = [...blocos.docs, ...compradores.docs].map(d => d.ref)
  if (vendedor) refs.push(doc(db, 'vendedores', vendedor.codigo))
  await emLotes([...refs, refVendas(id), refSorteio(id)], (lote, ref) => lote.delete(ref))
  await deleteDoc(refBingo(id))
}
