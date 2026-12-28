import { gerarCartela } from '../utils/bingoGenerator'
import { montarCartela } from '../utils/cartelaHtml'

const CSS_DE_IMPRESSAO = `
@page { size: 794px 1123px; margin: 0 }
* { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important }
html, body { width: 794px !important; height: auto !important; overflow: visible !important; padding: 0 !important; margin: 0 !important }
.pg { width: 794px; height: 1123px; padding: 14px; overflow: hidden; background: #ECEFF3; break-after: page; box-sizing: border-box }
.pg:last-child { break-after: auto }`

/** Um exemplo com números quaisquer, para as telas de prévia. */
export const montarExemplo = (bingo, template) => montarCartela({ numero: 1, rows: gerarCartela(), bingo, template })

/** Reduz para o dobro do tamanho impresso: foto de celular tem vários MB. */
async function reduzirFoto(uri) {
  const imagem = await createImageBitmap(await (await fetch(uri)).blob())
  const L = 440, A = 730, k = Math.max(L / imagem.width, A / imagem.height)
  const tela = Object.assign(document.createElement('canvas'), { width: L, height: A })
  tela.getContext('2d').drawImage(imagem, (L - imagem.width * k) / 2, (A - imagem.height * k) / 2, imagem.width * k, imagem.height * k)
  return URL.createObjectURL(await new Promise(r => tela.toBlob(r, 'image/jpeg', 0.85)))
}

/** Junta as cartelas em um documento, uma por página. Cada foto aparece uma vez só no PDF. */
function juntarPaginas(htmls) {
  const fotos = []
  const paginas = htmls.map(html => {
    const corpo = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html
    return `<div class="pg">${corpo.replace(/src="(data:[^"]+)"/g, (_, uri) => {
      let i = fotos.indexOf(uri)
      if (i < 0) i = fotos.push(uri) - 1
      return `data-foto="${i}"`
    })}</div>`
  })
  const head = htmls[0].match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || ''
  return { fotos, html: `<!DOCTYPE html><html lang="pt-BR"><head>${head}<style>${CSS_DE_IMPRESSAO}</style></head><body>${paginas.join('')}</body></html>` }
}

/**
 * Abre a impressão do navegador com as cartelas; lá se escolhe a impressora ou "Salvar como PDF".
 * O sandbox impede que um template personalizado rode scripts com a sua conta.
 */
export async function imprimirCartelas({ bingo, cartelas, template, nomeDoArquivo }) {
  const { html, fotos } = juntarPaginas(cartelas.map(c => montarCartela({ ...c, bingo, template })))
  const urls = await Promise.all(fotos.map(reduzirFoto))

  const quadro = document.createElement('iframe')
  quadro.title = 'Cartelas para imprimir'
  quadro.setAttribute('sandbox', 'allow-same-origin allow-modals')
  Object.assign(quadro.style, { position: 'fixed', left: '-10000px', width: '794px', height: '1123px', border: '0' })
  quadro.srcdoc = html
  await new Promise(pronto => { quadro.onload = pronto; document.body.append(quadro) })

  const doc = quadro.contentDocument
  await Promise.all([...doc.querySelectorAll('img[data-foto]')].map(img => new Promise(pronto => {
    img.onload = img.onerror = pronto
    img.src = urls[img.dataset.foto]
  })))
  await doc.fonts.ready

  // O navegador sugere o título da página como nome do arquivo.
  const titulo = document.title
  document.title = doc.title = nomeDoArquivo
  const janela = quadro.contentWindow
  const limpar = () => {
    document.title = titulo
    urls.forEach(URL.revokeObjectURL)
    quadro.remove()
  }
  // Alguns navegadores ainda estão lendo o documento quando avisam que terminou.
  janela.addEventListener('afterprint', () => setTimeout(limpar, 1000), { once: true })
  janela.focus()
  janela.print()
}
