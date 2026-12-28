import { criarCartelas, buscarTemplate } from './cartelas'
import { imprimirCartelas } from './impressao'
import { formatarFaixas } from '../utils/conferencia'

/**
 * Garante os números das cartelas pedidas e abre a impressão.
 * @param {{ id: string }} bingo
 * @param {{ inicio: number, fim: number }[]} faixas
 */
export async function gerarCartelas(bingo, faixas, aoProgredir) {
  aoProgredir?.('Salvando os números…')
  const template = await buscarTemplate()
  const cartelas = []
  for (const { inicio, fim } of faixas) cartelas.push(...await criarCartelas(bingo.id, inicio, fim))
  aoProgredir?.(`Montando ${cartelas.length} cartelas…`)
  // Deixa a mensagem aparecer antes do trabalho pesado.
  await new Promise(r => setTimeout(r, 50))
  await imprimirCartelas({
    bingo, cartelas, template,
    nomeDoArquivo: `bingo-${bingo.id}-${formatarFaixas(faixas).replaceAll(', ', '_')}`,
  })
}
