/**
 * O sorteio é guardado como { [pedra]: posição }, e não como lista, porque cada
 * marcação vira um campo independente: as feitas sem internet se juntam às do
 * servidor sem uma apagar a outra, e trocar uma pedra errada mantém a posição.
 */

export const listarPedras = (ordem = {}) =>
  Object.keys(ordem).map(Number).sort((a, b) => ordem[a] - ordem[b] || a - b)

/** Conta a partir da maior posição, e não do relógio: outro aparelho pode estar com a hora errada. */
export const proximaPosicao = (ordem = {}) => Math.max(0, ...Object.values(ordem)) + 1
