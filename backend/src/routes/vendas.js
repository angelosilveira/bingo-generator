import express from 'express'
import { auth } from '../services/firebase.js'
import * as vendas from '../services/vendasStore.js'
import { ErroDeVenda, codigoDaSessao, criarFreio, criarSessao, lerAcesso, lerVenda, senhaConfere, sessaoValida } from '../utils/vendas.js'

const router = express.Router()
const freio = criarFreio()

// Express 4 não captura erro de função assíncrona.
const rota = (f) => (req, res, next) => f(req, res, next).catch(next)

router.use((_, res, next) => { res.set('Cache-Control', 'no-store'); next() })

router.get('/publico/:codigo', rota(async (req, res) => {
  const vendedor = await vendas.buscarVendedor(req.params.codigo)
  if (!vendedor) throw new ErroDeVenda(404, 'Bingo não encontrado. Confira o link.')
  const { premio, data, horario, local } = await vendas.buscarBingo(vendedor.bingoId)
  res.json({ premio, data, horario, local, vendedor: vendedor.nome })
}))

router.post('/entrar', rota(async (req, res) => {
  const { codigo, usuario, senha } = req.body || {}
  if (![codigo, usuario, senha].every(v => typeof v === 'string' && v)) throw new ErroDeVenda(400, 'Informe usuário e senha.')
  if (freio.bloqueado(codigo)) throw new ErroDeVenda(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.')
  const vendedor = await vendas.buscarVendedor(codigo)
  if (!vendedor) throw new ErroDeVenda(404, 'Bingo não encontrado. Confira o link.')
  const senhaCerta = await senhaConfere(senha, vendedor.senhaHash)
  if (!senhaCerta || usuario.trim().toLowerCase() !== vendedor.usuario) {
    freio.errou(codigo)
    throw new ErroDeVenda(401, 'Usuário ou senha incorretos.')
  }
  freio.acertou(codigo)
  res.json({ token: criarSessao(vendedor), bingoId: vendedor.bingoId })
}))

/** Organizador entra com a conta do Firebase e vê todos; vendedor, só o bingo dele. */
const comAcesso = rota(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '')
  const codigo = codigoDaSessao(token)
  if (codigo) {
    const vendedor = await vendas.buscarVendedor(codigo)
    if (!vendedor || !sessaoValida(token, vendedor)) throw new ErroDeVenda(401, 'Sua sessão expirou. Entre novamente.')
    if (vendedor.bingoId !== req.params.id) throw new ErroDeVenda(403, 'Você não tem acesso a este bingo.')
    req.organizador = false
  } else {
    try { await auth.verifyIdToken(token) } catch { throw new ErroDeVenda(401, 'Entre novamente para continuar.') }
    req.organizador = true
  }
  next()
})
const soOrganizador = (req, _, next) =>
  next(req.organizador ? undefined : new ErroDeVenda(403, 'Apenas o organizador pode fazer isso.'))

const numeroDaRota = (req) => {
  const n = Number(req.params.numero)
  if (!Number.isInteger(n) || n < 1) throw new ErroDeVenda(400, 'Número de cartela inválido.')
  return n
}

router.get('/bingo/:id', comAcesso, rota(async (req, res) => {
  res.json(await vendas.listarVendas(req.params.id))
}))

router.post('/bingo/:id/vendas', comAcesso, rota(async (req, res) => {
  const { numero, venda } = lerVenda(req.body)
  await vendas.registrarVenda(req.params.id, numero, venda, req)
  res.status(201).json({ numero, ...venda })
}))

router.patch('/bingo/:id/vendas/:numero', comAcesso, rota(async (req, res) => {
  if (typeof req.body?.pago !== 'boolean') throw new ErroDeVenda(400, 'Informe se foi pago.')
  await vendas.marcarPagamento(req.params.id, numeroDaRota(req), req.body.pago)
  res.json({ ok: true })
}))

router.delete('/bingo/:id/vendas/:numero', comAcesso, rota(async (req, res) => {
  await vendas.desfazerVenda(req.params.id, numeroDaRota(req), req)
  res.json({ ok: true })
}))

router.put('/bingo/:id/acesso', comAcesso, soOrganizador, rota(async (req, res) => {
  const { vendedor } = await vendas.buscarBingo(req.params.id)
  res.json(await vendas.salvarAcesso(req.params.id, lerAcesso(req.body, { exigirSenha: !vendedor })))
}))

router.post('/bingo/:id/importar', comAcesso, soOrganizador, rota(async (req, res) => {
  const lista = req.body?.vendas
  if (!Array.isArray(lista) || lista.length > 10_000) throw new ErroDeVenda(400, 'Arquivo de vendas inválido.')
  res.json(await vendas.importarVendas(req.params.id, lista.map(lerVenda)))
}))

router.use((err, _req, res, _next) => {
  if (!(err instanceof ErroDeVenda)) console.error('❌ vendas:', err)
  res.status(err.status || 500).json({ error: err instanceof ErroDeVenda ? err.message : 'Não foi possível concluir. Tente novamente.' })
})

export default router
