import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, MapPin, MessageSquare, Phone, RefreshCw } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { faixasDe, formatarCartela, formatarFaixas } from '../utils/conferencia'
import { filtrarVendas } from '../utils/vendas'

const CAMPO = 'w-full px-4 py-3 border border-gray-300 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0D47C8]'
const CARTAO = 'bg-white rounded-xl shadow-sm border border-gray-100 p-4 sm:p-5 mb-5'
const VAZIA = { numero: '', nome: '', endereco: '', telefone: '', obs: '', pago: false }

/**
 * Registro e lista de vendas, igual para vendedor e organizador.
 * @param {{ api: object, organizador?: boolean, onSessaoExpirada?: () => void }} props
 */
export default function PainelVendas({ api, organizador = false, onSessaoExpirada }) {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [form, setForm] = useState(VAZIA)
  const [busca, setBusca] = useState('')
  const formRef = useRef(null)
  const numeroRef = useRef(null)
  const nomeRef = useRef(null)

  const tratar = useCallback((err) => {
    if (err.status === 401 && onSessaoExpirada) onSessaoExpirada()
    else setErro(err.message)
  }, [onSessaoExpirada])

  const carregar = useCallback(async () => {
    try { setDados(await api.listar()); setErro(null) } catch (err) { tratar(err) }
  }, [api, tratar])

  useEffect(() => {
    carregar()
    // Outra pessoa pode ter vendido enquanto esta aba estava escondida.
    const aoVoltar = () => document.visibilityState === 'visible' && carregar()
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [carregar])

  const porNumero = useMemo(() => new Map(dados?.vendas.map(v => [v.numero, v])), [dados])
  const semComprador = useMemo(() => new Set(dados?.semComprador), [dados])
  const existentes = useMemo(() => new Set(dados?.cartelas), [dados])

  if (!dados) {
    return erro
      ? <div className={CARTAO}><p role="alert" className="text-red-700 text-sm">{erro}</p><button type="button" onClick={carregar} className="mt-3 text-sm font-semibold text-[#0D47C8] underline">Tentar de novo</button></div>
      : <p className="text-gray-500 py-10 text-center">Carregando as vendas…</p>
  }

  const { vendas, cartelas, sorteioComecou } = dados
  const vendidas = vendas.length + dados.semComprador.length
  const pendentes = vendas.filter(v => !v.pago).length
  const encerrado = sorteioComecou && !organizador
  const visiveis = filtrarVendas(vendas, busca)

  const n = Number(form.numero)
  const avisoNumero = !form.numero ? null
    : porNumero.has(n) ? `A cartela ${n} já foi vendida para ${porNumero.get(n).nome}.`
    : !existentes.has(n) ? `A cartela ${form.numero} não existe neste bingo.`
    : semComprador.has(n) && !organizador ? `A cartela ${n} já foi marcada como vendida pelo organizador.`
    : null

  const executar = async (acao) => {
    if (ocupado) return
    setOcupado(true)
    setErro(null)
    try { await acao() } catch (err) {
      tratar(err)
      if (err.status === 409) carregar() // alguém chegou antes: mostra a situação atual
    } finally { setOcupado(false) }
  }
  const confirmarNoSorteio = () => !sorteioComecou ||
    window.confirm('O sorteio deste bingo já começou. Mudar as vendas agora muda quem está concorrendo. Continuar?')

  const registrar = (e) => {
    e.preventDefault()
    if (avisoNumero || !confirmarNoSorteio()) return
    executar(async () => {
      const venda = await api.registrar({ ...form, numero: n })
      setDados(d => ({
        ...d,
        vendas: [...d.vendas, venda].sort((a, b) => a.numero - b.numero),
        semComprador: d.semComprador.filter(x => x !== venda.numero),
      }))
      setForm(VAZIA)
      toast.success(`Cartela ${venda.numero} registrada para ${venda.nome}`)
      numeroRef.current?.focus()
    })
  }
  const alternarPago = (v) => executar(async () => {
    await api.marcarPago(v.numero, !v.pago)
    setDados(d => ({ ...d, vendas: d.vendas.map(x => x.numero === v.numero ? { ...x, pago: !v.pago } : x) }))
  })
  const desfazer = (v) => {
    if (!window.confirm(`Desfazer a venda da cartela ${v.numero} (${v.nome})?\n\nEla volta a ficar disponível e sai da conferência.`)) return
    if (!confirmarNoSorteio()) return
    executar(async () => {
      await api.desfazer(v.numero)
      setDados(d => ({ ...d, vendas: d.vendas.filter(x => x.numero !== v.numero) }))
      toast.success(`Venda da cartela ${v.numero} desfeita`)
    })
  }
  const escolher = (numero) => {
    if (porNumero.has(numero)) {
      setBusca(String(numero))
      setTimeout(() => document.getElementById('lista-de-vendas')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    } else {
      setForm(f => ({ ...f, numero: String(numero) }))
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setTimeout(() => nomeRef.current?.focus({ preventScroll: true }), 300)
    }
  }
  const campo = (nome) => ({ value: form[nome], onChange: e => setForm(f => ({ ...f, [nome]: e.target.value })) })

  return (
    <>
      <dl className="grid grid-cols-3 gap-2 sm:gap-3 mb-5 text-center">
        {[[vendidas, 'vendidas'], [cartelas.length - vendidas, 'disponíveis'], [pendentes, 'a receber']].map(([valor, rotulo]) => (
          <div key={rotulo} className="bg-white rounded-xl shadow-sm border border-gray-100 py-3 flex flex-col-reverse">
            <dt className="text-xs sm:text-sm text-gray-500">{rotulo}</dt>
            <dd className="text-2xl sm:text-3xl font-black tabular-nums text-gray-800">{valor}</dd>
          </div>
        ))}
      </dl>

      {erro && <p role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl px-4 py-3 mb-5">{erro}</p>}

      <section ref={formRef} className={`${CARTAO} scroll-mt-4`}>
        <h2 className="font-bold text-gray-800 mb-3">Registrar venda</h2>
        {encerrado ? <p className="text-sm text-gray-600">O sorteio já começou. As vendas deste bingo estão encerradas.</p>
          : cartelas.length === 0 ? <p className="text-sm text-gray-600">Este bingo ainda não tem cartelas.</p> : (
            <form onSubmit={registrar} className="grid sm:grid-cols-2 gap-3">
              <label className="text-sm font-medium text-gray-600">Número da cartela
                <input ref={numeroRef} required inputMode="numeric" pattern="[0-9]*" autoComplete="off" aria-invalid={!!avisoNumero} aria-describedby="aviso-numero"
                  value={form.numero} onChange={e => setForm(f => ({ ...f, numero: e.target.value.replace(/\D/g, '') }))} className={`${CAMPO} mt-1 font-bold`} />
              </label>
              <label className="text-sm font-medium text-gray-600">Nome do comprador
                <input ref={nomeRef} required maxLength={120} autoComplete="off" {...campo('nome')} className={`${CAMPO} mt-1`} />
              </label>
              <p id="aviso-numero" role="alert" className="sm:col-span-2 text-sm text-red-700 empty:hidden">{avisoNumero}</p>
              <label className="text-sm font-medium text-gray-600">Telefone
                <input required type="tel" maxLength={30} autoComplete="off" {...campo('telefone')} className={`${CAMPO} mt-1`} />
              </label>
              <label className="text-sm font-medium text-gray-600">Endereço
                <input required maxLength={300} autoComplete="off" {...campo('endereco')} className={`${CAMPO} mt-1`} />
              </label>
              <label className="sm:col-span-2 text-sm font-medium text-gray-600">Observações (opcional)
                <input maxLength={500} autoComplete="off" placeholder="Ex.: paga no sábado" {...campo('obs')} className={`${CAMPO} mt-1`} />
              </label>
              <label className="flex items-center gap-3 py-2 text-sm font-semibold text-gray-700">
                <input type="checkbox" checked={form.pago} onChange={e => setForm(f => ({ ...f, pago: e.target.checked }))} className="w-5 h-5 accent-[#0D47C8]" /> Já pagou
              </label>
              <button type="submit" disabled={ocupado || !!avisoNumero}
                className="flex items-center justify-center gap-2 bg-[#0D47C8] hover:bg-[#0a3aa5] text-white font-bold px-5 py-3 rounded-lg transition-colors disabled:opacity-60">
                {ocupado && <Loader2 size={16} className="animate-spin" />} Registrar venda
              </button>
            </form>
          )}
      </section>

      {cartelas.length > 0 && <Mapa cartelas={cartelas} porNumero={porNumero} semComprador={semComprador} bloqueado={encerrado} organizador={organizador} onEscolher={escolher} />}

      {organizador && dados.semComprador.length > 0 && (
        <p className="bg-amber-50 border border-amber-300 text-amber-900 text-sm rounded-xl px-4 py-3 mb-5 break-words">
          <strong>{dados.semComprador.length} vendidas sem comprador:</strong> {formatarFaixas(faixasDe(dados.semComprador))}. Elas concorrem. Registre a venda para guardar de quem é.
        </p>
      )}

      <section id="lista-de-vendas" className={`${CARTAO} scroll-mt-4`}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-bold text-gray-800">Vendas registradas</h2>
          <button type="button" disabled={ocupado} onClick={() => executar(carregar)} className="flex items-center gap-1.5 text-sm font-semibold text-[#0D47C8] py-1">
            <RefreshCw size={14} /> Atualizar
          </button>
        </div>
        {vendas.length === 0 ? <p className="text-sm text-gray-500">Nenhuma venda registrada ainda.</p> : (
          <>
            <input type="search" value={busca} onChange={e => setBusca(e.target.value)} aria-label="Buscar venda"
              placeholder="Buscar por número, nome ou telefone" className={CAMPO} />
            <p className="text-sm text-gray-500 mt-2">{vendas.length - pendentes} pagas, {pendentes} pendentes</p>
            {visiveis.length === 0 && <p className="text-sm text-gray-500 py-4">Nada encontrado para “{busca}”.</p>}
            <ul className="divide-y divide-gray-100 mt-2">
              {visiveis.map(v => (
                <li key={v.numero} className="py-3 flex flex-wrap items-start gap-x-4 gap-y-2">
                  <span className="font-black tabular-nums text-[#0D47C8] text-lg w-14">{formatarCartela(v.numero)}</span>
                  <div className="flex-1 min-w-[12rem] text-sm text-gray-600 break-words">
                    <strong className="block text-gray-800">{v.nome}</strong>
                    <a href={`tel:${v.telefone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1.5 underline-offset-2 hover:underline"><Phone size={13} /> {v.telefone}</a>
                    <span className="flex items-center gap-1.5"><MapPin size={13} className="shrink-0" /> {v.endereco}</span>
                    {v.obs && <span className="flex items-center gap-1.5"><MessageSquare size={13} className="shrink-0" /> {v.obs}</span>}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" disabled={ocupado} aria-pressed={v.pago} onClick={() => alternarPago(v)}
                      className={`text-sm font-semibold px-3 py-2 rounded-lg border transition-colors ${v.pago ? 'bg-green-50 border-green-300 text-green-800' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
                      {v.pago ? '✓ Pago' : 'Marcar pago'}
                    </button>
                    {!encerrado && (
                      <button type="button" disabled={ocupado} onClick={() => desfazer(v)} className="text-sm font-semibold px-3 py-2 rounded-lg text-red-700 hover:bg-red-50 transition-colors">Desfazer</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  )
}

function Mapa({ cartelas, porNumero, semComprador, bloqueado, organizador, onEscolher }) {
  const [aberto, setAberto] = useState(false)
  return (
    <section className={CARTAO}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto(a => !a)} className="w-full flex items-center justify-between font-bold text-gray-800">
        Mapa das cartelas <span className="text-sm font-semibold text-[#0D47C8]">{aberto ? 'Esconder' : 'Mostrar'}</span>
      </button>
      {aberto && (
        <>
          <p className="text-sm text-gray-500 mt-2 mb-3">Azul já foi vendida. Toque em uma branca para vender.</p>
          <div className="grid gap-1.5 grid-cols-[repeat(auto-fill,minmax(3.4rem,1fr))]">
            {cartelas.map(n => {
              const comprador = porNumero.get(n)
              const vendida = !!comprador || semComprador.has(n)
              const inutil = !comprador && (bloqueado || (vendida && !organizador))
              return (
                <button key={n} type="button" disabled={inutil} onClick={() => onEscolher(n)}
                  aria-label={`Cartela ${n}, ${comprador ? `vendida para ${comprador.nome}` : vendida ? 'vendida' : 'disponível'}`}
                  className={`py-2.5 rounded-md text-sm font-bold tabular-nums border ${vendida ? 'bg-[#0D47C8] border-[#0D47C8] text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-[#0D47C8]'}`}>
                  {n}
                </button>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}
