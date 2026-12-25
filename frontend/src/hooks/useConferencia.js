import { useEffect, useState } from 'react'
import { ouvirConferencia } from '../services/cartelas'

const VAZIO = { cartelas: null, vendidas: null, sorteados: null, erro: null }

/** Cartelas, vendas e sorteio de um bingo, em tempo real. */
export function useConferencia(bingoId) {
  const [estado, setEstado] = useState(VAZIO)

  useEffect(() => {
    setEstado(VAZIO)
    if (!bingoId) return
    return ouvirConferencia(bingoId, {
      aoMudar: parte => setEstado(e => ({ ...e, ...parte })),
      aoFalhar: erro => setEstado(e => ({ ...e, erro })),
    })
  }, [bingoId])

  const carregando = !estado.erro && !(estado.cartelas && estado.vendidas && estado.sorteados)
  return { ...estado, carregando }
}

export const mensagemDeErro = (erro) => erro?.code === 'permission-denied'
  ? 'O Firebase recusou o acesso às cartelas. Publique o arquivo firestore.rules atualizado no Firebase Console.'
  : 'Não foi possível falar com o Firebase. Verifique a internet e recarregue a página.'
