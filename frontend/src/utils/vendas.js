export function formatarQuando({ data, horario }) {
  if (!data) return ''
  const dia = new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  return horario ? `${dia} às ${horario}` : dia
}

export const linkDoVendedor = (codigo) => `${window.location.origin}/vender/${codigo}`

export function mensagemParaVendedor({ bingo, acesso, link, senha }) {
  return [
    `*Bingo: ${bingo.premio}*`,
    `Data: ${formatarQuando(bingo)}`,
    `Local: ${bingo.local}`,
    '',
    `Olá, ${acesso.nome}! Registre aqui as cartelas que você vender:`,
    link,
    `Usuário: ${acesso.usuario}`,
    senha ? `Senha: ${senha}` : 'Senha: (a que combinamos)',
  ].join('\n')
}

/**
 * Lê o arquivo exportado pelo antigo Bingo Vendas.
 * @returns {{ titulo: string, vendedor: { nome: string, usuario: string }, vendas: object[] }}
 */
export function lerArquivoDeVendas(texto) {
  let dados
  try { dados = JSON.parse(texto) } catch { dados = null }
  if (dados?.formato !== 'bingo-vendas' || !Array.isArray(dados.vendas))
    throw new Error('Este não é um arquivo exportado pelo Bingo Vendas.')
  return { titulo: dados.titulo || '', vendedor: dados.vendedor || {}, vendas: dados.vendas }
}

/** Busca por número exato, ou por qualquer parte do cadastro. */
export function filtrarVendas(vendas, busca) {
  const termo = busca.trim().toLowerCase()
  if (!termo) return vendas
  return vendas.filter(v => /^\d+$/.test(termo) && v.numero === Number(termo) ||
    [v.nome, v.telefone, v.endereco, v.obs].some(t => t?.toLowerCase().includes(termo)))
}
