# Tampa do Boteco

Partida multiplayer 3D no navegador, tema de boteco: fique na **tampa de garrafa** no centro da mesa para pontuar. A mesa gira. Vence quem tiver mais pontos em 3 minutos. O ranking da rodada aparece ao vivo.

O primeiro a entrar é o **dono da mesa**: só ele começa e só ele manda a próxima rodada. Se ele sair, o próximo assume.

## Como subir

Com Docker e Docker Compose instalados:

```bash
docker compose up --build
```

Não use `-d` na primeira execução. No terminal, o serviço `tunnel` mostra uma caixa com o título **URL PÚBLICA DO JOGO** (`*.trycloudflare.com`). Esse é o **único** endereço que os jogadores devem abrir. Não exponha portas da máquina.

Se o Compose já estiver rodando em segundo plano:

```bash
docker compose logs -f tunnel
```

## Como jogar

- **Jogadores:** 2 a 5 (a sala aceita até 8)
- **Objetivo:** permanecer na tampa vermelha no centro da mesa
- **Vitória:** maior pontuação quando o timer zera
- **Início / reinício:** o dono clica **Começar a rodada** ou **Mandar pra mesa de novo**

### Controles

| Ação | Teclado | Toque |
| --- | --- | --- |
| Mover | WASD ou setas | Pad na tela |
| Dash (empurra rivais) | Espaço | Botão Dash |
| Tiro de rolha | F (com o item) | Botão Tiro |
| Nome | campo no canto superior | mesmo campo |

Cair da mesa devolve o jogador na borda, sem pontuar por 1 segundo.

### Itens do bar

Aparecem aleatoriamente na mesa (no máximo 2). Pegue andando por cima; o efeito dura 6 segundos:

- **Cerveja** — anda mais rápido
- **Cigarro** — fumaça: rivais perto ficam lentos
- **Cachaça** — o dash deixa o alvo bêbado (controles invertidos por 3s)
- **Rolha** — F atira uma rolha que empurra o adversário longe

## Stack

Three.js (arquivo local em `public/vendor`) + Express + Socket.IO. Porta interna: **8080**. Health check: `GET /health`.

Regras e material do hackathon estão em [`docs/01-formato-e-regras.md`](docs/01-formato-e-regras.md). Spec do jogo: [`docs/04-template-spec-do-jogo.md`](docs/04-template-spec-do-jogo.md).
