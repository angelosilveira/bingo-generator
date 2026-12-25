/**
 * Junta vários PDFs em um, guardando uma vez só o que se repete entre eles.
 * As fotos do prêmio e as fontes vêm iguais em todo lote; sem isto, o arquivo
 * final carrega uma cópia de cada por lote.
 */
export async function juntarPdfs(arquivos) {
  const { PDFDocument } = await import('pdf-lib')
  const final = await PDFDocument.create()
  for (const arquivo of arquivos) {
    const doc = await PDFDocument.load(arquivo)
    const paginas = await final.copyPages(doc, doc.getPageIndices())
    paginas.forEach(p => final.addPage(p))
  }
  await final.flush()
  await removerRepetidos(final.context)
  return final.save()
}

async function removerRepetidos(context) {
  const { PDFArray, PDFDict, PDFName, PDFRawStream, PDFRef } = await import('pdf-lib')
  const bytesVistos = new Map() // hash rápido → [{ bytes, id }]

  const idDosBytes = (bytes) => {
    let hash = bytes.length
    for (let i = 0; i < bytes.length; i++) hash = (Math.imul(hash, 31) + bytes[i]) | 0
    const iguais = bytesVistos.get(hash) || []
    bytesVistos.set(hash, iguais)
    const achado = iguais.find(v => v.bytes.length === bytes.length && v.bytes.every((b, i) => b === bytes[i]))
    if (achado) return achado.id
    const id = `${hash}:${iguais.length}`
    iguais.push({ bytes, id })
    return id
  }

  const ids = new Map(context.enumerateIndirectObjects()
    .filter(([, obj]) => obj instanceof PDFRawStream)
    .map(([ref, obj]) => [ref, idDosBytes(obj.contents)]))
  const ehPagina = (obj) => obj instanceof PDFDict && ['/Page', '/Pages', '/Catalog'].includes(String(obj.get(PDFName.of('Type'))))

  // Ao unificar as folhas, quem aponta para elas também fica igual: repete até estabilizar.
  for (;;) {
    const canonico = new Map()
    const trocas = new Map()
    for (const [ref, obj] of context.enumerateIndirectObjects()) {
      if (ehPagina(obj) || !(obj instanceof PDFRawStream || obj instanceof PDFDict || obj instanceof PDFArray)) continue
      const chave = obj instanceof PDFRawStream ? `${ids.get(ref)}|${obj.dict}` : String(obj)
      if (canonico.has(chave)) trocas.set(ref, canonico.get(chave))
      else canonico.set(chave, ref)
    }
    if (trocas.size === 0) return

    const trocarEm = (obj) => {
      if (obj instanceof PDFRawStream) trocarEm(obj.dict)
      else if (obj instanceof PDFDict) {
        for (const [nome, valor] of obj.entries()) {
          if (valor instanceof PDFRef) trocas.has(valor) && obj.set(nome, trocas.get(valor))
          else trocarEm(valor)
        }
      } else if (obj instanceof PDFArray) {
        obj.asArray().forEach((valor, i) => {
          if (valor instanceof PDFRef) trocas.has(valor) && obj.set(i, trocas.get(valor))
          else trocarEm(valor)
        })
      }
    }
    for (const ref of trocas.keys()) context.delete(ref)
    for (const [, obj] of context.enumerateIndirectObjects()) trocarEm(obj)
  }
}
