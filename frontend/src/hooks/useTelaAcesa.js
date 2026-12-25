import { useEffect } from 'react'

/** Impede a tela de apagar sozinha durante o sorteio, onde o navegador permite. */
export function useTelaAcesa() {
  useEffect(() => {
    let trava = null
    let ativo = true
    const pedir = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const nova = await navigator.wakeLock?.request('screen')
        if (ativo) trava = nova
        else nova?.release()
      } catch { /* bateria fraca ou navegador sem suporte: segue sem a trava */ }
    }
    pedir()
    // O navegador solta a trava quando a aba some; pede de novo na volta.
    document.addEventListener('visibilitychange', pedir)
    return () => {
      ativo = false
      document.removeEventListener('visibilitychange', pedir)
      trava?.release()
    }
  }, [])
}
