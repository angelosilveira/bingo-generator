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

const ALFABETO = 'abcdefghjkmnpqrstuvwxyz23456789'
export const novoCodigo = (tamanho) =>
  [...crypto.getRandomValues(new Uint8Array(tamanho))].map(b => ALFABETO[b % ALFABETO.length]).join('')

// O Firebase entra por e-mail; o vendedor digita só o usuário. example.com é reservado e não recebe nada.
export const emailDoVendedor = ({ codigo, versao, usuario }) => `${codigo}.${versao}.${usuario}@vendedor.example.com`
export const sessaoDoConvite = (email, codigo, versao) => !!email?.startsWith(`${codigo}.${versao}.`)

/** Tira acentos e espaços e deixa minúsculo, igual no cadastro e na entrada. */
export const limparUsuario = (texto) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

const LIMITES = { nome: 120, endereco: 300, telefone: 30, obs: 500 }

/**
 * Lê o arquivo exportado pelo antigo Bingo Vendas.
 * @returns {{ titulo: string, vendas: object[] }}
 */
export function lerArquivoDeVendas(texto) {
  let dados
  try { dados = JSON.parse(texto) } catch { dados = null }
  if (dados?.formato !== 'bingo-vendas' || !Array.isArray(dados.vendas))
    throw new Error('Este não é um arquivo exportado pelo Bingo Vendas.')
  const vendas = dados.vendas.map(v => {
    if (!Number.isInteger(v?.numero) || v.numero < 1 || !v.nome) throw new Error('O arquivo tem uma venda sem número ou sem nome.')
    const textos = Object.entries(LIMITES).map(([campo, maximo]) => [campo, String(v[campo] ?? '').trim().slice(0, maximo)])
    return { numero: v.numero, ...Object.fromEntries(textos), pago: v.pago === true }
  })
  return { titulo: String(dados.titulo || ''), vendas }
}

/** Busca por número exato, ou por qualquer parte do cadastro. */
export function filtrarVendas(vendas, busca) {
  const termo = busca.trim().toLowerCase()
  if (!termo) return vendas
  return vendas.filter(v => /^\d+$/.test(termo) && v.numero === Number(termo) ||
    [v.nome, v.telefone, v.endereco, v.obs].some(t => t?.toLowerCase().includes(termo)))
}
