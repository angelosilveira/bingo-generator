/** Aceita só o link de conferência do Bingo Vendas. Devolve o link limpo ou lança erro legível. */
export function lerLinkDeVendas(texto) {
  let url
  try { url = new URL(texto.trim()) } catch { throw new Error('Cole o link completo, começando com https://.') }
  const local = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('O link precisa começar com https://.')
  if (!/^\/api\/conferencia\/[\w-]+\/[0-9a-f]{32}$/.test(url.pathname))
    throw new Error('Este não é o link da conferência. No Bingo Vendas, use o botão "Ligar à conferência" do bingo.')
  return url.origin + url.pathname
}

/** @returns {Promise<{ titulo: string, vendidas: number[] }>} */
export async function buscarVendas(link) {
  let res
  try {
    res = await fetch(link, { cache: 'no-store', credentials: 'omit' })
  } catch {
    throw new Error('Não consegui falar com o Bingo Vendas. Verifique a internet e se ele está atualizado.')
  }
  const dados = await res.json().catch(() => null)
  if (!res.ok) throw new Error(dados?.error || 'O Bingo Vendas não respondeu como esperado. Tente de novo.')
  if (!Array.isArray(dados?.sold) || !dados.sold.every(n => Number.isInteger(n) && n > 0))
    throw new Error('O Bingo Vendas respondeu em um formato desconhecido.')
  return { titulo: String(dados.title || ''), vendidas: dados.sold }
}
