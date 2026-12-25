import express from 'express'
import { db } from '../services/firebase.js'
import { gerarPDF } from '../services/pdfService.js'
import { obterCartelas } from '../services/cartelasStore.js'

const router = express.Router()

router.post('/gerar', async (req, res) => {
  const { bingoId, quantidadeCartelas, cartelajInicio = 1,
    premio, premioImageBase64, premioImagens, contato,
    data, horario, local, valorCartela } = req.body

  if (!bingoId || !quantidadeCartelas)
    return res.status(400).json({ error: 'bingoId e quantidadeCartelas são obrigatórios.' })

  const inicio = Number(cartelajInicio)
  const quantidade = Number(quantidadeCartelas)
  const fim = inicio + quantidade - 1

  if (!Number.isInteger(inicio) || !Number.isInteger(quantidade) || inicio < 1 || quantidade < 1 || quantidade > 1000)
    return res.status(400).json({ error: 'Faixa de cartelas inválida (de 1 a 1000 por vez).' })

  try {
    console.log(`🎱 Gerando cartelas ${inicio}–${fim} para bingo ${bingoId}…`)

    let customTemplate = null
    try {
      const tmplSnap = await db.collection('config').doc('template').get()
      if (tmplSnap.exists && tmplSnap.data().html) customTemplate = tmplSnap.data().html
    } catch (e) { console.warn('⚠️ Sem template customizado:', e.message) }

    const cartelas = await obterCartelas(bingoId, inicio, quantidade)

    const pdfBuffer = await gerarPDF({
      cartelas,
      premio, premioImageBase64, premioImagens, contato,
      data, horario, local, valorCartela, customTemplate,
    })

    // Reimprimir uma faixa antiga não pode diminuir o total já gerado.
    const bingoRef = db.collection('bingos').doc(bingoId)
    const bingo = (await bingoRef.get()).data() || {}
    const totalAnterior = bingo.totalCartelas || (bingo.status === 'done' ? Number(bingo.quantidadeCartelas) : 0) || 0
    await bingoRef.update({
      status: 'done', totalCartelas: Math.max(totalAnterior, fim), pdfGeneratedAt: new Date(),
      // Nada foi gerado antes de os números serem salvos: a lista de cartelas é completa.
      ...(totalAnterior === 0 && { numerosSalvos: true }),
    })

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="bingo-${bingoId}-${inicio}-${fim}.pdf"`,
      'Content-Length': pdfBuffer.length,
    })
    res.send(pdfBuffer)
  } catch (err) {
    console.error('❌', err.message)
    await db.collection('bingos').doc(bingoId).update({ status: 'error' }).catch(() => {})
    res.status(500).json({ error: 'Erro ao gerar PDF.', detail: err.message })
  }
})

export default router
