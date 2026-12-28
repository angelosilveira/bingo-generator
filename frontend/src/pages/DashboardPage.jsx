import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { confirmarReimpressao, excluirBingo, listarBingos, resumirBingo } from '../services/cartelas'
import { mensagemDeErro } from '../hooks/useConferencia'
import { gerarCartelas } from '../services/geracao'
import { faixasDe, formatarFaixas, numerosDoBingo } from '../utils/conferencia'
import { Plus, Download, Calendar, MapPin, DollarSign, Ticket, Trash2, Pencil, MonitorPlay, Users } from 'lucide-react'
import { displayCurrency } from '../utils/currency'
import { toast } from 'react-hot-toast'
import Layout from '../components/Layout'

export default function DashboardPage() {
  const [bingos, setBingos] = useState([])
  const [resumos, setResumos] = useState({}) // id → { numeros, vendidas }
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState(null)
  const navigate = useNavigate()

  const fetchBingos = async () => {
    try {
      const lista = await listarBingos()
      setBingos(lista)
      lista.forEach(b => resumirBingo(b.id).then(
        ({ cartelas, vendidas }) => setResumos(r => ({ ...r, [b.id]: { numeros: numerosDoBingo(b, cartelas), vendidas } })),
        err => {
          console.warn('Resumo indisponível:', err)
          // Sem os detalhes, vale a contagem do próprio bingo.
          setResumos(r => ({ ...r, [b.id]: { numeros: numerosDoBingo({ ...b, numerosSalvos: false }, new Map()), vendidas: null } }))
        }))
    } catch (err) {
      toast.error(mensagemDeErro(err), { duration: 15000 })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchBingos() }, [])

  const handleDownload = async (bingo) => {
    const faixas = faixasDe(resumos[bingo.id].numeros)
    if (!await confirmarReimpressao(bingo, faixas[0].inicio, faixas.at(-1).fim)) return
    toast.loading('Gerando PDF…', { id: 'pdf' })
    try {
      await gerarCartelas(bingo, faixas, etapa => toast.loading(etapa, { id: 'pdf' }))
      toast.success('Na janela de impressão, escolha “Salvar como PDF” ou a impressora.', { id: 'pdf', duration: 8000 })
    } catch (err) {
      console.error(err)
      toast.error(err.code ? mensagemDeErro(err) : 'Não foi possível montar o PDF.', { id: 'pdf', duration: 8000 })
    }
  }

  const handleDelete = async (bingo) => {
    const { id } = bingo
    if (!confirm('Deletar este bingo? Esta ação não pode ser desfeita.')) return
    setDeletingId(id)
    try {
      await excluirBingo(bingo)
      setBingos(prev => prev.filter(b => b.id !== id))
      toast.success('Bingo deletado.')
    } catch {
      toast.error('Erro ao deletar.')
    } finally {
      setDeletingId(null)
    }
  }

  const statusBadge = (b) => {
    // As cartelas já salvas podem ser baixadas mesmo que a última geração tenha parado no meio.
    if (!resumos[b.id]) return null
    if (resumos[b.id].numeros.length > 0) return (
      <button onClick={() => handleDownload(b)}
        className="flex items-center gap-2 bg-[#0D1F3C] hover:bg-[#162E58] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors whitespace-nowrap">
        <Download size={15} /> PDF
      </button>
    )
    if (b.status === 'processing') return (
      <span className="text-xs bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full font-medium whitespace-nowrap">Gerando…</span>
    )
    if (b.status === 'error') return <span className="text-xs bg-red-100 text-red-600 px-3 py-1 rounded-full font-medium">Erro</span>
    return <span className="text-xs bg-gray-100 text-gray-600 px-3 py-1 rounded-full font-medium whitespace-nowrap">Sem cartelas</span>
  }

  const textoCartelas = ({ id }) => {
    const resumo = resumos[id]
    if (!resumo) return '…'
    if (resumo.numeros.length === 0) return 'nenhuma cartela'
    const vendidas = resumo.vendidas === null ? '' : `, ${resumo.vendidas} vendidas`
    return `${resumo.numeros.length} cartelas (${formatarFaixas(faixasDe(resumo.numeros))})${vendidas}`
  }

  return (
    <Layout>
      <main className="flex-1 px-6 py-8 max-w-5xl w-full mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-black text-gray-800">Bingos</h1>
            <p className="text-sm text-gray-500 mt-0.5">{bingos.length} registros</p>
          </div>
          <button onClick={() => navigate('/novo')}
            className="flex items-center gap-2 bg-[#E8A000] hover:bg-[#d09200] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors">
            <Plus size={16} /> Novo Bingo
          </button>
        </div>

        {loading ? (
          <div className="text-center py-20 text-gray-400">Carregando…</div>
        ) : bingos.length === 0 ? (
          <div className="text-center py-20">
            <span className="text-5xl">🎱</span>
            <p className="text-gray-500 mt-4">Nenhum bingo gerado ainda.</p>
            <button onClick={() => navigate('/novo')}
              className="mt-4 bg-[#0D1F3C] text-white px-6 py-2.5 rounded-lg font-semibold hover:bg-[#162E58] transition-colors">
              Criar primeiro bingo
            </button>
          </div>
        ) : (
          <div className="grid gap-3">
            {bingos.map((b) => (
              <div key={b.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex flex-wrap items-center gap-5">
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-blue-50 flex-shrink-0 flex items-center justify-center text-2xl">
                  {b.premioImageBase64
                    ? <img src={b.premioImageBase64} alt={b.premio} className="w-full h-full object-cover" />
                    : '🎁'}
                </div>
                <div className="flex-1 min-w-[14rem]">
                  <h3 className="font-bold text-gray-800 truncate">{b.premio || 'Prêmio'}</h3>
                  <div className="flex flex-wrap gap-3 mt-1.5">
                    <span className="flex items-center gap-1 text-xs text-gray-500"><Calendar size={12} />{b.data} {b.horario && `às ${b.horario}`}</span>
                    <span className="flex items-center gap-1 text-xs text-gray-500"><MapPin size={12} />{b.local}</span>
                    <span className="flex items-center gap-1 text-xs text-gray-500"><DollarSign size={12} />{displayCurrency(b.valorCartela)}</span>
                    <span className="flex items-center gap-1 text-xs text-gray-500"><Ticket size={12} />{textoCartelas(b)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Link to={`/cartelas/${b.id}`}
                    className="flex items-center gap-2 border border-gray-200 hover:border-[#0D1F3C] text-gray-700 text-sm font-semibold px-3 py-2 rounded-lg transition-colors whitespace-nowrap">
                    <Ticket size={15} /> Cartelas
                  </Link>
                  <Link to={`/vendas/${b.id}`}
                    className="flex items-center gap-2 border border-gray-200 hover:border-[#0D1F3C] text-gray-700 text-sm font-semibold px-3 py-2 rounded-lg transition-colors whitespace-nowrap">
                    <Users size={15} /> Vendas
                  </Link>
                  <Link to={`/?bingo=${b.id}`} target="_blank" rel="noopener"
                    className="flex items-center gap-2 border border-gray-200 hover:border-[#0D1F3C] text-gray-700 text-sm font-semibold px-3 py-2 rounded-lg transition-colors whitespace-nowrap">
                    <MonitorPlay size={15} /> Conferir
                  </Link>
                  {statusBadge(b)}
                  <button onClick={() => navigate(`/editar/${b.id}`)}
                    className="p-2 text-gray-400 hover:text-[#0D1F3C] hover:bg-blue-50 rounded-lg transition-colors"
                    title="Editar ou gerar mais cartelas">
                    <Pencil size={16} />
                  </button>
                  <button onClick={() => handleDelete(b)} disabled={deletingId === b.id}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-40"
                    title="Deletar">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </Layout>
  )
}
