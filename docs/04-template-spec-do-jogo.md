# Especificação do jogo

## Identidade

- **Nome do jogo:** Tampa do Boteco
- **Elevator pitch:** 2–5 fregueses disputam a tampa de garrafa no centro de uma mesa de boteco que gira; vence quem ficar mais tempo nela em 3 minutos.
- **Participantes:** 2–5 jogadores (a sala aceita até 8 no teste coletivo)
- **Estilo:** 3D isométrico (câmera fixa; funciona no celular)
- **Bibliotecas escolhidas:** Three.js (arquivo local) + Socket.IO + Express
- **Porta interna do jogo:** 8080

## Partida

- **Objetivo do jogador:** ficar na tampa de garrafa no centro da mesa para pontuar.
- **Como vence:** maior pontuação quando o timer de 180s zera. Empate: quem está na tampa; se ninguém estiver, quem pontuou por último.
- **Como perde ou é eliminado:** ninguém é eliminado. Cair da mesa respawna na borda com 1s sem pontuar.
- **Duração esperada:** 3 minutos (mais countdown de 3s)
- **Como começa uma nova partida:** o primeiro jogador da sala é o **dono da mesa**. Só ele inicia (`Começar a rodada`) e só ele reinicia após o fim. Se o dono sair, o próximo da lista assume.

## Mecânicas

- **Controles:** WASD ou setas para mover; Espaço para dash; F para atirar rolha (com o item); campo de nome. No toque: pad + Dash + Tiro.
- **Ação competitiva principal:** dash empurra rivais para fora da tampa. A mesa gira (~18°/s), então quem não corrige o passo escorrega.
- **Pontuação, dano ou progresso:** +1 ponto a cada 0,25s enquanto o centro do jogador está na tampa e não está atordoado.
- **Itens:** cerveja (velocidade), cigarro (fumaça que deixa rivais lentos), cachaça (dash deixa o alvo bêbado, controles invertidos) e rolha (tiro que empurra longe). Spawn aleatório, no máximo 2 no chão, duração 6s, um buff por vez.
- **Estado que todos devem enxergar em tempo real:** posição (x, z), dash, pontos, nome, cor, timer, ângulo da mesa, itens, projéteis, buff, debuff, dono da mesa, fase (`waiting` | `countdown` | `playing` | `ended`) e ranking da partida.

## Escopo de implementação

- **Marco 1:** dois jogadores entram na mesma sala e se enxergam.
- **Marco 2:** movimento, tampa, dash, giro da mesa e HUD de ranking ao vivo.
- **Marco 3:** dono inicia/reinicia; timer, vitória e overlay.
- **Marco 4:** `docker compose up --build` inicia o projeto; README contém as instruções de acesso.
- **Se sobrar tempo:** partículas na tampa, rastro do dash.
- **Fora do escopo:** login, persistência, banco, áudio, pointer-lock/FPS, física de motor, modelos baixados.

---

[← Bibliotecas](03-bibliotecas.md) · [Início](../README.md) · [Próximo: base Docker →](05-base-docker.md)
