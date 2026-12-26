/**
 * O sorteio é guardado como { [pedra]: posição }, e não como lista, porque cada
 * marcação vira um campo independente: as feitas sem internet se juntam às do
 * servidor sem uma apagar a outra.
 */

export const listarPedras = (ordem = {}) =>
  Object.keys(ordem).map(Number).sort((a, b) => ordem[a] - ordem[b] || a - b)

/** Conta a partir da maior posição, e não do relógio: outro aparelho pode estar com a hora errada. */
export const proximaPosicao = (ordem = {}) => Math.max(0, ...Object.values(ordem)) + 1

/**
 * Posição de uma pedra que acaba de ser tocada. Se ela foi a última desmarcada, o
 * toque anterior foi sem querer: volta para onde estava, sem mudar a ordem do sorteio.
 */
export const posicaoAoMarcar = (pedra, ordem, desmarcada, ultimaUsada = 0) =>
  desmarcada?.pedra === pedra ? desmarcada.posicao : Math.max(ultimaUsada + 1, proximaPosicao(ordem))
