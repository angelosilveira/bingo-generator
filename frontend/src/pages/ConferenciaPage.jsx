import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { mensagemDeErro, useConferencia, useDurou } from '../hooks/useConferencia'
import { useProntoOffline } from '../hooks/useProntoOffline'
import { useLetraQueCabe } from '../hooks/useLetraQueCabe'
import { useQuantosCabem } from '../hooks/useQuantosCabem'
import { useTelaAcesa } from '../hooks/useTelaAcesa'
import {
  buscarIdMaisRecente, desmarcarPedra, marcarPedra, ouvirBingo, restaurarSorteio, zerarSorteio,
} from '../services/cartelas'
import { LETRAS, TOTAL_NUMEROS, apurar, formatarCartela, letraDe, numerosDaLetra, numerosDoBingo } from '../utils/conferencia'
import { listarPedras, posicaoAoMarcar } from '../utils/sorteio'
import './conferencia.css'

const CHAVE_ULTIMO_BINGO = 'conferencia:bingo'
const CHAVE_AVULSA = 'conferencia:avulsa'

export default function ConferenciaPage() {
  const { user } = useAuth()
  return user ? <ConferenciaDoBingo /> : <ConferenciaAvulsa />
}

function lerAvulsa() {
  try { return JSON.parse(localStorage.getItem(CHAVE_AVULSA)) || { ordem: {} } } catch { return { ordem: {} } }
}

/** Sem login (ou sem acesso ao banco): só a tabela, guardada neste aparelho. */
function ConferenciaAvulsa({ bingo, aviso }) {
  const [{ ordem, anterior }, setSorteio] = useState(lerAvulsa)
  const mudar = (f) => setSorteio(atual => {
    const novo = f(atual)
    localStorage.setItem(CHAVE_AVULSA, JSON.stringify(novo))
    return novo
  })
  const sem = (o, n) => Object.fromEntries(Object.entries(o).filter(([k]) => Number(k) !== n))

  return (
    <Tela
      bingo={bingo}
      sorteados={listarPedras(ordem)}
      onMarcar={n => mudar(s => ({ ...s, ordem: { ...s.ordem, [n]: posicaoAoMarcar(n, s.ordem, s.desmarcada) }, desmarcada: null }))}
      onDesmarcar={n => mudar(s => ({ ...s, ordem: sem(s.ordem, n), desmarcada: { pedra: n, posicao: s.ordem[n] } }))}
      onZerar={() => mudar(s => ({ ordem: {}, anterior: s.ordem }))}
      onRestaurar={anterior && (() => mudar(s => ({ ordem: s.anterior })))}
      aviso={aviso || <><Link to="/login">Entre na sua conta</Link> para conferir as cartelas vendidas.</>}
    />
  )
}

function useBingoDaTela() {
  const [params] = useSearchParams()
  const pedido = params.get('bingo')
  const [id, setId] = useState(() => pedido || localStorage.getItem(CHAVE_ULTIMO_BINGO))
  const [estado, setEstado] = useState({ carregando: true })

  useEffect(() => { if (pedido) setId(pedido) }, [pedido])

  useEffect(() => {
    let ativo = true
    const falhar = erro => ativo && setEstado({ erro })
    const usarMaisRecente = () => buscarIdMaisRecente().then(recente => {
      if (!ativo) return
      if (recente && recente !== id) setId(recente)
      else setEstado({ bingo: null })
    }, falhar)

    setEstado({ carregando: true })
    if (!id) { usarMaisRecente(); return () => { ativo = false } }

    const encerrar = ouvirBingo(id, (bingo, { doDisco }) => {
      if (bingo) {
        localStorage.setItem(CHAVE_ULTIMO_BINGO, id)
        setEstado({ bingo })
      } else if (doDisco) falhar({ code: 'unavailable' })
      else usarMaisRecente()
    }, falhar)
    return () => { ativo = false; encerrar() }
  }, [id])

  return estado
}

function ConferenciaDoBingo() {
  const { bingo, carregando: carregandoBingo, erro: erroBingo } = useBingoDaTela()
  const {
    cartelas, vendidas, compradores, ordem, anterior, sorteados, sorteioSalvo, sorteioDesconhecido, sincronizado, carregando, erro,
  } = useConferencia(bingo?.id)
  const apuracao = useMemo(
    () => cartelas && vendidas && sorteados ? apurar(cartelas, vendidas, sorteados) : null,
    [cartelas, vendidas, sorteados])
  const semInternet = useDurou(sorteioSalvo === false, 2500)
  const numeros = useMemo(() => bingo && cartelas ? numerosDoBingo(bingo, cartelas) : [], [bingo, cartelas])
  const offline = useProntoOffline({
    sincronizado,
    totalCartelas: numeros.length,
    semNumeros: cartelas ? numeros.filter(n => !cartelas.has(n)).length : 0,
  })
  // Duas marcações rápidas podem chegar antes de a tela atualizar; não repete a posição.
  const ultimaPosicao = useRef(0)
  const desmarcada = useRef(null)

  if (erroBingo?.code === 'unavailable')
    return <div className="conf conf-carregando">{mensagemDeErro(erroBingo)}</div>
  if (erro || erroBingo) return <ConferenciaAvulsa bingo={bingo} aviso={mensagemDeErro(erro || erroBingo)} />
  if (!carregandoBingo && !bingo)
    return <ConferenciaAvulsa aviso={<><Link to="/novo">Crie um bingo</Link> para conferir as cartelas.</>} />
  if (carregandoBingo || carregando) return <div className="conf conf-carregando">Carregando o bingo…</div>

  const falhou = err => toast.error(mensagemDeErro(err))
  const linkCartelas = `/cartelas/${bingo.id}`
  const marcar = (n) => {
    const posicao = posicaoAoMarcar(n, ordem, desmarcada.current, ultimaPosicao.current)
    ultimaPosicao.current = Math.max(ultimaPosicao.current, posicao)
    desmarcada.current = null
    marcarPedra(bingo.id, n, posicao).catch(falhou)
  }
  const desmarcar = (n) => {
    desmarcada.current = { pedra: n, posicao: ordem[n] }
    desmarcarPedra(bingo.id, n).catch(falhou)
  }

  let aviso = null
  if (sorteioDesconhecido && semInternet)
    aviso = <strong>Sem internet, e este bingo nunca foi aberto neste aparelho. Pedras marcadas em outro não aparecem aqui.</strong>
  else if (vendidas.size === 0)
    aviso = <>Nenhuma cartela vendida. <Link to={linkCartelas}>Registrar vendidas</Link></>
  else if (apuracao.semNumeros.length > 0)
    aviso = <><strong>{apuracao.semNumeros.length} de {vendidas.size} vendidas fora da conferência</strong>, sem os números salvos. <Link to={linkCartelas}>Importe o PDF impresso</Link>.</>

  return (
    <Tela
      key={bingo.id}
      bingo={bingo}
      sorteados={sorteados}
      vendidas={vendidas.size}
      onMarcar={marcar}
      onDesmarcar={desmarcar}
      onZerar={() => zerarSorteio(bingo.id, ordem).catch(falhou)}
      onRestaurar={anterior && (() => restaurarSorteio(bingo.id, anterior).catch(falhou))}
      apuracao={apuracao}
      cartelas={cartelas}
      compradores={compradores}
      aviso={aviso}
      semInternet={semInternet}
      offline={<ProntoOffline offline={offline} totalCartelas={numeros.length} linkCartelas={linkCartelas} />}
    />
  )
}

const nomeDaPedra = (n) => `${letraDe(n)}${n}`

function Tela({ bingo, sorteados, vendidas, onMarcar, onDesmarcar, onZerar, onRestaurar, apuracao, cartelas, compradores, aviso, semInternet, offline }) {
  useTelaAcesa()
  const premio = bingo?.premio?.trim() || 'Tabela de conferência'
  // Nome longo vai em duas linhas; a folga cobre a quebra, que não cai bem no meio.
  const premioLongo = premio.length > 22
  const letrasPorLinha = premioLongo ? Math.ceil(premio.length / 2) + 5 : Math.max(6, premio.length)
  const [pergunta, setPergunta] = useState(null) // pedra já marcada em que tocaram
  // Abriu com sorteio em andamento: voltou de uma queda, ou é uma segunda tela.
  const [retomadoCom] = useState(sorteados.length)
  const [retomadaVista, setRetomadaVista] = useState(false)

  const responderSim = () => {
    setPergunta(null)
    // Outro aparelho pode ter desmarcado com a pergunta aberta: aí não há o que mudar.
    if (sorteados.includes(pergunta)) onDesmarcar(pergunta)
  }
  const zerar = () => {
    if (!window.confirm(`Zerar as ${sorteados.length} pedras sorteadas?`)) return
    onZerar()
  }

  return (
    <main className="conf">
      <header className="conf-topo">
        <h1>BINGO</h1>
        <div className={`conf-premio ${premioLongo ? 'longo' : ''}`}>
          <p style={{ '--letras': letrasPorLinha }}>{premio}</p>
        </div>
        {vendidas !== undefined && (
          <p className="conf-placar conf-vendidas"><strong>{vendidas}</strong> {vendidas === 1 ? 'vendida' : 'vendidas'}</p>
        )}
        <p className="conf-placar"><strong>{sorteados.length}</strong> sorteados</p>
        <p className="conf-placar"><strong>{TOTAL_NUMEROS - sorteados.length}</strong> faltam</p>
        <nav>
          {bingo && <Link to={`/cartelas/${bingo.id}`}>Cartelas</Link>}
          <button type="button" onClick={zerar} disabled={sorteados.length === 0}>Zerar</button>
        </nav>
      </header>

      <Ultimos sorteados={sorteados} onRestaurar={onRestaurar} />
      <Tabela sorteados={sorteados} onTocar={n => sorteados.includes(n) ? setPergunta(n) : onMarcar(n)} />
      <Resultado apuracao={apuracao} cartelas={cartelas} compradores={compradores} sorteados={sorteados} aviso={aviso} semInternet={semInternet} offline={offline} />

      {pergunta && (
        <Dialogo titulo={`Desmarcar ${nomeDaPedra(pergunta)}?`} onFechar={() => setPergunta(null)}>
          <div className="conf-acoes conf-sim-nao">
            <button type="button" onClick={responderSim}>Sim</button>
            <button type="button" onClick={() => setPergunta(null)}>Não</button>
          </div>
        </Dialogo>
      )}

      {/* Some sozinho quando sai a próxima pedra, para não prender um telão sem mouse. */}
      {retomadoCom > 0 && !retomadaVista && sorteados.length === retomadoCom && (
        <Dialogo titulo={`Sorteio em andamento: ${retomadoCom} ${retomadoCom === 1 ? 'pedra' : 'pedras'}`} onFechar={() => setRetomadaVista(true)}>
          <p>Últimas marcadas, da mais recente para trás:</p>
          <p className="conf-retomada">{sorteados.slice(-5).reverse().map(nomeDaPedra).join('  ')}</p>
          <p>Conte as pedras que já saíram do globo. Se faltar alguma aqui, marque-a antes de sortear a próxima.</p>
          <div className="conf-acoes">
            <button type="button" onClick={() => setRetomadaVista(true)}>Continuar sorteio</button>
          </div>
        </Dialogo>
      )}
    </main>
  )
}

function Dialogo({ titulo, className = '', onFechar, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialogo = ref.current
    dialogo.showModal()
    return () => dialogo.close()
  }, [])
  return (
    <dialog ref={ref} className={`conf-dialogo ${className}`} aria-label={titulo} onCancel={e => { e.preventDefault(); onFechar() }}>
      <h2>{titulo}</h2>
      {children}
    </dialog>
  )
}

function Ultimos({ sorteados, onRestaurar }) {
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
      {!ultimo && onRestaurar && <button type="button" className="conf-restaurar" onClick={onRestaurar}>Desfazer o zerar</button>}
      {anteriores.length > 0 && (
        <ol className="conf-anteriores" ref={ref} aria-label="Anteriores, do mais recente ao mais antigo">
          {anteriores.slice(0, cabem).map(n => <li key={n}><i>{letraDe(n)}</i>{n}</li>)}
        </ol>
      )}
    </section>
  )
}

function Tabela({ sorteados, onTocar }) {
  const ordem = new Map(sorteados.map((n, i) => [n, i + 1]))
  return (
    <section className="conf-tabela" aria-label="Tabela de conferência">
      <div className="conf-grade">
        {LETRAS.map((letra, i) => [
          <div key={letra} className="conf-letra">{letra}</div>,
          ...numerosDaLetra(i).map(n => (
            <button key={n} type="button" className="conf-numero" aria-pressed={ordem.has(n)} onClick={() => onTocar(n)}>
              <span>{n}</span>
              {ordem.has(n) && <small>{ordem.get(n)}º</small>}
            </button>
          )),
        ])}
      </div>
    </section>
  )
}

function Resultado({ apuracao, cartelas, compradores, sorteados, aviso, semInternet, offline }) {
  const { porDuas = [], porUma = [], vencedoras = [], bolaDaVitoria, emJogo } = apuracao || {}
  const venceu = vencedoras.length > 0
  const [conferindo, setConferindo] = useState(null) // cartela vencedora aberta na tela
  // Só o nome vai para o telão; telefone e endereço ficam na tela Vendas.
  const nomeDe = (n) => compradores?.get(n)?.nome
  const maiorNome = Math.max(8, ...vencedoras.map(n => nomeDe(n)?.length || 0))
  // Até 3, cada vencedora tem a sua linha com o nome; mais que isso, os nomes ficam em "Ver números".
  const emLinhas = vencedoras.length > 1 && vencedoras.length <= 3 && vencedoras.some(nomeDe)
  return (
    <aside className="conf-resultado" aria-label="Situação das cartelas vendidas">
      <Quadro titulo="Por 2 números" cartelas={porDuas} ativo={!!apuracao} />
      <Quadro titulo="Por 1 número" cartelas={porUma} ativo={!!apuracao} />
      <section className={`conf-quadro conf-canhoto ${venceu ? 'venceu' : ''} ${vencedoras.length > 2 ? 'muitas' : ''}`} aria-live="assertive">
        <h2>{vencedoras.length > 1 ? `${vencedoras.length} vencedoras` : 'Vencedora'}</h2>
        {venceu ? (
          <>
            {vencedoras.length === 1
              ? <strong className="conf-vencedora">{formatarCartela(vencedoras[0])}</strong>
              : emLinhas
                ? (
                  <ul className="conf-ganhadores" style={{ '--letras': maiorNome, '--linhas': vencedoras.length }}>
                    {vencedoras.map(n => <li key={n}><b>{formatarCartela(n)}</b><span>{nomeDe(n) || 'Sem comprador registrado'}</span></li>)}
                  </ul>
                )
                : <ListaCartelas cartelas={vencedoras} />}
            {vencedoras.length === 1 && nomeDe(vencedoras[0]) && (
              <p className="conf-ganhador" style={{ '--letras': maiorNome }}>{nomeDe(vencedoras[0])}</p>
            )}
            <div className="conf-fechou">
              <p>{vencedoras.length > 1 ? 'Fecharam' : 'Fechou'} na {bolaDaVitoria}ª pedra</p>
              <button type="button" className="conf-ver-numeros" onClick={() => setConferindo(vencedoras[0])}>Ver números</button>
            </div>
          </>
        ) : <p className="conf-espera">{apuracao && 'Ninguém fechou a cartela ainda'}</p>}
      </section>
      {vencedoras.includes(conferindo) && (
        <CartelaVencedora
          numero={conferindo}
          numeros={cartelas.get(conferindo)}
          vencedoras={vencedoras}
          nomeDe={nomeDe}
          sorteados={sorteados}
          bolaDaVitoria={bolaDaVitoria}
          onEscolher={setConferindo}
          onFechar={() => setConferindo(null)}
        />
      )}
      <div className="conf-rodape" role="status">
        {aviso || <><strong>{emJogo}</strong> {emJogo === 1 ? 'cartela vendida' : 'cartelas vendidas'} em jogo</>}
        {apuracao && (semInternet
          ? <strong className="conf-offline">Sem internet. O sorteio está salvo neste aparelho.</strong>
          : offline)}
      </div>
    </aside>
  )
}

/** A cartela como no papel, com a ordem em que cada pedra saiu, para o público conferir. */
function CartelaVencedora({ numero, numeros, vencedoras, nomeDe, sorteados, bolaDaVitoria, onEscolher, onFechar }) {
  const ultima = sorteados[bolaDaVitoria - 1]
  const celulas = [...numeros.slice(0, 12), null, ...numeros.slice(12)] // null é o LIVRE do centro
  return (
    <Dialogo titulo={`Cartela ${formatarCartela(numero)}`} className="conf-prova" onFechar={onFechar}>
      <p className="conf-prova-nome">{nomeDe(numero) || 'Comprador não registrado'}</p>
      <p>Fechou na {bolaDaVitoria}ª pedra, com {nomeDaPedra(ultima)}.</p>
      {vencedoras.length > 1 && (
        <div className="conf-abas" role="group" aria-label="Cartelas vencedoras">
          {vencedoras.map(n => (
            <button key={n} type="button" aria-pressed={n === numero} onClick={() => onEscolher(n)}>
              {formatarCartela(n)}{nomeDe(n) && <span>{nomeDe(n)}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="conf-papel">
        <div className="conf-cartela">
          {LETRAS.map(l => <div key={l} className="conf-cartela-letra">{l}</div>)}
          {celulas.map(n => n === null
            ? <div key="livre" className="conf-cartela-livre">★<small>LIVRE</small></div>
            : (
              <div key={n} className={`conf-cartela-numero ${n === ultima ? 'ultima' : ''}`}>
                <span>{n}</span>
                <small>{sorteados.indexOf(n) + 1}º</small>
              </div>
            ))}
        </div>
      </div>
      <div className="conf-acoes">
        <button type="button" onClick={onFechar}>Fechar</button>
      </div>
    </Dialogo>
  )
}

/** Linha do rodapé que diz se dá para levar este aparelho a um lugar sem internet. */
function ProntoOffline({ offline, totalCartelas, linkCartelas }) {
  const [aberto, setAberto] = useState(false)
  const { app, dados, numeros, pronto, desenvolvimento } = offline
  // Logo ao abrir, a verificação ainda está correndo: não alarma à toa.
  const falta = useDurou(!pronto, 4000)

  const abrir = () => {
    setAberto(true)
    // Pede ao navegador para não apagar os dados quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {})
  }
  const itens = [
    [app, 'O sistema abre sem internet',
      desenvolvimento
        ? 'Este endereço é o de desenvolvimento e não abre sem internet. No bingo, use o site publicado ou o comando npm run evento.'
        : 'Recarregue a página com internet e espere alguns segundos.'],
    [dados, 'Vendas e sorteio deste bingo guardados aqui',
      'Mantenha esta página aberta com internet. Não use aba anônima.'],
    [numeros, totalCartelas ? `Números das ${totalCartelas} cartelas guardados aqui` : 'Números das cartelas guardados aqui',
      <>{totalCartelas ? 'Há cartelas sem os números do papel.' : 'Este bingo ainda não tem cartelas.'} <Link to={linkCartelas}>Abrir Cartelas</Link></>],
  ]

  return (
    <>
      <button type="button" className={`conf-pronto ${pronto ? 'sim' : ''}`} onClick={abrir}>
        {pronto ? '✓ Pronto para usar sem internet' : falta ? '⚠ Não está pronto para usar sem internet' : 'Verificando uso sem internet…'}
      </button>
      {aberto && (
        <Dialogo titulo={pronto ? 'Pronto para usar sem internet' : 'Falta preparar este aparelho'} onFechar={() => setAberto(false)}>
          <ul className="conf-checagem">
            {itens.map(([ok, texto, comoResolver]) => (
              <li key={texto} className={ok ? 'ok' : ''}>
                <b aria-hidden="true">{ok ? '✓' : '✗'}</b>
                <span><strong>{texto}</strong>{!ok && <small>{comoResolver}</small>}</span>
              </li>
            ))}
          </ul>
          <p>Vale só para este navegador, neste aparelho. Não saia da conta nem limpe os dados do navegador até o fim do bingo.</p>
          <div className="conf-acoes">
            <button type="button" onClick={() => setAberto(false)}>Fechar</button>
          </div>
        </Dialogo>
      )}
    </>
  )
}

function Quadro({ titulo, cartelas, ativo }) {
  return (
    // Com muitas cartelas por 2, esse quadro ganha altura dos outros.
    <section className={`conf-quadro ${cartelas.length > 12 ? 'cheio' : ''}`}>
      <h2>{titulo}</h2>
      <strong className="conf-total">{ativo && cartelas.length}</strong>
      <ListaCartelas cartelas={cartelas} minimoPorLinha={4} />
      <VerCartelas titulo={titulo} cartelas={cartelas} />
    </section>
  )
}

/** No celular o quadro não comporta a lista: tocar nele abre todas. */
function VerCartelas({ titulo, cartelas }) {
  const [aberto, setAberto] = useState(false)
  if (cartelas.length === 0) return null
  return (
    <>
      <button type="button" className="conf-ver" onClick={() => setAberto(true)}>Ver cartelas</button>
      {aberto && (
        <Dialogo titulo={`${titulo}: ${cartelas.length}`} onFechar={() => setAberto(false)}>
          <ul className="conf-todas">
            {cartelas.map(n => <li key={n}>{formatarCartela(n)}</li>)}
          </ul>
          <div className="conf-acoes">
            <button type="button" onClick={() => setAberto(false)}>Fechar</button>
          </div>
        </Dialogo>
      )}
    </>
  )
}

/** Mostra todas as cartelas, com a letra ajustada ao espaço. Se nem assim couber, rola só a lista. */
function ListaCartelas({ cartelas, minimoPorLinha }) {
  const [ref, { letra, colunas }] = useLetraQueCabe(cartelas.length, minimoPorLinha)
  return (
    <div className="conf-lista" ref={ref}>
      <ul style={{ fontSize: letra, '--colunas': colunas }}>
        {cartelas.map(n => <li key={n}>{formatarCartela(n)}</li>)}
      </ul>
    </div>
  )
}
