import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { montarExemplo } from '../services/impressao'

export default function BingoCardPreview({ form, imagePreviews = [null, null, null] }) {
  const [exemplo, setExemplo] = useState(0)
  const containerRef = useRef(null)
  const [scale, setScale] = useState(1)

  // Escala responsiva
  useEffect(() => {
    if (!containerRef.current) return
    const obs = new ResizeObserver(entries => {
      setScale(entries[0].contentRect.width / 794)
    })
    obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  // Adiado para não travar a digitação.
  const dados = useDeferredValue(useMemo(() => ({ ...form, premioImagens: imagePreviews }), [form, imagePreviews]))
  const srcdoc = useMemo(() => montarExemplo(dados), [dados, exemplo])

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center justify-between w-full">
        <span className="text-sm font-bold text-gray-600 uppercase tracking-wide">
          Preview da cartela
        </span>
        <button
          type="button"
          onClick={() => setExemplo(n => n + 1)}
          className="flex items-center gap-1.5 text-xs text-[#0D1F3C] hover:text-[#E8A000] font-semibold transition-colors disabled:opacity-50"
        >
          <RefreshCw size={13} />
          Novo exemplo
        </button>
      </div>

      <div
        ref={containerRef}
        className="w-full relative rounded-xl overflow-hidden shadow-lg border border-gray-200 bg-gray-100"
        style={{ height: scale ? Math.round(1123 * scale) : 500 }}
      >
        {srcdoc && (
          <iframe
            srcDoc={srcdoc}
            title="Preview da cartela"
            sandbox="allow-same-origin"
            style={{
              width: 794,
              height: 1123,
              border: 'none',
              display: 'block',
              transformOrigin: 'top left',
              transform: `scale(${scale})`,
            }}
          />
        )}
      </div>

      <p className="text-xs text-gray-400 text-center">
        Números gerados aleatoriamente — apenas um exemplo visual.
      </p>
    </div>
  )
}
