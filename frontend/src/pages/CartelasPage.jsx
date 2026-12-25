import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FileUp, Loader2, MonitorPlay } from 'lucide-react'
import { toast } from 'react-hot-toast'
import Layout from '../components/Layout'
import { mensagemDeErro, useConferencia } from '../hooks/useConferencia'
import { buscarBingo, marcarVendas, salvarCartelasImportadas } from '../services/cartelas'
import { formatarCartela, lerFaixas } from '../utils/conferencia'
import { lerCartelasDoPdf } from '../utils/importarPdf'

const FILTROS = [
  { id: 'todas', rotulo: 'Todas' },
  { id: 'vendidas', rotulo: 'Vendidas' },
  { id: 'naoVendidas', rotulo: 'Não vendidas' },
]

const Mensagem = ({ children }) => (
  <Layout><div className="flex-1 flex items-center justify-center p-6 text-center text-gray-500">{children}</div></Layout>
)

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

export default function CartelasPage() {
  const { id } = useParams()
  const [bingo, setBingo] = useState(undefined)
  const [erroBingo, setErroBingo] = useState(null)
  const { cartelas, vendidas, carregando, erro } = useConferencia(id)
  const [filtro, setFiltro] = useState('todas')

  useEffect(() => {
    let ativo = true
    buscarBingo(id).then(b => ativo && setBingo(b), e => ativo && setErroBingo(e))
    return () => { ativo = false }
  }, [id])

  if (erro || erroBingo) return <Mensagem>{mensagemDeErro(erro || erroBingo)}</Mensagem>
  if (bingo === null) return <Mensagem>Este bingo não existe mais.</Mensagem>
  if (carregando || !bingo) return <Mensagem>Carregando…</Mensagem>

  const geradas = bingo.totalCartelas || (bingo.status === 'done' ? bingo.quantidadeCartelas : 0) || 0
  const total = Math.max(geradas, ...cartelas.keys())
  const todas = Array.from({ length: total }, (_, i) => i + 1)
  const qtdVendidas = todas.filter(n => vendidas.has(n)).length
  const semNumeros = todas.filter(n => !cartelas.has(n)).length
  const visiveis = filtro === 'todas' ? todas : todas.filter(n => vendidas.has(n) === (filtro === 'vendidas'))
  const contagem = { todas: total, vendidas: qtdVendidas, naoVendidas: total - qtdVendidas }

  const marcar = async (numeros, vendida) => {
    try {
      await marcarVendas(id, numeros, vendida)
      return true
    } catch (err) {
      toast.error(mensagemDeErro(err))
      return false
    }
  }

  return (
    <Layout>
      <main className="flex-1 px-6 py-8 max-w-5xl w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-gray-800">Cartelas vendidas</h1>
            <p className="text-sm text-gray-500 mt-0.5">{bingo.premio}. Só as vendidas entram na conferência.</p>
          </div>
          <Link to={`/?bingo=${id}`}
            className="flex items-center gap-2 bg-[#0D1F3C] hover:bg-[#162E58] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors">
            <MonitorPlay size={16} /> Abrir conferência
          </Link>
        </div>

        <ImportarPdf bingo={bingo} cartelas={cartelas} semNumeros={semNumeros}
          onImportado={ultima => setBingo(b => ({ ...b, totalCartelas: Math.max(b.totalCartelas || 0, ultima) }))} />

        {total === 0 ? (
          <p className="text-center text-gray-500 py-16">
            Este bingo ainda não tem cartelas. <Link to={`/editar/${id}`} className="font-semibold text-[#0D1F3C] underline">Gere o PDF</Link> para registrar as vendas.
          </p>
        ) : (
          <>
            <MarcarFaixa total={total} onMarcar={marcar} />

            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex gap-1 bg-gray-200/70 rounded-lg p-1" role="group" aria-label="Filtrar cartelas">
                {FILTROS.map(f => (
                  <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}
                    className={`px-3 py-1.5 rounded-md text-sm font-semibold transition-colors ${filtro === f.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>
                    {f.rotulo} <span className="tabular-nums font-normal">{contagem[f.id]}</span>
                  </button>
                ))}
              </div>
              <p className="text-sm text-gray-500">Clique em uma cartela para mudar.</p>
            </div>

            {visiveis.length === 0 ? (
              <p className="text-center text-gray-500 py-12">Nenhuma cartela {filtro === 'vendidas' ? 'vendida' : 'sobrando'}.</p>
            ) : (
              <div className="grid gap-1.5 grid-cols-[repeat(auto-fill,minmax(4rem,1fr))]">
                {visiveis.map(n => {
                  const vendida = vendidas.has(n)
                  return (
                    <button key={n} type="button" aria-pressed={vendida} aria-label={`Cartela ${n}, ${vendida ? 'vendida' : 'não vendida'}`}
                      onClick={() => marcar([n], !vendida)}
                      className={`py-2 rounded-md text-sm font-bold tabular-nums border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A000] ${
                        vendida ? 'bg-[#0D47C8] border-[#0D47C8] text-white hover:bg-[#0a3aa5]' : 'bg-white border-gray-200 text-gray-600 hover:border-[#0D47C8]'}`}>
                      {formatarCartela(n)}
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}
      </main>
    </Layout>
  )
}

function MarcarFaixa({ total, onMarcar }) {
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)

  const aplicar = async (vendida) => {
    let numeros
    try {
      numeros = lerFaixas(texto, total)
      if (numeros.length === 0) throw new Error('Digite ao menos uma cartela.')
    } catch (err) { setErro(err.message); return }

    setErro(null)
    setSalvando(true)
    if (await onMarcar(numeros, vendida)) {
      toast.success(vendida
        ? plural(numeros.length, 'cartela marcada como vendida', 'cartelas marcadas como vendidas')
        : plural(numeros.length, 'cartela marcada como não vendida', 'cartelas marcadas como não vendidas'))
      setTexto('')
    }
    setSalvando(false)
  }

  return (
    <form onSubmit={e => { e.preventDefault(); aplicar(true) }}
      className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-6">
      <label htmlFor="faixas" className="block text-sm font-semibold text-gray-700 mb-2">Marcar várias de uma vez</label>
      <div className="flex flex-wrap gap-2">
        <input id="faixas" value={texto} onChange={e => { setTexto(e.target.value); setErro(null) }}
          placeholder="Ex.: 1-350, 402, 410-420" autoComplete="off" aria-invalid={!!erro} aria-describedby="faixas-erro"
          className="flex-1 min-w-[14rem] px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0D47C8]" />
        <button type="submit" disabled={salvando}
          className="bg-[#0D47C8] hover:bg-[#0a3aa5] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors disabled:opacity-60">
          Marcar como vendidas
        </button>
        <button type="button" disabled={salvando} onClick={() => aplicar(false)}
          className="border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors disabled:opacity-60">
          Marcar como não vendidas
        </button>
      </div>
      <p id="faixas-erro" role="alert" className="text-sm text-red-600 mt-2 empty:hidden">{erro}</p>
    </form>
  )
}

function ImportarPdf({ bingo, cartelas, semNumeros, onImportado }) {
  const input = useRef(null)
  const [progresso, setProgresso] = useState(null)

  const importar = async (arquivo) => {
    // O sistema põe o id do bingo no nome do arquivo.
    const idNoNome = arquivo.name.match(/^bingo-([A-Za-z0-9]{20})(?![A-Za-z0-9])/)?.[1]
    if (idNoNome && idNoNome !== bingo.id &&
      !window.confirm(`O arquivo "${arquivo.name}" parece ser de outro bingo. Importar em "${bingo.premio}" mesmo assim?`)) return

    setProgresso('Abrindo o PDF…')
    try {
      const lido = await lerCartelasDoPdf(arquivo, (p, t) => setProgresso(`Lendo página ${p} de ${t}…`))
      if (lido.cartelas.size === 0) {
        toast.error('Nenhuma cartela encontrada neste PDF. Use o arquivo gerado pelo sistema, não uma foto ou digitalização.')
        return
      }
      const diferentes = [...lido.cartelas].filter(([n, nums]) => cartelas.has(n) && String(cartelas.get(n)) !== String(nums)).length
      if (diferentes && !window.confirm(
        `${plural(diferentes, 'cartela já tem', 'cartelas já têm')} números salvos diferentes dos deste PDF. Substituir pelos do PDF?`)) return

      setProgresso('Salvando…')
      await salvarCartelasImportadas(bingo, lido.cartelas)
      onImportado(Math.max(...lido.cartelas.keys()))
      toast.success(plural(lido.cartelas.size, 'cartela importada', 'cartelas importadas'))
      const problemas = [
        lido.paginasIlegiveis.length && `Páginas não lidas: ${lido.paginasIlegiveis.slice(0, 10).join(', ')}${lido.paginasIlegiveis.length > 10 ? '…' : ''}.`,
        lido.repetidas.length && `Cartelas repetidas no PDF (valeu a primeira): ${lido.repetidas.slice(0, 10).join(', ')}${lido.repetidas.length > 10 ? '…' : ''}.`,
      ].filter(Boolean)
      if (problemas.length) toast.error(problemas.join(' '), { duration: 15000 })
    } catch (err) {
      console.error(err)
      toast.error(err.code ? mensagemDeErro(err) : 'Não foi possível ler este PDF.')
    } finally {
      setProgresso(null)
    }
  }

  const alerta = semNumeros > 0
  return (
    <div className={`rounded-xl border p-5 mb-6 flex flex-wrap items-center justify-between gap-4 ${alerta ? 'bg-amber-50 border-amber-300' : 'bg-white border-gray-100 shadow-sm'}`}>
      <div className="flex-1 min-w-[16rem]">
        <p className={`text-sm font-semibold ${alerta ? 'text-amber-900' : 'text-gray-700'}`}>
          {alerta ? `${plural(semNumeros, 'cartela está', 'cartelas estão')} sem os números salvos` : 'Números das cartelas'}
        </p>
        <p className={`text-sm mt-0.5 ${alerta ? 'text-amber-800' : 'text-gray-500'}`}>
          {alerta
            ? 'Elas não entram na conferência. Importe o PDF que foi impresso para recuperar os números.'
            : 'Se as cartelas impressas vieram de um PDF antigo, importe-o para usar os números do papel.'}
        </p>
      </div>
      <input ref={input} type="file" accept="application/pdf" className="hidden" aria-label="PDF das cartelas"
        onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f) }} />
      <button type="button" disabled={!!progresso} onClick={() => input.current.click()}
        className={`flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors tabular-nums ${alerta ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'border border-gray-300 hover:bg-gray-50 text-gray-700'}`}>
        {progresso ? <><Loader2 size={16} className="animate-spin" /> {progresso}</> : <><FileUp size={16} /> Importar PDF</>}
      </button>
    </div>
  )
}
