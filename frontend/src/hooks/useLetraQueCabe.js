import { useLayoutEffect, useRef, useState } from 'react'

// Medidas de cada cartela em .conf-lista, em em. Mudou lá, mude aqui.
const LARGURA = 3
const ALTURA = 1.5
const ESPACO = 0.25
const MENOR_LETRA = 13

/**
 * Letra e número de colunas que deixam as cartelas o maior possível na caixa.
 * Abaixo da menor letra legível, usa todas as colunas que couberem e a lista rola.
 */
export function letraQueCabe(total, largura, altura, maior, minimoColunas = 1) {
  const lado = (n, tamanho) => n * tamanho + (n - 1) * ESPACO
  let melhor = { letra: 0, colunas: minimoColunas }
  for (let colunas = minimoColunas; colunas <= Math.max(minimoColunas, total); colunas++) {
    const linhas = Math.ceil(total / colunas)
    const letra = Math.min(maior, largura / lado(colunas, LARGURA), altura / lado(linhas, ALTURA))
    if (letra > melhor.letra) melhor = { letra, colunas }
  }
  if (melhor.letra >= MENOR_LETRA) return melhor
  const colunas = Math.floor((largura / MENOR_LETRA + ESPACO) / (LARGURA + ESPACO))
  return { letra: MENOR_LETRA, colunas: Math.max(1, colunas) }
}

/** Ajusta a lista ao espaço; a maior letra permitida é a do CSS do elemento. */
export function useLetraQueCabe(total, minimoColunas) {
  const ref = useRef(null)
  const [medida, setMedida] = useState({ letra: MENOR_LETRA, colunas: 1 })

  useLayoutEffect(() => {
    const el = ref.current
    const medir = () => {
      const { width, height } = el.getBoundingClientRect()
      // Escondida (celular): não há o que medir.
      if (width && height) setMedida(letraQueCabe(total, width, height, parseFloat(getComputedStyle(el).fontSize), minimoColunas))
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [total, minimoColunas])

  return [ref, medida]
}
