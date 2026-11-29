# River Raid — Atari 2600 Edition

Clone web do clássico **River Raid** (estilo Atari 2600) desenvolvido em HTML5 Canvas, CSS e JavaScript puro, com sprites em pixel art e sintetizador de áudio retrô via Web Audio API.

## Como jogar

Abra o arquivo `index.html` diretamente no navegador (ou sirva a pasta com qualquer servidor HTTP estático).

### Controles

| Ação | Teclas |
| --- | --- |
| Iniciar / Reiniciar | `Espaço`, `Enter` ou clique na tela |
| Mover para os lados | `←` `→` ou `A` `D` |
| Acelerar / Desacelerar | `↑` `↓` ou `W` `S` |
| Atirar | `Espaço`, `Z` ou clique do mouse |
| Pausar | `P` ou `Esc` |
| Alternar som | `M` |
| Alternar efeito CRT | `C` |

## Estrutura do projeto

- `index.html` — Estrutura do gabinete retrô, canvas e controles.
- `style.css` — Estilização retrô e efeito visual CRT (scanlines e vinheta).
- `audio.js` — Sintetizador 8-bit com Web Audio API (motor, tiros, explosões, combustível e vida extra).
- `sprites.js` — Renderizador de sprites em pixel art.
- `game.js` — Loop principal, geração procedural do rio, inimigos, pontes, combustível, colisões e HUD.
