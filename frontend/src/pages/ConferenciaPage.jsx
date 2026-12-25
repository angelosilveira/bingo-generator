import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { mensagemDeErro, useConferencia } from '../hooks/useConferencia'
import { useQuantosCabem } from '../hooks/useQuantosCabem'
import { buscarBingo, buscarBingoMaisRecente, marcarSorteado, zerarSorteio } from '../services/cartelas'
import { LETRAS, TOTAL_NUMEROS, apurar, formatarCartela, letraDe, numerosDaLetra } from '../utils/conferencia'
import './conferencia.css'

const CHAVE_ULTIMO_BINGO = 'conferencia:bingo'

export default function ConferenciaPage() {
  const { user } = useAuth()
  return user ? <ConferenciaDoBingo /> : <ConferenciaAvulsa />
}

/** Sem login (ou sem acesso ao banco): só a tabela, guardada nesta aba. */
function ConferenciaAvulsa({ bingo, aviso }) {
  const [sorteados, setSorteados] = useState([])
  return (
    <Tela
      bingo={bingo}
      sorteados={sorteados}
      onMarcar={(n, sorteado) => setSorteados(s => sorteado ? [...s, n] : s.filter(x => x !== n))}
      onZerar={() => setSorteados([])}
      aviso={aviso || <><Link to="/login">Entre na sua conta</Link> para conferir as cartelas vendidas.</>}
    />
  )
}

function useBingoDaTela() {
  const [params] = useSearchParams()
  const pedido = params.get('bingo')
  const [estado, setEstado] = useState({ bingo: null, carregando: true, erro: null })

  useEffect(() => {
    let ativo = true
    const carregar = async () => {
      const id = pedido || localStorage.getItem(CHAVE_ULTIMO_BINGO)
      const bingo = (id && await buscarBingo(id)) || await buscarBingoMaisRecente()
      if (!ativo) return
      if (bingo) localStorage.setItem(CHAVE_ULTIMO_BINGO, bingo.id)
      setEstado({ bingo, carregando: false, erro: null })
    }
    carregar().catch(erro => ativo && setEstado({ bingo: null, carregando: false, erro }))
    return () => { ativo = false }
  }, [pedido])

  return estado
}

function ConferenciaDoBingo() {
  const { bingo, carregando: carregandoBingo, erro: erroBingo } = useBingoDaTela()
  const { cartelas, vendidas, sorteados, carregando, erro } = useConferencia(bingo?.id)
  const apuracao = useMemo(
    () => cartelas && vendidas && sorteados ? apurar(cartelas, vendidas, sorteados) : null,
    [cartelas, vendidas, sorteados])

  if (erro || erroBingo) return <ConferenciaAvulsa bingo={bingo} aviso={mensagemDeErro(erro || erroBingo)} />
  if (!carregandoBingo && !bingo)
    return <ConferenciaAvulsa aviso={<><Link to="/novo">Crie um bingo</Link> para conferir as cartelas.</>} />
  if (carregando) return <div className="conf conf-carregando">Carregando o bingo…</div>

  const falhou = err => toast.error(mensagemDeErro(err))
  const linkCartelas = `/cartelas/${bingo.id}`

  let aviso = null
  if (vendidas.size === 0)
    aviso = <>Nenhuma cartela vendida ainda. <Link to={linkCartelas}>Registre as vendidas</Link> para começar a conferir.</>
  else if (apuracao.semNumeros.length > 0)
    aviso = <><strong>{apuracao.semNumeros.length} vendidas fora da conferência</strong>, sem os números salvos. <Link to={linkCartelas}>Importe o PDF impresso</Link>.</>

  return (
    <Tela
      bingo={bingo}
      sorteados={sorteados}
      onMarcar={(n, sorteado) => marcarSorteado(bingo.id, n, sorteado).catch(falhou)}
      onZerar={() => zerarSorteio(bingo.id).catch(falhou)}
      apuracao={apuracao}
      aviso={aviso}
    />
  )
}

function Tela({ bingo, sorteados, onMarcar, onZerar, apuracao, aviso }) {
  const alternar = (n) => {
    const jaSaiu = sorteados.includes(n)
    if (jaSaiu && !window.confirm(`Desmarcar o número ${n}?`)) return
    onMarcar(n, !jaSaiu)
  }
  const zerar = () => {
    if (window.confirm('Zerar todos os números sorteados?')) onZerar()
  }

  return (
    <main className="conf">
      <header className="conf-topo">
        <h1>BINGO</h1>
        <p className="conf-premio">{bingo?.premio || 'Tabela de conferência'}</p>
        <p className="conf-placar"><strong>{sorteados.length}</strong> sorteados</p>
        <p className="conf-placar"><strong>{TOTAL_NUMEROS - sorteados.length}</strong> faltam</p>
        <nav>
          {bingo && <Link to={`/cartelas/${bingo.id}`}>Cartelas</Link>}
          <button type="button" onClick={zerar} disabled={sorteados.length === 0}>Zerar</button>
        </nav>
      </header>
      <Ultimos sorteados={sorteados} />
      <Tabela sorteados={sorteados} onAlternar={alternar} />
      <Resultado apuracao={apuracao} aviso={aviso} />
    </main>
  )
}

function Ultimos({ sorteados }) {
  const ultimo = sorteados.at(-1)
  const anteriores = sorteados.slice(0, -1).reverse()
  const [ref, cabem] = useQuantosCabem(anteriores.length)

  return (
    <section className="conf-ultimos" aria-label="Últimos números sorteados">
      <div className="conf-ultimo" aria-live="polite">
        {ultimo
          ? <><span className="conf-rotulo">Último</span><b key={ultimo}><i>{letraDe(ultimo)}</i>{ultimo}</b></>
          : <span className="conf-vazio">Toque no primeiro número sorteado</span>}
      </div>
      {anteriores.length > 0 && (
        <ol className="conf-anteriores" ref={ref} aria-label="Anteriores, do mais recente ao mais antigo">
          {anteriores.slice(0, cabem).map(n => <li key={n}><i>{letraDe(n)}</i>{n}</li>)}
        </ol>
      )}
    </section>
  )
}

function Tabela({ sorteados, onAlternar }) {
  const ordem = new Map(sorteados.map((n, i) => [n, i + 1]))
  return (
    <section className="conf-tabela" aria-label="Tabela de conferência">
      <div className="conf-grade">
        {LETRAS.map((letra, i) => [
          <div key={letra} className="conf-letra">{letra}</div>,
          ...numerosDaLetra(i).map(n => (
            <button key={n} type="button" className="conf-numero" aria-pressed={ordem.has(n)} onClick={() => onAlternar(n)}>
              <span>{n}</span>
              {ordem.has(n) && <small>{ordem.get(n)}º</small>}
            </button>
          )),
        ])}
      </div>
    </section>
  )
}

function Resultado({ apuracao, aviso }) {
  const { porDuas = [], porUma = [], vencedoras = [], bolaDaVitoria, emJogo } = apuracao || {}
  const venceu = vencedoras.length > 0
  return (
    <aside className="conf-resultado" aria-label="Situação das cartelas vendidas">
      <Quadro titulo="Por 2 números" cartelas={porDuas} ativo={!!apuracao} />
      <Quadro titulo="Por 1 número" cartelas={porUma} ativo={!!apuracao} />
      <section className={`conf-quadro conf-canhoto ${venceu ? 'venceu' : ''}`} aria-live="assertive">
        <h2>{vencedoras.length > 1 ? `${vencedoras.length} vencedoras` : 'Vencedora'}</h2>
        {venceu ? (
          <>
            {vencedoras.length === 1
              ? <strong className="conf-vencedora">{formatarCartela(vencedoras[0])}</strong>
              : <ListaCartelas cartelas={vencedoras} />}
            <p>Fechou na {bolaDaVitoria}ª bola</p>
          </>
        ) : <p className="conf-espera">{apuracao && 'Ninguém fechou a cartela ainda'}</p>}
      </section>
      <p className="conf-rodape">{aviso || <>{emJogo} cartelas vendidas em jogo</>}</p>
    </aside>
  )
}

function Quadro({ titulo, cartelas, ativo }) {
  return (
    <section className="conf-quadro">
      <h2>{titulo}</h2>
      <strong className="conf-total">{ativo && cartelas.length}</strong>
      <ListaCartelas cartelas={cartelas} />
    </section>
  )
}

/** Mostra as cartelas que cabem; o resto vira "+12" em vez de sumir ou rolar. */
function ListaCartelas({ cartelas }) {
  const [ref, cabem] = useQuantosCabem(cartelas.length)
  const mostrar = cartelas.length > cabem ? Math.max(0, cabem - 1) : cartelas.length
  const resto = cartelas.length - mostrar
  return (
    <ul className="conf-lista" ref={ref}>
      {cartelas.slice(0, mostrar).map(n => <li key={n}>{formatarCartela(n)}</li>)}
      {resto > 0 && <li>+{resto}</li>}
    </ul>
  )
}
