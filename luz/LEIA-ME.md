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
- **Paredes:** desenhe com a ferramenta de névoa do Owlbear, como já fazia com o Dynamic Fog.

## Se algo parecer errado

- **O escuro aparece como um véu cinza por cima de tudo, em vez de escurecer o mapa:**
  - No painel, abra *Avançado* e troque a camada para **Só no mapa**.
  - Nesse modo, os tokens ficam fora do escurecimento.
- **A luz atravessa uma parede:**
  - Abra *Diagnóstico* no painel.
  - Se aparecer "ficaram de fora", a placa de vídeo chegou no limite de paredes por luz. Diminua o alcance das luzes grandes.
- **A tela ficou pesada:** em *Só nesta tela*, escolha a qualidade **Sombras duras** ou **Sem sombras**. Cada jogador pode fazer isso na própria tela.
- **Para pedir ajuda:** no *Diagnóstico*, clique em **Copiar relatório** e mande o texto.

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
