import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derivar = promisify(scrypt)

/** Erro que pode ser mostrado a quem está usando. */
export class ErroDeVenda extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status }
}

export async function gerarHashDaSenha(senha) {
  const sal = randomBytes(16).toString('hex')
  return `${sal}:${(await derivar(senha, sal, 32)).toString('hex')}`
}

export async function senhaConfere(senha, guardada) {
  const [sal, hash] = guardada.split(':')
  return timingSafeEqual(await derivar(senha, sal, 32), Buffer.from(hash, 'hex'))
}

const ALFABETO = 'abcdefghjkmnpqrstuvwxyz23456789'
export const novoCodigo = () => [...randomBytes(10)].map(b => ALFABETO[b % ALFABETO.length]).join('')

// Sessão do vendedor: v1.<código>.<validade>.<assinatura>. A chave é o hash da senha,
// que não sai do banco; trocar a senha derruba as sessões antigas.
const DURACAO = 30 * 24 * 60 * 60 * 1000
const assinar = (codigo, validade, senhaHash) =>
  createHmac('sha256', senhaHash).update(`vendedor:${codigo}:${validade}`).digest('hex')

export function criarSessao({ codigo, senhaHash }, agora = Date.now()) {
  const validade = agora + DURACAO
  return `v1.${codigo}.${validade}.${assinar(codigo, validade, senhaHash)}`
}

export const codigoDaSessao = (token) => token.match(/^v1\.([a-z0-9]+)\.\d+\.[0-9a-f]{64}$/)?.[1] ?? null

export function sessaoValida(token, { codigo, senhaHash }, agora = Date.now()) {
  const [, doToken, validade, assinatura] = token.split('.')
  if (doToken !== codigo || Number(validade) < agora) return false
  return timingSafeEqual(Buffer.from(assinatura, 'hex'), Buffer.from(assinar(codigo, validade, senhaHash), 'hex'))
}

const texto = (v, maximo) => {
  const t = typeof v === 'string' ? v.trim() : ''
  return t.length > 0 && t.length <= maximo ? t : null
}

/** Valida uma venda digitada. */
export function lerVenda(corpo) {
  const v = corpo || {}
  const numero = Number(v.numero)
  if (!Number.isInteger(numero) || numero < 1) throw new ErroDeVenda(400, 'Informe o número da cartela.')
  const venda = { nome: texto(v.nome, 120), endereco: texto(v.endereco, 300), telefone: texto(v.telefone, 30) }
  const faltam = [!venda.nome && 'nome', !venda.endereco && 'endereço', !venda.telefone && 'telefone'].filter(Boolean)
  if (faltam.length) throw new ErroDeVenda(400, `Preencha: ${faltam.join(', ')}.`)
  const obs = typeof v.obs === 'string' ? v.obs.trim() : ''
  if (obs.length > 500) throw new ErroDeVenda(400, 'As observações podem ter no máximo 500 caracteres.')
  return { numero, venda: { ...venda, obs, pago: v.pago === true } }
}

export function lerAcesso(corpo, { exigirSenha }) {
  const nome = texto(corpo?.nome, 120)
  const usuario = texto(corpo?.usuario, 40)?.toLowerCase()
  const senha = typeof corpo?.senha === 'string' ? corpo.senha : ''
  if (!nome || !usuario) throw new ErroDeVenda(400, 'Informe o nome e o usuário do vendedor.')
  if (exigirSenha && !senha) throw new ErroDeVenda(400, 'Informe a senha do vendedor.')
  if (senha && (senha.length < 4 || senha.length > 100)) throw new ErroDeVenda(400, 'A senha precisa ter de 4 a 100 caracteres.')
  return { nome, usuario, senha }
}

/** Freia quem tenta adivinhar a senha: depois de `limite` erros, espera a janela passar. */
export function criarFreio(limite = 10, janela = 15 * 60 * 1000) {
  const erros = new Map()
  const atual = (chave, agora) => {
    const e = erros.get(chave)
    return e && agora - e.inicio < janela ? e : null
  }
  return {
    bloqueado: (chave, agora = Date.now()) => (atual(chave, agora)?.total || 0) >= limite,
    errou(chave, agora = Date.now()) {
      if (erros.size > 10_000) erros.clear()
      const e = atual(chave, agora)
      if (e) e.total++
      else erros.set(chave, { inicio: agora, total: 1 })
    },
    acertou: (chave) => erros.delete(chave),
  }
}
