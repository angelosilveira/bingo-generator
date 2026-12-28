import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FileUp, Ticket } from 'lucide-react'
import { toast } from 'react-hot-toast'
import Layout from '../components/Layout'
import PainelVendas from '../components/PainelVendas'
import { mensagemDeErro } from '../hooks/useConferencia'
import { buscarBingo } from '../services/cartelas'
import { db } from '../services/firebase'
import { explicarErro, importarVendas, salvarAcesso, vendasDoBingo } from '../services/vendas'
import { faixasDe, formatarFaixas } from '../utils/conferencia'
import { lerArquivoDeVendas, limparUsuario, linkDoVendedor, mensagemParaVendedor } from '../utils/vendas'

const BOTAO = 'border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors'

export default function VendasPage() {
  const { id } = useParams()
  const [bingo, setBingo] = useState(undefined)
  const [erro, setErro] = useState(null)
  const api = useMemo(() => vendasDoBingo(db, id, { organizador: true }), [id])
  const situacao = useRef(null) // o que já está vendido, para a importação não repetir
  const guardar = useCallback(dados => { situacao.current = dados }, [])

  useEffect(() => {
    let ativo = true
    buscarBingo(id).then(b => ativo && setBingo(b), e => ativo && setErro(mensagemDeErro(e)))
    return () => { ativo = false }
  }, [id])

  return (
    <Layout>
      <main className="flex-1 px-4 sm:px-6 py-8 max-w-4xl w-full mx-auto">
        {!bingo ? <p className="text-center text-gray-500 py-16">{erro || (bingo === null ? 'Este bingo não existe mais.' : 'Carregando…')}</p> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div className="min-w-0">
                <h1 className="text-2xl font-black text-gray-800">Vendas</h1>
                <p className="text-sm text-gray-500 mt-0.5">{bingo.premio}. Toda venda entra na conferência na hora, paga ou pendente.</p>
              </div>
              <Link to={`/cartelas/${id}`} className={`${BOTAO} flex items-center gap-2`}><Ticket size={16} /> Cartelas</Link>
            </div>
            <Vendedor bingo={bingo} onSalvo={vendedor => setBingo(b => ({ ...b, vendedor }))} />
            <PainelVendas api={api} organizador onDados={guardar} />
            <Importar bingoId={id} situacao={situacao} />
          </>
        )}
      </main>
    </Layout>
  )
}

function Vendedor({ bingo, onSalvo }) {
  const acesso = bingo.vendedor
  const [editando, setEditando] = useState(!acesso)
  const [senha, setSenha] = useState(null) // só existe logo depois de definida
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)

  const salvar = async (e) => {
    e.preventDefault()
    const { nome, usuario, senha } = Object.fromEntries(new FormData(e.currentTarget))
    const dados = { nome: nome.trim(), usuario: limparUsuario(usuario), senha }
    setErro(null)
    if (!dados.nome || !dados.usuario) { setErro('Informe o nome e um usuário com letras ou números.'); return }
    setSalvando(true)
    try {
      onSalvo(await salvarAcesso(bingo, dados))
      setSenha(dados.senha || null)
      setEditando(false)
    } catch (err) { setErro(explicarErro(err)) } finally { setSalvando(false) }
  }
  const campo = 'mt-1 w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0D47C8]'

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-5">
      <h2 className="font-bold text-gray-800">Vendedor</h2>
      {editando ? (
        <form onSubmit={salvar} className="mt-2">
          <p className="text-sm text-gray-500 mb-3">O vendedor abre um link no celular e registra as cartelas que vender. Ele só vê este bingo.</p>
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="text-sm font-medium text-gray-600">Nome<input name="nome" required maxLength={120} defaultValue={acesso?.nome} className={campo} /></label>
            <label className="text-sm font-medium text-gray-600">Usuário<input name="usuario" required maxLength={40} autoCapitalize="none" autoComplete="off" defaultValue={acesso?.usuario} className={campo} /></label>
            <label className="text-sm font-medium text-gray-600">{acesso ? 'Nova senha (opcional)' : 'Senha'}
              <input name="senha" required={!acesso} minLength={6} maxLength={100} autoComplete="off" placeholder={acesso ? 'Em branco, mantém' : 'Ao menos 6 caracteres'} className={campo} /></label>
          </div>
          <p role="alert" className="text-sm text-red-700 mt-2 empty:hidden">{erro}</p>
          <div className="flex gap-2 mt-4">
            <button type="submit" disabled={salvando} className="bg-[#0D47C8] hover:bg-[#0a3aa5] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors disabled:opacity-60">{salvando ? 'Salvando…' : acesso ? 'Salvar acesso' : 'Criar acesso'}</button>
            {acesso && <button type="button" onClick={() => { setEditando(false); setErro(null) }} className={BOTAO}>Cancelar</button>}
          </div>
        </form>
      ) : <EnviarAcesso bingo={bingo} acesso={acesso} senha={senha} onEditar={() => setEditando(true)} />}
    </section>
  )
}

function EnviarAcesso({ bingo, acesso, senha, onEditar }) {
  const link = linkDoVendedor(acesso.codigo)
  const mensagem = mensagemParaVendedor({ bingo, acesso, link, senha })
  const copiar = async (texto) => {
    try { await navigator.clipboard.writeText(texto); toast.success('Copiado') } catch { toast.error('Não foi possível copiar. Selecione o texto e copie.') }
  }
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  return (
    <>
      <p className="text-sm text-gray-600 mt-1">{acesso.nome}, usuário <strong>{acesso.usuario}</strong></p>
      <pre className="mt-3 bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm text-gray-700 whitespace-pre-wrap break-words font-sans">{mensagem}</pre>
      {local && <p className="text-sm text-amber-800 mt-2">Este link só abre no seu computador. Para enviar ao vendedor, abra esta tela pelo site publicado.</p>}
      {!senha && <p className="text-sm text-gray-500 mt-2">A senha não fica visível depois de salva. Se o vendedor esqueceu, defina uma nova.</p>}
      <div className="flex flex-wrap gap-2 mt-3">
        <a href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer" className="bg-green-700 hover:bg-green-800 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors">Enviar no WhatsApp</a>
        <button type="button" onClick={() => copiar(mensagem)} className={BOTAO}>Copiar mensagem</button>
        <button type="button" onClick={() => copiar(link)} className={BOTAO}>Copiar link</button>
        <button type="button" onClick={onEditar} className={BOTAO}>Editar acesso</button>
      </div>
    </>
  )
}

function Importar({ bingoId, situacao }) {
  const input = useRef(null)
  const [ocupado, setOcupado] = useState(false)
  const [resultado, setResultado] = useState(null)
  const lista = (numeros) => formatarFaixas(faixasDe(numeros))

  const importar = async (arquivo) => {
    setResultado(null)
    setOcupado(true)
    try {
      const { titulo, vendas } = lerArquivoDeVendas(await arquivo.text())
      if (!window.confirm(`Trazer ${vendas.length} vendas de "${titulo}" para este bingo?`)) return
      if (!situacao.current) throw new Error('Espere a lista de vendas carregar e tente de novo.')
      setResultado(await importarVendas(bingoId, vendas, situacao.current))
    } catch (err) { toast.error(explicarErro(err)) } finally { setOcupado(false) }
  }

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[14rem]">
          <h2 className="font-bold text-gray-800">Trazer vendas do Bingo Vendas</h2>
          <p className="text-sm text-gray-500 mt-0.5">No sistema antigo, clique em “Exportar vendas” no bingo e escolha o arquivo aqui.</p>
        </div>
        <input ref={input} type="file" accept="application/json,.json" className="hidden" aria-label="Arquivo de vendas"
          onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f) }} />
        <button type="button" disabled={ocupado} onClick={() => input.current.click()} className={`${BOTAO} flex items-center gap-2`}><FileUp size={16} /> {ocupado ? 'Importando…' : 'Escolher arquivo'}</button>
      </div>
      {resultado && (
        <ul role="status" className="text-sm text-gray-700 mt-4 space-y-1 break-words">
          <li><strong>{resultado.importadas.length} vendas importadas.</strong></li>
          {resultado.jaVendidas.length > 0 && <li>Já estavam vendidas aqui e não mudaram: {lista(resultado.jaVendidas)}</li>}
          {resultado.inexistentes.length > 0 && <li className="text-amber-800">Não existem neste bingo e ficaram de fora: {lista(resultado.inexistentes)}</li>}
        </ul>
      )}
    </section>
  )
}
