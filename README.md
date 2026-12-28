# 🎱 Bingo Generator

Sistema web para geração de cartelas de bingo em PDF com painel administrativo.

## Stack

| Camada | Tecnologia |
|--------|-----------|
| App | React 18 + Vite + TailwindCSS, publicado na Vercel |
| Banco de dados | Firebase Firestore |
| Contas | Firebase Auth (e-mail e senha) |
| Permissões | `firestore.rules` |
| PDF | impressão do próprio navegador |

Não há servidor próprio: o navegador fala direto com o Firebase, e as regras do Firestore decidem quem pode o quê.

## Configurar

1. No [Firebase Console](https://console.firebase.google.com), crie um projeto com **Firestore** e **Authentication → E-mail/senha**. Deixe a criação de contas ativada: é assim que o acesso do vendedor é criado.
2. Em Authentication, crie a sua conta de organizador.
3. Em Firestore → Regras, cole o `firestore.rules`, **troque `SEU-EMAIL-DE-LOGIN` pelo e-mail dessa conta** e publique. Só os e-mails dessa lista são organizadores; qualquer outra conta não vê nada.
4. Copie `frontend/.env.example` para `frontend/.env` e preencha com os dados do app Web do projeto.

```bash
cd frontend
npm install
npm run dev
```

## Funcionalidades

- ✅ Login com email + senha (único usuário)
- ✅ Criar novo bingo com: prêmio, data, horário, local, valor, nº de cartelas
- ✅ Upload de imagem do prêmio
- ✅ Geração de cartelas com números únicos por coluna (regras do bingo)
- ✅ Download do PDF com todas as cartelas
- ✅ Histórico de bingos gerados
- ✅ Números de cada cartela salvos: gerar o PDF de novo repete os mesmos números
- ✅ Registro de cartelas vendidas e não vendidas (`/cartelas/:id`)
- ✅ Conferência em tela cheia, sem rolagem: últimos números, tabela, cartelas por 2, por 1 e vencedora (cartela cheia)

## Conferência computadorizada

1. Publique o `firestore.rules` no Firebase Console (Firestore → Regras). Sem isso o navegador não lê as cartelas.
2. No admin, abra **Cartelas** no bingo. Se ele foi impresso antes de o sistema salvar os números, use **Importar PDF** com o arquivo original.
3. Marque as vendidas, uma a uma ou por faixa (`1-350, 402`). Só elas entram na conferência.
   As vendas registradas em **Vendas** já entram marcadas.
4. Clique em **Abrir conferência** e marque os números conforme saem. O sorteio fica salvo e aparece em todas as telas logadas.
5. Quando houver vencedora, **Ver números** mostra o nome de quem comprou e a cartela inteira, com a ordem em que cada pedra saiu, para o público conferir com o papel.

### Vendas e vendedor

Em **Vendas**, crie o acesso do vendedor e envie a mensagem pelo WhatsApp. Ele abre `/vender/{código}` no celular, entra com usuário e senha e registra número, nome, telefone, endereço e se já foi pago. Só vê o próprio bingo.

- A venda entra na conferência na hora, paga ou pendente.
- Depois da primeira pedra, o vendedor não vende nem desfaz venda. O organizador ainda pode, com aviso.
- **Trazer vendas do Bingo Vendas** importa o arquivo exportado pelo sistema antigo.

Cada senha nova cria outra conta no Firebase; a anterior perde o acesso na hora. As contas antigas podem ser apagadas em Authentication quando quiser.

### Se algo der errado no meio do sorteio

| Situação | O que acontece |
|----------|----------------|
| Internet caiu | Continue marcando. Fica salvo no aparelho e sobe sozinho quando a conexão volta. |
| Faltou luz ou o computador reiniciou | Abra a página de novo, mesmo sem internet. Ela volta no mesmo bingo e mostra as últimas pedras para conferir com o globo. |
| O computador quebrou | Entre com a mesma conta em outro aparelho com internet e continue. |
| Marcou a pedra errada | Toque nela, confirme que quer desmarcar e marque a certa. Se desmarcou sem querer, marcar de novo a devolve à mesma posição. |
| Zerou sem querer | **Desfazer o zerar** devolve todas as pedras. |

Para funcionar sem internet, prepare o aparelho antes, com internet: abra a conferência do bingo e espere aparecer **Pronto para usar sem internet** no rodapé. Tocar no aviso mostra o que falta.

Use o site publicado ou, no próprio computador, `npm run evento` em `frontend/` (abre em `http://localhost:4173`). O `npm run dev` é só para desenvolvimento e não abre sem internet.

### Cartelas de um bingo

Um bingo pode juntar cartelas de várias origens: geradas em levas (1–500, depois 501–1000), importadas de um PDF impresso ou vinculadas de outro bingo. O número da cartela não pode se repetir com números diferentes. As vendas são separadas por bingo.

| Documento | Conteúdo |
|-----------|----------|
| `bingos/{id}/cartelas/{bloco}` | números das cartelas, 100 por documento |
| `bingos/{id}/vendas/{numero}` | venda registrada, com comprador e pagamento |
| `bingos/{id}/conferencia/vendas` | `vendidas`: marcadas à mão, sem comprador. Também concorrem |
| `vendedores/{codigo}` | o que a página de entrada do vendedor mostra, sem segredo |
| `bingos/{id}/conferencia/sorteio` | `ordem`: posição de cada pedra; `anterior`: sorteio antes do último Zerar |

Testes: `npm test` em `frontend/`.

## Regras do Bingo (geração de números)

| Coluna | Range |
|--------|-------|
| B | 1–15 |
| I | 16–30 |
| N | 31–45 (centro = FREE) |
| G | 46–60 |
| O | 61–75 |
