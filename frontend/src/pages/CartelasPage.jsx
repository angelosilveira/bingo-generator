import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { FileUp, Layers, Loader2, MonitorPlay, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'react-hot-toast'
import Layout from '../components/Layout'
import { mensagemDeErro, useConferencia, useDurou } from '../hooks/useConferencia'
import { buscarVendas, lerLinkDeVendas } from '../services/bingoVendas'
import { aplicarVendas, buscarBingo, buscarCartelas, listarBingos, marcarVendas, salvarCartelas, vincularCartelas } from '../services/cartelas'
import { compararVendas, faixasDe, formatarCartela, formatarFaixas, lerFaixas, numerosDoBingo } from '../utils/conferencia'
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
  const { cartelas, vendidas, importadas, origemVendas, vendasSalvas, sorteados, carregando, erro } = useConferencia(id)
  const semInternet = useDurou(vendasSalvas === false, 2500)
  const avisouSorteio = useRef(false)
  const [filtro, setFiltro] = useState('todas')

  useEffect(() => {
    let ativo = true
    buscarBingo(id).then(b => ativo && setBingo(b), e => ativo && setErroBingo(e))
    return () => { ativo = false }
  }, [id])

  if (erro || erroBingo) return <Mensagem>{mensagemDeErro(erro || erroBingo)}</Mensagem>
  if (bingo === null) return <Mensagem>Este bingo não existe mais.</Mensagem>
  if (carregando || !bingo) return <Mensagem>Carregando…</Mensagem>

  const todas = numerosDoBingo(bingo, cartelas)
  const total = todas.length
  const qtdVendidas = todas.filter(n => vendidas.has(n)).length
  const semNumeros = todas.filter(n => !cartelas.has(n)).length
  const visiveis = filtro === 'todas' ? todas : todas.filter(n => vendidas.has(n) === (filtro === 'vendidas'))
  const contagem = { todas: total, vendidas: qtdVendidas, naoVendidas: total - qtdVendidas }

  /** Não espera o servidor: sem internet a marcação fica neste aparelho e sobe depois. */
  const podeMudarVendas = () => {
    if (sorteados.length === 0 || avisouSorteio.current) return true
    avisouSorteio.current = window.confirm(`O sorteio deste bingo já começou (${plural(sorteados.length, 'pedra', 'pedras')}). Mudar as vendidas agora muda quem está concorrendo. Continuar?`)
    return avisouSorteio.current
  }
  const marcar = (numeros, vendida) => {
    if (!podeMudarVendas()) return false
    marcarVendas(id, numeros, vendida).catch(err => toast.error(mensagemDeErro(err)))
    return true
  }

  return (
    <Layout>
      <main className="flex-1 px-6 py-8 max-w-5xl w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-gray-800">Cartelas vendidas</h1>
            <p className="text-sm text-gray-500 mt-0.5">{bingo.premio}. Só as vendidas entram na conferência.</p>
          </div>
          <Link to={`/?bingo=${id}`} target="_blank" rel="noopener"
            className="flex items-center gap-2 bg-[#0D1F3C] hover:bg-[#162E58] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors">
            <MonitorPlay size={16} /> Abrir conferência
          </Link>
        </div>

        {semInternet && (
          <p role="status" className="bg-amber-50 border border-amber-300 text-amber-900 text-sm font-medium rounded-xl px-5 py-3 mb-6">
            Sem internet. As vendas marcadas estão salvas neste aparelho e sobem quando a conexão voltar.
          </p>
        )}

        <AdicionarCartelas bingo={bingo} cartelas={cartelas} todas={todas} semNumeros={semNumeros}
          onAdicionadas={mudancas => setBingo(b => ({ ...b, ...mudancas }))} />

        {total === 0 ? (
          <p className="text-center text-gray-500 py-12">Adicione cartelas para registrar as vendas.</p>
        ) : (
          <>
            <VendasDeFora bingoId={id} origem={origemVendas} importadas={importadas} vendidas={vendidas} todas={todas}
              podeMudar={podeMudarVendas} />
            <MarcarFaixa todas={todas} onMarcar={marcar} />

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

const PRIMARIO = 'bg-[#0D47C8] hover:bg-[#0a3aa5] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors disabled:opacity-60'

/** Traz as cartelas vendidas no Bingo Vendas. Mostra o que vai mudar antes de aplicar. */
function VendasDeFora({ bingoId, origem, importadas, vendidas, todas, podeMudar }) {
  const [trocando, setTrocando] = useState(false)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState(null) // { link, titulo, vendidas }: à espera de confirmação
  const pedirLink = !origem || trocando
  // Recalcula a cada render: alguém pode marcar uma venda com a prévia aberta.
  const previa = busca && compararVendas({
    doVendas: busca.vendidas, vendidas, existentes: todas,
    // Outro link é outro bingo: o que veio do anterior não pode ser retirado por ele.
    importadas: origem?.link === busca.link ? importadas : [],
  })

  const executar = async (acao) => {
    setErro(null)
    setOcupado(true)
    try { await acao() } catch (err) { setErro(err.code ? mensagemDeErro(err) : err.message) } finally { setOcupado(false) }
  }
  const buscar = (e) => {
    e?.preventDefault()
    setBusca(null)
    executar(async () => {
      const link = pedirLink ? lerLinkDeVendas(texto) : origem.link
      setBusca({ link, ...await buscarVendas(link) })
    })
  }
  const aplicar = () => {
    if (!podeMudar()) return
    executar(async () => {
      await aplicarVendas(bingoId, { ...busca, novas: previa.novas, retiradas: previa.retiradas })
      toast.success('Vendas atualizadas')
      setBusca(null)
      setTrocando(false)
      setTexto('')
    })
  }
  const lista = (numeros) => formatarFaixas(faixasDe(numeros))

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-6">
      <h2 className="text-sm font-semibold text-gray-700">Vendas do Bingo Vendas</h2>
      {pedirLink ? (
        <form onSubmit={buscar} className="mt-1">
          <label htmlFor="link-vendas" className="block text-sm text-gray-500 mb-2">
            No Bingo Vendas, clique em “Ligar à conferência” no bingo e cole o link aqui.
          </label>
          <div className="flex flex-wrap gap-2">
            <input id="link-vendas" type="url" value={texto} onChange={e => { setTexto(e.target.value); setErro(null) }}
              placeholder="https://…/api/conferencia/…" autoComplete="off" aria-invalid={!!erro}
              className="flex-1 min-w-[14rem] px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0D47C8]" />
            <button type="submit" disabled={ocupado || !texto.trim()} className={PRIMARIO}>{ocupado && !busca ? 'Buscando…' : 'Buscar vendas'}</button>
            {trocando && <button type="button" onClick={() => { setTrocando(false); setBusca(null); setErro(null) }} className={BOTAO}>Cancelar</button>}
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 mt-1">
          <p className="text-sm text-gray-500 min-w-0">
            Ligado a <strong className="font-semibold text-gray-700">{origem.titulo}</strong>. Última busca: {origem.em.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}, com {plural(importadas.length, 'vendida', 'vendidas')}.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setTrocando(true); setBusca(null) }} className={BOTAO}>Trocar link</button>
            <button type="button" disabled={ocupado} onClick={buscar} className={`${PRIMARIO} flex items-center gap-2`}>
              <RefreshCw size={16} className={ocupado && !busca ? 'animate-spin' : ''} /> Buscar vendas
            </button>
          </div>
        </div>
      )}
      <p role="alert" className="text-sm text-red-600 mt-2 empty:hidden">{erro}</p>

      {previa && (
        <div role="status" className="mt-4 pt-4 border-t border-gray-200 text-sm text-gray-700">
          <p className="font-semibold">{busca.titulo}: {plural(busca.vendidas.length, 'cartela vendida', 'cartelas vendidas')} lá</p>
          <ul className="mt-2 space-y-1 break-words">
            {previa.novas.length > 0 && <li><strong className="text-green-700">{plural(previa.novas.length, 'nova', 'novas')}</strong> para marcar aqui: {lista(previa.novas)}</li>}
            {previa.retiradas.length > 0 && <li><strong className="text-red-700">{plural(previa.retiradas.length, 'retirada', 'retiradas')}</strong>, a venda foi desfeita lá: {lista(previa.retiradas)}</li>}
            {previa.novas.length + previa.retiradas.length === 0 && <li>Nada muda: as vendas daqui já estão iguais.</li>}
            {previa.soAqui.length > 0 && <li>{plural(previa.soAqui.length, 'marcada', 'marcadas')} só aqui, continua{previa.soAqui.length === 1 ? '' : 'm'} concorrendo: {lista(previa.soAqui)}</li>}
            {previa.inexistentes.length > 0 && <li className="text-amber-800"><strong>{plural(previa.inexistentes.length, 'não existe', 'não existem')} neste bingo</strong> e fica{previa.inexistentes.length === 1 ? '' : 'm'} de fora: {lista(previa.inexistentes)}</li>}
          </ul>
          <div className="flex gap-2 mt-4">
            <button type="button" disabled={ocupado} onClick={aplicar} className={PRIMARIO}>{ocupado ? 'Salvando…' : previa.novas.length + previa.retiradas.length ? 'Atualizar vendas' : 'Confirmar'}</button>
            <button type="button" disabled={ocupado} onClick={() => setBusca(null)} className={BOTAO}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Lê as faixas digitadas e confere se são cartelas que existem. Lança erro legível. */
function lerCartelas(texto, existentes) {
  const numeros = lerFaixas(texto, Math.max(...existentes))
  if (numeros.length === 0) throw new Error('Digite ao menos uma cartela.')
  const conjunto = new Set(existentes)
  const faltam = numeros.filter(n => !conjunto.has(n))
  if (faltam.length) throw new Error(`Estas cartelas não existem aqui: ${formatarFaixas(faixasDe(faltam))}.`)
  return numeros
}

function MarcarFaixa({ todas, onMarcar }) {
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState(null)

  const aplicar = (vendida) => {
    let numeros
    try { numeros = lerCartelas(texto, todas) } catch (err) { setErro(err.message); return }
    setErro(null)
    if (!onMarcar(numeros, vendida)) return
    toast.success(vendida
      ? plural(numeros.length, 'cartela marcada como vendida', 'cartelas marcadas como vendidas')
      : plural(numeros.length, 'cartela marcada como não vendida', 'cartelas marcadas como não vendidas'))
    setTexto('')
  }

  return (
    <form onSubmit={e => { e.preventDefault(); aplicar(true) }}
      className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-6">
      <label htmlFor="faixas" className="block text-sm font-semibold text-gray-700 mb-2">Marcar várias de uma vez</label>
      <div className="flex flex-wrap gap-2">
        <input id="faixas" value={texto} onChange={e => { setTexto(e.target.value); setErro(null) }}
          placeholder="Ex.: 1-350, 402, 410-420" autoComplete="off" aria-invalid={!!erro} aria-describedby="faixas-erro"
          className="flex-1 min-w-[14rem] px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0D47C8]" />
        <button type="submit"
          className="bg-[#0D47C8] hover:bg-[#0a3aa5] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors">
          Marcar como vendidas
        </button>
        <button type="button" onClick={() => aplicar(false)}
          className="border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors">
          Marcar como não vendidas
        </button>
      </div>
      <p id="faixas-erro" role="alert" className="text-sm text-red-600 mt-2 empty:hidden">{erro}</p>
    </form>
  )
}

const BOTAO = 'flex items-center gap-2 border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors tabular-nums'

/** As três formas de pôr cartelas em um bingo: gerar, importar do papel ou trazer de outro. */
function AdicionarCartelas({ bingo, cartelas, todas, semNumeros, onAdicionadas }) {
  const [params] = useSearchParams()
  const [vinculando, setVinculando] = useState(params.has('vincular'))
  const input = useRef(null)
  const [progresso, setProgresso] = useState(null)

  const importar = async (arquivo) => {
    // O sistema põe o id do bingo no nome do arquivo.
    const idNoNome = arquivo.name.match(/^bingo-([A-Za-z0-9]{20})(?![A-Za-z0-9])/)?.[1]
    if (idNoNome && idNoNome !== bingo.id &&
      !window.confirm(`O arquivo "${arquivo.name}" foi gerado em outro bingo. Usar as cartelas dele em "${bingo.premio}"?`)) return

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
      onAdicionadas(await salvarCartelas(bingo, lido.cartelas))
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
    <section className={`rounded-xl border p-5 mb-6 ${alerta ? 'bg-amber-50 border-amber-300' : 'bg-white border-gray-100 shadow-sm'}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex-1 min-w-[16rem]">
          <p className={`text-sm font-semibold ${alerta ? 'text-amber-900' : 'text-gray-700'}`}>
            {alerta
              ? `${plural(semNumeros, 'cartela está', 'cartelas estão')} sem os números salvos`
              : todas.length ? `Cartelas deste bingo: ${formatarFaixas(faixasDe(todas))}` : 'Este bingo ainda não tem cartelas'}
          </p>
          <p className={`text-sm mt-0.5 ${alerta ? 'text-amber-800' : 'text-gray-500'}`}>
            {alerta
              ? 'Elas não entram na conferência. Importe o PDF que foi impresso para recuperar os números.'
              : 'Gere novas, importe um PDF já impresso ou use as de outro bingo.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/editar/${bingo.id}`} className={BOTAO}><Plus size={16} /> Gerar mais</Link>
          <input ref={input} type="file" accept="application/pdf" className="hidden" aria-label="PDF das cartelas"
            onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f) }} />
          <button type="button" disabled={!!progresso} onClick={() => input.current.click()}
            className={alerta ? `${BOTAO} !bg-amber-600 hover:!bg-amber-700 !text-white !border-amber-600` : BOTAO}>
            {progresso ? <><Loader2 size={16} className="animate-spin" /> {progresso}</> : <><FileUp size={16} /> Importar PDF</>}
          </button>
          <button type="button" aria-expanded={vinculando} onClick={() => setVinculando(v => !v)} className={BOTAO}>
            <Layers size={16} /> Usar de outro bingo
          </button>
        </div>
      </div>
      {vinculando && <VincularCartelas bingo={bingo} cartelas={cartelas} onAdicionadas={onAdicionadas} onFechar={() => setVinculando(false)} />}
    </section>
  )
}

function VincularCartelas({ bingo, cartelas, onAdicionadas, onFechar }) {
  const [bingos, setBingos] = useState(null)
  const [origem, setOrigem] = useState(null) // { id, cartelas: Map | null }
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    let ativo = true
    listarBingos().then(l => ativo && setBingos(l.filter(b => b.id !== bingo.id)), e => ativo && setErro(mensagemDeErro(e)))
    return () => { ativo = false }
  }, [bingo.id])

  const escolher = async (id) => {
    setErro(null)
    setTexto('')
    setOrigem(id ? { id, cartelas: null } : null)
    if (!id) return
    try {
      const doOutro = await buscarCartelas(id)
      // Ignora a resposta se já escolheram outro bingo enquanto esta carregava.
      setOrigem(o => o?.id === id ? { id, cartelas: doOutro } : o)
      setTexto(formatarFaixas(faixasDe(doOutro.keys())))
    } catch (err) { setErro(mensagemDeErro(err)) }
  }

  const vincular = async (e) => {
    e.preventDefault()
    setErro(null)
    setSalvando(true)
    try {
      const numeros = lerCartelas(texto, [...origem.cartelas.keys()])
      onAdicionadas(await vincularCartelas(bingo, cartelas, new Map(numeros.map(n => [n, origem.cartelas.get(n)]))))
      toast.success(plural(numeros.length, 'cartela vinculada', 'cartelas vinculadas'))
      onFechar()
    } catch (err) {
      setErro(err.code ? mensagemDeErro(err) : err.message)
      setSalvando(false)
    }
  }

  const campo = 'px-4 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0D47C8]'
  const vazio = origem?.cartelas?.size === 0
  return (
    <form onSubmit={vincular} className="mt-5 pt-5 border-t border-gray-200">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[14rem] text-sm font-medium text-gray-600">
          Bingo de onde vêm
          <select value={origem?.id || ''} onChange={e => escolher(e.target.value)} disabled={!bingos} className={`${campo} mt-1 w-full`}>
            <option value="">{bingos ? 'Escolha um bingo' : 'Carregando…'}</option>
            {bingos?.map(b => <option key={b.id} value={b.id}>{b.premio || 'Sem prêmio'}, {b.data?.split('-').reverse().join('/')}</option>)}
          </select>
        </label>
        {origem?.cartelas && !vazio && (
          <>
            <label className="flex-1 min-w-[12rem] text-sm font-medium text-gray-600">
              Cartelas
              <input value={texto} onChange={e => { setTexto(e.target.value); setErro(null) }} autoComplete="off" className={`${campo} mt-1 w-full`} />
            </label>
            <button type="submit" disabled={salvando}
              className="bg-[#0D47C8] hover:bg-[#0a3aa5] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors disabled:opacity-60">
              {salvando ? 'Vinculando…' : 'Vincular cartelas'}
            </button>
          </>
        )}
      </div>
      <p className="text-sm text-gray-500 mt-2">
        {vazio
          ? 'Este bingo não tem os números salvos. Importe aqui o PDF que foi impresso.'
          : 'Elas mantêm o número e os números do papel, e entram como não vendidas.'}
      </p>
      <p role="alert" className="text-sm text-red-600 mt-2 empty:hidden">{erro}</p>
    </form>
  )
}
