# 🎱 Bingo Generator

Sistema web para geração de cartelas de bingo em PDF com painel administrativo.

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | React 18 + Vite + TailwindCSS |
| Backend | Node.js + Express + Puppeteer |
| Banco de dados | Firebase Firestore |
| Storage (imagens) | Firebase Storage |
| Autenticação | Firebase Auth (email + senha fixa) |

## Estrutura do projeto

```
bingo-generator/
├── frontend/          # React app
│   └── src/
│       ├── components/  # Componentes reutilizáveis
│       ├── pages/       # Login, Dashboard, Novo Bingo
│       ├── hooks/       # useAuth, useBingo
│       ├── services/    # Firebase, API calls
│       └── contexts/    # AuthContext
├── backend/           # Node.js + Express
│   └── src/
│       ├── routes/      # /api/bingo
│       ├── services/    # PDF generator (Puppeteer)
│       └── templates/   # HTML da cartela de bingo
└── README.md
```

## Setup

### Pré-requisitos
- Node.js 18+
- Conta no Firebase (Firestore + Storage + Auth)

### 1. Clone e instale dependências

```bash
# Frontend
cd frontend && npm install

# Backend
cd backend && npm install
```

### 2. Configure o Firebase

No Firebase Console:
1. Crie um projeto
2. Ative **Authentication** → Email/Password
3. Ative **Firestore Database**
4. Ative **Storage**
5. Crie o usuário: `angelo.silveira09@gmail.com` com uma senha
6. Copie as credenciais do projeto

### 3. Variáveis de ambiente

**frontend/.env**
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_API_URL=http://localhost:3001
```

**backend/.env**
```env
PORT=3001
FIREBASE_PROJECT_ID=
FIREBASE_PRIVATE_KEY=
FIREBASE_CLIENT_EMAIL=
FRONTEND_URL=http://localhost:5173
```

### 4. Firebase Admin SDK (backend)

No Firebase Console → Configurações do projeto → Contas de serviço → Gerar nova chave privada.
Salve o JSON e configure as variáveis acima.

### 5. Rode o projeto

```bash
# Backend
cd backend && npm run dev

# Frontend (outro terminal)
cd frontend && npm run dev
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
5. Quando houver vencedora, **Ver números** mostra a cartela inteira, com a ordem em que cada pedra saiu, para o público conferir com o papel.

### Vendas e vendedor

Em **Vendas**, crie o acesso do vendedor e envie a mensagem pelo WhatsApp. Ele abre `/vender/{código}` no celular, entra com usuário e senha e registra número, nome, telefone, endereço e se já foi pago. Só vê o próprio bingo.

- A venda entra na conferência na hora, paga ou pendente.
- Depois da primeira pedra, o vendedor não vende nem desfaz venda. O organizador ainda pode, com aviso.
- Trocar a senha encerra as sessões abertas do vendedor.
- **Trazer vendas do Bingo Vendas** importa o arquivo exportado pelo sistema antigo.

As vendas passam pelo back-end (`/api/vendas`), que precisa estar publicado. O GitHub publica o back-end no Fly a cada mudança em `backend/` na `main`, usando o segredo `FLY_API_TOKEN` do repositório.

Como agora há dados de compradores, desative o cadastro de novos usuários em Firebase Console → Authentication → Configurações → Ações do usuário. Qualquer conta do projeto tem acesso de organizador.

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
| `bingos/{id}/conferencia/vendas` | `vendidas`: números que concorrem, sem dados pessoais |
| `bingos/{id}/vendas/{bloco}` | comprador de cada cartela, 100 por documento |
| `vendedores/{codigo}` | acesso do vendedor, com hash da senha. Só o back-end lê |
| `bingos/{id}/conferencia/sorteio` | `ordem`: posição de cada pedra; `anterior`: sorteio antes do último Zerar |

Testes: `npm test` em `frontend/` e em `backend/`.

## Regras do Bingo (geração de números)

| Coluna | Range |
|--------|-------|
| B | 1–15 |
| I | 16–30 |
| N | 31–45 (centro = FREE) |
| G | 46–60 |
| O | 61–75 |
