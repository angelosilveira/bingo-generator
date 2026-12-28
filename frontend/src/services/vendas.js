import { auth } from './firebase'

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/+$/, '')

async function chamar(caminho, { token, metodo = 'GET', corpo } = {}) {
  let res
  try {
    res = await fetch(`${API_URL}/api/vendas${caminho}`, {
      method: metodo,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(corpo && { 'Content-Type': 'application/json' }) },
      body: corpo && JSON.stringify(corpo),
    })
  } catch {
    throw new Error('Não foi possível falar com o servidor. Verifique a internet e tente de novo.')
  }
  const dados = await res.json().catch(() => null)
  if (!res.ok) {
    const semRota = res.status === 404 && !dados
    throw Object.assign(new Error(semRota
      ? 'O servidor ainda não tem a parte de vendas. O organizador precisa publicar o back-end atualizado.'
      : dados?.error || 'Não foi possível concluir. Tente novamente.'), { status: res.status })
  }
  return dados
}

export const buscarBingoPublico = (codigo) => chamar(`/publico/${encodeURIComponent(codigo)}`)
export const entrarComoVendedor = (codigo, usuario, senha) => chamar('/entrar', { metodo: 'POST', corpo: { codigo, usuario, senha } })

/** Operações de venda de um bingo. `obterToken` devolve a sessão do vendedor ou a do organizador. */
export function vendasDoBingo(bingoId, obterToken) {
  const pedir = async (caminho, opcoes) =>
    chamar(`/bingo/${encodeURIComponent(bingoId)}${caminho}`, { ...opcoes, token: await obterToken() })
  return {
    listar: () => pedir(''),
    registrar: (venda) => pedir('/vendas', { metodo: 'POST', corpo: venda }),
    marcarPago: (numero, pago) => pedir(`/vendas/${numero}`, { metodo: 'PATCH', corpo: { pago } }),
    desfazer: (numero) => pedir(`/vendas/${numero}`, { metodo: 'DELETE' }),
    salvarAcesso: (acesso) => pedir('/acesso', { metodo: 'PUT', corpo: acesso }),
    importar: (vendas) => pedir('/importar', { metodo: 'POST', corpo: { vendas } }),
  }
}

export const tokenDoOrganizador = () => auth.currentUser.getIdToken()

const chaveDaSessao = (codigo) => `vendedor:${codigo}`
export const sessaoDoVendedor = {
  ler: (codigo) => { try { return JSON.parse(localStorage.getItem(chaveDaSessao(codigo))) } catch { return null } },
  guardar: (codigo, sessao) => localStorage.setItem(chaveDaSessao(codigo), JSON.stringify(sessao)),
  apagar: (codigo) => localStorage.removeItem(chaveDaSessao(codigo)),
}
