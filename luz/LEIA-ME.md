# Luz DI: extensão de iluminação para o Owlbear Rodeo

A Luz DI escurece o mapa e acende luzes coloridas que tremulam e param nas paredes. Ela trabalha junto com o **Dynamic Fog**, a extensão oficial de névoa:

- as paredes e as portas continuam sendo as do Dynamic Fog;
- a Luz DI usa essas mesmas paredes para cortar a luz.

## O que ela faz

- **Ambiente da cena:**
  - Presets de dia, nublado, entardecer, outono (zona 2), crepúsculo, noite, noite sem lua, breu e lua de sangue.
  - Também dá para escolher o tom e a claridade à mão.
  - A mudança tem transição suave e todos na sala veem.
  - Cada cena guarda o próprio ambiente.
- **Luzes em qualquer token ou objeto:**
  - Presets: tocha, vela, lampião, fogueira, magia, luar, Combustão, brasa, lanterna, alarme e lâmpada falhando.
  - Ajustes: cor, alcance, até onde a luz é forte, intensidade e brilho no centro.
  - Animação: tremular (fogo), pulsar, piscar ou falhando.
  - Formato de cone (lanterna), que gira junto com o token.
  - Sombras nas paredes, com borda suave ou dura.
- **Névoa:**
  - Uma luz pode também revelar a névoa, como personagem ou como objeto.
  - Nesse caso a Luz DI configura a luz do Dynamic Fog com o mesmo alcance e formato, então você ajusta num lugar só.
- **A luz acompanha o token no arraste:**
  - Enquanto um token com luz está selecionado, dois efeitos presos a ele acompanham o arraste em tempo real. Um apaga a luz onde o token estava, e o outro acende onde ele está agora.
  - Quando você solta o token, o efeito principal assume de novo e os dois deixam de mexer em qualquer coisa.
  - Funciona também quando outro jogador arrasta o próprio token.
  - O rastro acompanha até uns 15 quadrados de arraste. Mais longe que isso, a luz alcança o token quando você solta.
- **Ciclo do dia:**
  - O ambiente passa sozinho pelas fases marcadas e volta ao começo. O padrão é dia, nublado, entardecer, noite e noite sem lua.
  - Cada fase fica um tempo parada e depois vira a próxima devagar.
  - Um dia inteiro dura 15 minutos, e dá para mudar de 1 a 60 minutos.
  - Todas as telas da sala veem o mesmo momento do dia.
- **Tokens que já têm luz do Dynamic Fog** acendem sozinhos, com luz branca quente. Isso pode ser desligado no painel.
- **Mestre vê mais claro:** só na tela do mestre, para ele conseguir trabalhar no escuro.

O efeito fica embaixo da névoa. Por isso o jogador não vê luz vazando por cima da área escondida.

## Instalar (uma vez só)

O site do Bestiário DI no GitHub já está no ar, e a Luz DI fica na pasta `luz` dele.

1. **Conferir.** Abra `https://rugaleztwt.github.io/di-owlbear/luz/manifest.json` no navegador. Tem que aparecer um texto que começa com `{ "name": "Luz DI"`.
2. **Adicionar no Owlbear.** Na página do seu perfil no Owlbear, em *Extensions*, clique em **Add Extension** e cole o endereço do passo 1.
3. **Ligar na sala.**
   - Dentro da sala, abra o menu de extensões e ligue a **Luz DI**.
   - Deixe o **Dynamic Fog** ligado também.

## Usar

- **Acender uma luz:** clique com o botão direito num token e escolha **Acender luz**. Ele vira uma tocha.
- **Mudar a luz:** clique de novo com o botão direito e escolha **Ajustar luz**. As mudanças aparecem na hora.
- **Ambiente:** clique no ícone da Luz DI (a lua com a chama) e escolha o ambiente da cena.
- **Ciclo do dia:**
  - No painel, em *Ciclo do dia*, marque as fases, escolha quanto dura um dia e clique em **Começar o ciclo**.
  - Depois dá para **Pausar**, **Continuar**, pular para a **Próxima fase** ou **Parar**.
  - Escolher um ambiente à mão também interrompe o ciclo.
- **Paredes:** desenhe com a ferramenta de névoa do Owlbear, como já fazia com o Dynamic Fog.

## Se algo parecer errado

- **O escuro aparece como um véu cinza por cima de tudo, em vez de escurecer o mapa:**
  - No painel, abra *Avançado* e troque a camada para **Só no mapa**.
  - Nesse modo, os tokens ficam fora do escurecimento.
- **A luz atravessa uma parede:**
  - Abra *Diagnóstico* no painel.
  - Se aparecer "ficaram de fora", a placa de vídeo chegou no limite de paredes por luz. Diminua o alcance das luzes grandes.
- **A luz ficou no lugar onde o token estava antes:**
  - Era o bug corrigido na 1.3: com o ciclo do dia rodando, a atualização do ambiente às vezes escrevia por cima da posição nova da luz.
  - Se ainda acontecer, abra *Diagnóstico*, clique em **Copiar relatório** e mande o texto.
- **A luz não acompanha o arraste:**
  - Na 1.3 isso vem desligado: a luz vai até o token quando você solta.
  - Para testar o acompanhamento, ligue **Luz acompanha o arraste (experimental)** em *Só nesta tela*.
  - Se ele desenhar no lugar errado, em *Diagnóstico* ligue **Mostrar marcadores do rastro**.
  - Selecione um token com luz e arraste. O anel vermelho fica onde a luz estava, e o verde tem que acompanhar o token.
  - Mande um print disso junto com o relatório.
  - Tokens travados não ganham rastro, porque não podem ser arrastados. No máximo 3 tokens selecionados têm rastro ao mesmo tempo.
- **A tela ficou pesada:** em *Só nesta tela*, escolha a qualidade **Sombras duras** ou **Sem sombras**. Cada jogador pode fazer isso na própria tela.
- **Para pedir ajuda:** no *Diagnóstico*, clique em **Copiar relatório** e mande o texto.

## O que mudou

- **1.3:**
  - Corrigida a luz que ficava no lugar antigo do token (escritas ao mesmo tempo no efeito, com o ciclo do dia rodando). Agora tudo o que muda o efeito passa por uma fila única.
  - Faxina a cada 4 segundos: apaga efeitos que sobraram sem dono (de uma versão antiga ou de um erro) e refaz o efeito se ele sumir.
  - Nenhuma chamada ao Owlbear segura o motor por mais de alguns segundos.
  - O acompanhamento do arraste e o limite do mapa viraram opções e vêm desligados.
- **1.2:** o rastro do arraste foi refeito, a noite parou de piscar quando um token é movido e o efeito passou a respeitar a borda do mapa.
- **1.1:** a luz acompanha o arraste e chegou o ciclo do dia.
- **1.0:** primeira versão.

## Como funciona por dentro

Um único efeito de placa de vídeo cobre a tela, no modo de mistura *hard light*. Para cada ponto do mapa, ele calcula quanta luz chega ali: a luz do ambiente mais a de cada fonte, cortada pelas paredes. Depois o *hard light* aplica o resultado:

- abaixo de 1, escurece;
- em 1, deixa como está;
- acima de 1, clareia, e é aí que o miolo da luz estoura.

O efeito é escrito em SkSL, a linguagem de shader da Skia, e é gerado de acordo com o número de luzes e paredes.

| Arquivo | O que é |
|---|---|
| `manifest.json` | O endereço que vai no Owlbear |
| `background.html`, `background.js`, `motor.js` | O motor que roda em cada tela e mantém o efeito |
| `calculo.js` | As contas: luzes, paredes e quais paredes cada luz testa |
| `shader.js` | Gera o efeito de luz e os valores que ele recebe |
| `menu.html`, `menu.js` | O menu Ajustar luz, no botão direito |
| `index.html`, `painel.js` | O painel do ambiente e o diagnóstico |
| `nucleo.js`, `comum.js`, `estilo.css` | Peças em comum |
| `obr.js` | Carrega o kit oficial do Owlbear (SDK 3.1) |
