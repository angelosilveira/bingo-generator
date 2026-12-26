import { useEffect, useMemo, useState } from 'react'
import { ouvirConferencia } from '../services/cartelas'
import { listarPedras } from '../utils/sorteio'

const VAZIO = { cartelas: null, vendidas: null, ordem: null, sincronizado: false, erro: null }

/** Cartelas, vendas e sorteio de um bingo, em tempo real. */
export function useConferencia(bingoId) {
  const [estado, setEstado] = useState(VAZIO)

  useEffect(() => {
    setEstado(VAZIO)
    if (!bingoId) return
    return ouvirConferencia(bingoId, {
      aoMudar: parte => setEstado(e => {
        const novo = { ...e, ...parte }
        // Uma vez recebidos do servidor, os dados já estão no disco: não volta atrás.
        return { ...novo, sincronizado: e.sincronizado || !!(novo.cartelasSalvas && novo.vendasSalvas && novo.sorteioSalvo) }
      }),
      aoFalhar: erro => setEstado(e => ({ ...e, erro })),
    })
  }, [bingoId])

  const sorteados = useMemo(() => estado.ordem && listarPedras(estado.ordem), [estado.ordem])
  const carregando = !estado.erro && !(estado.cartelas && estado.vendidas && estado.ordem)
  return { ...estado, sorteados, carregando }
}

/** Verdadeiro só quando `condicao` dura `ms`: evita piscar avisos a cada marcação. */
export function useDurou(condicao, ms) {
  const [durou, setDurou] = useState(false)
  useEffect(() => {
    if (!condicao) { setDurou(false); return }
    const t = setTimeout(() => setDurou(true), ms)
    return () => clearTimeout(t)
  }, [condicao, ms])
  return condicao && durou
}

export const mensagemDeErro = (erro) => erro?.code === 'permission-denied'
  ? 'O Firebase recusou o acesso às cartelas. Publique o arquivo firestore.rules atualizado no Firebase Console.'
  : 'Não foi possível falar com o Firebase. Verifique a internet e tente de novo.'
