import { useEffect, useState } from 'react'

// Em desenvolvimento não há service worker: quem entrega a página é este computador.
const SERVIDO_AQUI = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(window.location.hostname)

/** O service worker só fica ativo depois de guardar o app inteiro; confere se a página está lá. */
async function appGuardado() {
  if (SERVIDO_AQUI) return true
  if (!('serviceWorker' in navigator)) return false
  await navigator.serviceWorker.ready
  return !!await caches.match('/index.html', { ignoreSearch: true })
}

/** Sem IndexedDB o Firestore guarda só na memória, e tudo some ao fechar o navegador. */
async function bancoNoDisco() {
  if (!window.indexedDB) return false
  if (!indexedDB.databases) return true // navegador antigo não lista os bancos
  return (await indexedDB.databases()).some(b => b.name?.startsWith('firestore/'))
}

/**
 * O que falta para a conferência deste bingo funcionar sem internet neste aparelho.
 * @param {{ sincronizado: boolean, totalCartelas: number, semNumeros: number }} dados
 */
export function useProntoOffline({ sincronizado, totalCartelas, semNumeros }) {
  const [app, setApp] = useState(false)
  const [disco, setDisco] = useState(false)

  useEffect(() => {
    let ativo = true
    appGuardado().then(ok => ativo && setApp(ok), () => {})
    return () => { ativo = false }
  }, [])

  // O banco é criado quando os primeiros dados chegam.
  useEffect(() => {
    let ativo = true
    if (sincronizado) bancoNoDisco().then(ok => ativo && setDisco(ok), () => {})
    return () => { ativo = false }
  }, [sincronizado])

  const itens = {
    app,
    dados: sincronizado && disco,
    numeros: totalCartelas > 0 && semNumeros === 0,
  }
  return { ...itens, pronto: Object.values(itens).every(Boolean), servidoAqui: SERVIDO_AQUI }
}
