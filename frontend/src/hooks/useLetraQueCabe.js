import { useLayoutEffect, useRef, useState } from 'react'

// Medidas de cada cartela em .conf-lista li, em em. Mudou lá, mude aqui.
const LARGURA = 3
const ALTURA = 1.5
const ESPACO = 0.25
const MENOR_LETRA = 13

/** Maior letra com que `total` cartelas cabem na caixa, até `maior`. */
export function letraQueCabe(total, largura, altura, maior) {
  for (let letra = maior; letra > MENOR_LETRA; letra -= 0.5) {
    const cabem = (area, tamanho) => Math.floor((area / letra + ESPACO + 0.001) / (tamanho + ESPACO))
    if (cabem(largura, LARGURA) * cabem(altura, ALTURA) >= total) return letra
  }
  return MENOR_LETRA
}

/** Ajusta a letra ao espaço; a maior permitida é a do CSS do elemento. */
export function useLetraQueCabe(total) {
  const ref = useRef(null)
  const [letra, setLetra] = useState(MENOR_LETRA)

  useLayoutEffect(() => {
    const el = ref.current
    const medir = () => {
      const { width, height } = el.getBoundingClientRect()
      setLetra(letraQueCabe(total, width, height, parseFloat(getComputedStyle(el).fontSize)))
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [total])

  return [ref, letra]
}
