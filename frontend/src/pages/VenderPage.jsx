import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import PainelVendas from '../components/PainelVendas'
import { buscarBingoPublico, entrarComoVendedor, sessaoDoVendedor, vendasDoBingo } from '../services/vendas'
import { formatarQuando } from '../utils/vendas'

/** Página do vendedor: abre pelo link que o organizador envia. */
export default function VenderPage() {
  const { codigo } = useParams()
  const [bingo, setBingo] = useState(null)
  const [erro, setErro] = useState(null)
  const [sessao, setSessao] = useState(() => sessaoDoVendedor.ler(codigo))

  useEffect(() => {
    let ativo = true
    buscarBingoPublico(codigo).then(b => ativo && setBingo(b), e => ativo && setErro(e.message))
    return () => { ativo = false }
  }, [codigo])

  const sair = useCallback(() => { sessaoDoVendedor.apagar(codigo); setSessao(null) }, [codigo])
  const api = useMemo(() => sessao && vendasDoBingo(sessao.bingoId, () => sessao.token), [sessao])

  const entrar = async (usuario, senha) => {
    const nova = await entrarComoVendedor(codigo, usuario, senha)
    sessaoDoVendedor.guardar(codigo, nova)
    setSessao(nova)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-[#0D47C8] text-white px-4 py-5">
        <div className="max-w-2xl mx-auto flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-black break-words">{bingo?.premio || 'Bingo'}</h1>
            {bingo && <p className="text-sm text-blue-100 mt-1">{[formatarQuando(bingo), bingo.local].filter(Boolean).join(', ')}</p>}
            {bingo && <p className="text-sm text-blue-100">Vendedor: {bingo.vendedor}</p>}
          </div>
          {sessao && <button type="button" onClick={sair} className="shrink-0 bg-white/15 hover:bg-white/25 text-sm font-semibold px-3 py-2 rounded-lg">Sair</button>}
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-5">
        {erro && !sessao && <p role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl px-4 py-3">{erro}</p>}
        {!bingo && !erro && !sessao && <p className="text-gray-500 py-10 text-center">Carregando…</p>}
        {!sessao && bingo && <Entrar onEntrar={entrar} />}
        {api && <PainelVendas api={api} onSessaoExpirada={sair} />}
      </main>
    </div>
  )
}

function Entrar({ onEntrar }) {
  const [erro, setErro] = useState(null)
  const [entrando, setEntrando] = useState(false)
  const enviar = async (e) => {
    e.preventDefault()
    const { usuario, senha } = Object.fromEntries(new FormData(e.currentTarget))
    setErro(null)
    setEntrando(true)
    try { await onEntrar(usuario, senha) } catch (err) { setErro(err.message); setEntrando(false) }
  }
  const campo = 'mt-1 w-full px-4 py-3 border border-gray-300 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-[#0D47C8]'
  return (
    <form onSubmit={enviar} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 space-y-4 max-w-md mx-auto">
      <h2 className="font-bold text-gray-800">Entrar para registrar vendas</h2>
      <label className="block text-sm font-medium text-gray-600">Usuário
        <input name="usuario" required autoComplete="username" autoCapitalize="none" autoCorrect="off" className={campo} />
      </label>
      <label className="block text-sm font-medium text-gray-600">Senha
        <input name="senha" type="password" required autoComplete="current-password" className={campo} />
      </label>
      <p role="alert" className="text-sm text-red-700 empty:hidden">{erro}</p>
      <button type="submit" disabled={entrando} className="w-full bg-[#0D47C8] hover:bg-[#0a3aa5] text-white font-bold py-3 rounded-lg transition-colors disabled:opacity-60">
        {entrando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  )
}
