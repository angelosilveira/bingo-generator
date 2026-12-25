import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Quantos itens de mesmo tamanho cabem no elemento sem rolar.
 * Mede o primeiro filho; refaz a conta quando o elemento muda de tamanho.
 */
export function useQuantosCabem(total) {
  const ref = useRef(null)
  const [cabem, setCabem] = useState(1)
  const temItens = total > 0

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !temItens) return
    const medir = () => {
      const item = el.firstElementChild
      if (!item) return
      const espaco = parseFloat(getComputedStyle(el).columnGap) || 0
      const porEixo = (area, tamanho) => Math.floor((area + espaco + 0.5) / (tamanho + espaco))
      setCabem(Math.max(1,
        porEixo(el.clientWidth, item.offsetWidth) * Math.max(1, porEixo(el.clientHeight, item.offsetHeight))))
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    // A fonte da página chega depois e muda a largura dos itens.
    document.fonts?.ready.then(medir)
    return () => observador.disconnect()
  }, [temItens])

  return [ref, cabem]
}
