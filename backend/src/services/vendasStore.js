import { FieldValue } from 'firebase-admin/firestore'
import { db } from './firebase.js'
import { blocoDe } from '../utils/cartelas.js'
import { ErroDeVenda, gerarHashDaSenha, novoCodigo } from '../utils/vendas.js'

// bingos/{id}/vendas/{bloco}       { vendas: { [numero]: { nome, endereco, telefone, obs, pago, em } } }
// bingos/{id}/conferencia/vendas   { vendidas: number[] }  é o que a conferência usa, sem dados pessoais
// vendedores/{codigo}              { bingoId, nome, usuario, senhaHash }  as regras não deixam o navegador ler
//
// Cem vendas por documento: abrir a lista lê 7 documentos, e não 700.
const refBingo = (id) => db.collection('bingos').doc(id)
const refBloco = (id, numero) => refBingo(id).collection('vendas').doc(String(blocoDe(numero)))
const refVendidas = (id) => refBingo(id).collection('conferencia').doc('vendas')
const refSorteio = (id) => refBingo(id).collection('conferencia').doc('sorteio')
const refVendedor = (codigo) => db.collection('vendedores').doc(codigo)

// Sem as fotos em base64, que deixam o documento com centenas de KB.
const CAMPOS = ['premio', 'data', 'horario', 'local', 'valorCartela', 'contato', 'status', 'quantidadeCartelas', 'totalCartelas', 'numerosSalvos', 'vendedor']

export async function buscarBingo(id) {
  const [snap] = await db.getAll(refBingo(id), { fieldMask: CAMPOS })
  if (!snap.exists) throw new ErroDeVenda(404, 'Bingo não encontrado.')
  return snap.data()
}

export async function buscarVendedor(codigo) {
  const snap = await refVendedor(codigo).get()
  return snap.exists ? { codigo, ...snap.data() } : null
}

// Bingos antigos têm cartelas impressas sem números salvos: valem de 1 até o total.
const totalSemNumeros = (b) => b.numerosSalvos ? 0
  : b.totalCartelas || (b.status === 'done' ? Number(b.quantidadeCartelas) : 0) || 0

const sorteioComecou = (snap) => Object.keys(snap.data()?.ordem || {}).length > 0

export async function listarVendas(id) {
  const [bingo, cartelas, blocos, vendidas, sorteio] = await Promise.all([
    buscarBingo(id), refBingo(id).collection('cartelas').get(), refBingo(id).collection('vendas').get(),
    refVendidas(id).get(), refSorteio(id).get(),
  ])
  const numeros = new Set(Array.from({ length: totalSemNumeros(bingo) }, (_, i) => i + 1))
  cartelas.forEach(b => Object.keys(b.data().cartelas || {}).forEach(n => numeros.add(Number(n))))
  const vendas = blocos.docs.flatMap(b => Object.entries(b.data().vendas || {}))
    .map(([numero, { em, ...v }]) => ({ numero: Number(numero), ...v }))
    .sort((a, b) => a.numero - b.numero)
  const comComprador = new Set(vendas.map(v => v.numero))
  return {
    bingo: { id, premio: bingo.premio, data: bingo.data, horario: bingo.horario, local: bingo.local, valorCartela: bingo.valorCartela, vendedor: bingo.vendedor || null },
    cartelas: [...numeros].sort((a, b) => a - b),
    vendas,
    semComprador: (vendidas.data()?.vendidas || []).filter(n => !comComprador.has(n)).sort((a, b) => a - b),
    sorteioComecou: sorteioComecou(sorteio),
  }
}

/** Depois da primeira pedra, vender ou desfazer venda mudaria quem concorre. */
function exigirAntesDoSorteio(sorteio, organizador) {
  if (!organizador && sorteioComecou(sorteio))
    throw new ErroDeVenda(409, 'O sorteio já começou. As vendas deste bingo estão encerradas.')
}

export async function registrarVenda(id, numero, venda, { organizador }) {
  const bingo = await buscarBingo(id)
  const refCartela = refBingo(id).collection('cartelas').doc(String(blocoDe(numero)))
  await db.runTransaction(async tx => {
    const [cartela, bloco, vendidas, sorteio] = await tx.getAll(refCartela, refBloco(id, numero), refVendidas(id), refSorteio(id))
    if (!cartela.data()?.cartelas?.[numero] && numero > totalSemNumeros(bingo))
      throw new ErroDeVenda(400, `A cartela ${numero} não existe neste bingo.`)
    const existente = bloco.data()?.vendas?.[numero]
    if (existente) throw new ErroDeVenda(409, `A cartela ${numero} já foi vendida para ${existente.nome}.`)
    // O organizador pode completar o cadastro de uma cartela que ele marcou como vendida.
    if (!organizador && vendidas.data()?.vendidas?.includes(numero))
      throw new ErroDeVenda(409, `A cartela ${numero} já foi marcada como vendida pelo organizador.`)
    exigirAntesDoSorteio(sorteio, organizador)
    tx.set(bloco.ref, { vendas: { [numero]: { ...venda, em: new Date() } } }, { merge: true })
    tx.set(vendidas.ref, { vendidas: FieldValue.arrayUnion(numero) }, { merge: true })
  })
}

export async function marcarPagamento(id, numero, pago) {
  await db.runTransaction(async tx => {
    const bloco = await tx.get(refBloco(id, numero))
    if (!bloco.data()?.vendas?.[numero]) throw new ErroDeVenda(404, 'Esta cartela não está registrada como vendida.')
    tx.update(bloco.ref, { [`vendas.${numero}.pago`]: pago })
  })
}

export async function desfazerVenda(id, numero, { organizador }) {
  await db.runTransaction(async tx => {
    const [bloco, sorteio] = await tx.getAll(refBloco(id, numero), refSorteio(id))
    if (!bloco.data()?.vendas?.[numero]) throw new ErroDeVenda(404, 'Esta cartela não está registrada como vendida.')
    exigirAntesDoSorteio(sorteio, organizador)
    tx.update(bloco.ref, { [`vendas.${numero}`]: FieldValue.delete() })
    tx.set(refVendidas(id), { vendidas: FieldValue.arrayRemove(numero) }, { merge: true })
  })
}

/**
 * Traz vendas de um arquivo do antigo Bingo Vendas. Não troca o que já está aqui:
 * devolve o que ficou de fora para o organizador resolver.
 */
export async function importarVendas(id, lista) {
  const atual = await listarVendas(id)
  const existem = new Set(atual.cartelas)
  const jaVendidas = new Set(atual.vendas.map(v => v.numero))
  const resultado = { importadas: [], jaVendidas: [], inexistentes: [] }
  const blocos = new Map()
  for (const { numero, venda } of lista) {
    if (!existem.has(numero)) { resultado.inexistentes.push(numero); continue }
    if (jaVendidas.has(numero)) { resultado.jaVendidas.push(numero); continue }
    jaVendidas.add(numero)
    const b = blocoDe(numero)
    if (!blocos.has(b)) blocos.set(b, {})
    blocos.get(b)[numero] = { ...venda, em: new Date() }
    resultado.importadas.push(numero)
  }
  if (resultado.importadas.length) {
    const lote = db.batch()
    for (const [b, vendas] of blocos) lote.set(refBingo(id).collection('vendas').doc(String(b)), { vendas }, { merge: true })
    lote.set(refVendidas(id), { vendidas: FieldValue.arrayUnion(...resultado.importadas) }, { merge: true })
    await lote.commit()
  }
  return resultado
}

/** Cria ou altera o acesso do vendedor. O código do link nunca muda. */
export async function salvarAcesso(id, { nome, usuario, senha }) {
  const bingo = await buscarBingo(id)
  const codigo = bingo.vendedor?.codigo || novoCodigo()
  const dados = { bingoId: id, nome, usuario, ...(senha && { senhaHash: await gerarHashDaSenha(senha) }) }
  const lote = db.batch()
  lote.set(refVendedor(codigo), dados, { merge: true })
  lote.update(refBingo(id), { vendedor: { codigo, nome, usuario } })
  await lote.commit()
  return { codigo, nome, usuario }
}
