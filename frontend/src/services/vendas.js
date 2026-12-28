import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import {
  collection, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore'
import { conexaoDoVendedor, criarConta, db } from './firebase'
import { desmarcarVendidas, juntarCompradores } from './cartelas'
import { numerosDoBingo, ultimaCartela } from '../utils/conferencia'
import { emailDoVendedor, novoCodigo } from '../utils/vendas'

// bingos/{id}/vendas/{numero}   { numero, nome, endereco, telefone, obs, pago, em }
// bingos/{id}.vendedor          { codigo, nome, usuario, uid }: a conta que as regras aceitam
// vendedores/{codigo}           { bingoId, nome, versao, premio, data, horario, local }: público, sem segredo
//
// Quem impede um vendedor de mexer no que não é dele são as regras (firestore.rules).
// As verificações daqui servem para explicar o motivo.

const erro = (mensagem) => new Error(mensagem)
// Sem conexão, a escrita ficaria esperando sem dizer nada.
function exigirInternet() {
  if (!navigator.onLine) throw Object.assign(erro('Sem internet'), { code: 'unavailable' })
}

/** Tudo o que a tela de vendas mostra, em tempo real. Devolve a função que encerra. */
export function ouvirVendas(banco, bingoId, aoMudar, aoFalhar) {
  const ref = (...caminho) => [banco, 'bingos', bingoId, ...caminho]
  const partes = {}
  const juntar = (parte) => {
    Object.assign(partes, parte)
    const { bingo, cartelas, compradores, marcadas, sorteioComecou } = partes
    if (!bingo || !cartelas || !compradores || !marcadas || sorteioComecou === undefined) return
    aoMudar({
      cartelas: numerosDoBingo(bingo, cartelas),
      vendas: [...compradores.values()].sort((a, b) => a.numero - b.numero),
      semComprador: marcadas.filter(n => !compradores.has(n)).sort((a, b) => a - b),
      sorteioComecou,
    })
  }
  const encerrar = [
    onSnapshot(doc(...ref()), s => s.exists() ? juntar({ bingo: s.data() }) : aoFalhar(erro('Este bingo não existe mais.')), aoFalhar),
    onSnapshot(collection(...ref('cartelas')), s => juntar({
      cartelas: new Map(s.docs.flatMap(b => Object.keys(b.data().cartelas || {}).map(n => [Number(n), true]))),
    }), aoFalhar),
    onSnapshot(collection(...ref('vendas')), s => juntar({ compradores: juntarCompradores(s) }), aoFalhar),
    onSnapshot(doc(...ref('conferencia', 'vendas')), s => juntar({ marcadas: s.data()?.vendidas || [] }), aoFalhar),
    onSnapshot(doc(...ref('conferencia', 'sorteio')), s => juntar({ sorteioComecou: Object.keys(s.data()?.ordem || {}).length > 0 }), aoFalhar),
  ]
  return () => encerrar.forEach(f => f())
}

const ENCERRADO = 'O sorteio já começou. As vendas deste bingo estão encerradas.'

/** Operações de venda, iguais para o organizador e para o vendedor. */
export function vendasDoBingo(banco, bingoId, { organizador }) {
  const refVenda = (numero) => doc(banco, 'bingos', bingoId, 'vendas', String(numero))
  const refMarcadas = doc(banco, 'bingos', bingoId, 'conferencia', 'vendas')
  const refSorteio = doc(banco, 'bingos', bingoId, 'conferencia', 'sorteio')
  return {
    ouvir: (aoMudar, aoFalhar) => ouvirVendas(banco, bingoId, aoMudar, aoFalhar),

    // Em transação: se dois venderem a mesma cartela ao mesmo tempo, só um consegue.
    registrar: ({ numero, nome, endereco, telefone, obs, pago }) => runTransaction(banco, async (tx) => {
      if (!nome.trim()) throw erro('Informe o nome do comprador.')
      const [venda, marcadas, sorteio] = await Promise.all([refVenda(numero), refMarcadas, refSorteio].map(r => tx.get(r)))
      if (venda.exists()) throw erro(`A cartela ${numero} já foi vendida para ${venda.data().nome}.`)
      const vendidas = marcadas.data()?.vendidas || []
      if (!organizador) {
        if (vendidas.includes(numero)) throw erro(`A cartela ${numero} já foi marcada como vendida pelo organizador.`)
        if (Object.keys(sorteio.data()?.ordem || {}).length) throw erro(ENCERRADO)
      }
      tx.set(venda.ref, {
        numero, nome: nome.trim(), endereco: endereco.trim(), telefone: telefone.trim(), obs: obs.trim(), pago, em: serverTimestamp(),
      })
      // Agora tem comprador: sai da lista das marcadas à mão, para não contar duas vezes.
      if (vendidas.includes(numero)) tx.update(refMarcadas, { vendidas: vendidas.filter(n => n !== numero) })
    }),
    marcarPago: async (numero, pago) => { exigirInternet(); await updateDoc(refVenda(numero), { pago }) },
    desfazer: async (numero) => {
      exigirInternet()
      await (organizador ? desmarcarVendidas(bingoId, [numero], [numero]) : deleteDoc(refVenda(numero)))
    },
  }
}

const dadosDoConvite = ({ premio, data, horario, local }) =>
  ({ premio: premio || '', data: data || '', horario: horario || '', local: local || '' })

/** Mudou a data ou o local do bingo: a página do vendedor mostra o novo. */
export async function atualizarConvite(vendedor, dados) {
  if (vendedor) await updateDoc(doc(db, 'vendedores', vendedor.codigo), dadosDoConvite(dados))
}

/**
 * Cria ou altera o acesso do vendedor. O link nunca muda.
 *
 * O navegador não pode trocar a senha de outra conta, então senha nova é conta nova:
 * o bingo passa a apontar para ela e a antiga perde o acesso na hora.
 */
export async function salvarAcesso(bingo, { nome, usuario, senha }) {
  const atual = bingo.vendedor
  const mudouUsuario = atual?.usuario !== usuario
  if (!senha && mudouUsuario) throw erro(atual ? 'Para trocar o usuário, defina também uma senha.' : 'Informe a senha do vendedor.')

  const codigo = atual?.codigo || novoCodigo(10)
  let { uid, versao } = atual || {}
  if (senha) {
    versao = novoCodigo(6)
    uid = await criarConta(emailDoVendedor({ codigo, versao, usuario }), senha)
  }
  const vendedor = { codigo, nome, usuario, uid, versao }
  const lote = writeBatch(db)
  lote.set(doc(db, 'vendedores', codigo), { bingoId: bingo.id, nome, versao, ...dadosDoConvite(bingo) })
  // As regras conferem o número da cartela pelo total; bingos antigos podem não ter o campo.
  lote.update(doc(db, 'bingos', bingo.id), { vendedor, totalCartelas: ultimaCartela(bingo) })
  await lote.commit()
  return vendedor
}

/** Grava as vendas do arquivo do antigo Bingo Vendas, sem trocar o que já está aqui. */
export async function importarVendas(bingoId, lista, { cartelas, vendas }) {
  const existem = new Set(cartelas)
  const ocupadas = new Set(vendas.map(v => v.numero))
  const resultado = { importadas: [], jaVendidas: [], inexistentes: [] }
  const novas = []
  for (const venda of lista) {
    if (!existem.has(venda.numero)) resultado.inexistentes.push(venda.numero)
    else if (ocupadas.has(venda.numero)) resultado.jaVendidas.push(venda.numero)
    else {
      ocupadas.add(venda.numero)
      novas.push(venda)
      resultado.importadas.push(venda.numero)
    }
  }
  for (let i = 0; i < novas.length; i += 400) {
    const lote = writeBatch(db)
    for (const v of novas.slice(i, i + 400))
      lote.set(doc(db, 'bingos', bingoId, 'vendas', String(v.numero)), { ...v, em: serverTimestamp() })
    await lote.commit()
  }
  return resultado
}

// ── Sessão do vendedor ──

/** Acompanha o que a página de entrada mostra; muda na hora se o organizador trocar a senha. */
export const ouvirConvite = (codigo, aoMudar, aoFalhar) =>
  onSnapshot(doc(conexaoDoVendedor().db, 'vendedores', codigo), s => aoMudar(s.exists() ? s.data() : null), aoFalhar)

export const ouvirSessaoDoVendedor = (aoMudar) =>
  onAuthStateChanged(conexaoDoVendedor().auth, conta => aoMudar(conta?.email ?? null))

export const entrarComoVendedor = ({ codigo, versao, usuario, senha }) =>
  signInWithEmailAndPassword(conexaoDoVendedor().auth, emailDoVendedor({ codigo, versao, usuario }), senha)

export const sairComoVendedor = () => signOut(conexaoDoVendedor().auth)

const MENSAGENS = {
  'permission-denied': 'O Firebase não autorizou. Atualize a página; se continuar, fale com o organizador.',
  'unavailable': 'Sem internet. A operação não foi feita; tente de novo quando a conexão voltar.',
  'auth/invalid-credential': 'Usuário ou senha incorretos.',
  'auth/user-not-found': 'Usuário ou senha incorretos.',
  'auth/wrong-password': 'Usuário ou senha incorretos.',
  'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  'auth/network-request-failed': 'Sem internet. Verifique a conexão e tente de novo.',
  'auth/weak-password': 'A senha precisa ter ao menos 6 caracteres.',
  'auth/admin-restricted-operation': 'O Firebase está com a criação de contas desativada. Ative em Authentication → Configurações → Ações do usuário.',
  'auth/operation-not-allowed': 'Ative o login por e-mail e senha no Firebase Console, em Authentication → Método de login.',
}
export const explicarErro = (err) => MENSAGENS[err.code] || (err.code ? 'Não foi possível concluir. Tente novamente.' : err.message)
