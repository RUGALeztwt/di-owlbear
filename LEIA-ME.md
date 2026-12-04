# Bestiário DI: extensão do Owlbear Rodeo

O painel abre no Owlbear com as fichas e as rolagens do Bestiário da Floresta de Umbra. Ele também liga os tokens (os seus PNGs) aos seres e põe cada token no tamanho certo do grid.

## O que ela faz

- **Seres:** a lista do bestiário com busca e a ficha técnica de cada ser: ataques, testes, mecânicas, como luta e notas do mestre.
- **Rolagens:** usam o mesmo motor do bestiário (explodir, rolar de novo, dobrar, etc.).
  - Toda rolagem fica escondida, e você decide uma por uma se mostra para a mesa.
  - A mesa vê um aviso, por exemplo "Mergulho: 9 de dano (4 + 5). O alvo fica Caído", **sem o nome do ser**.
- **Ligar token ao ser:**
  - Clique com o botão direito no token e escolha **Ligar ao bestiário**.
  - O token muda para o tamanho do ser: 1×1 até o tamanho de uma pessoa, 3×3 para grande e 6×6 para colossal, a não ser que o bestiário diga outro número.
  - Cada token guarda as próprias barras (Vida etc.) e os próprios estados. Três Umbrafavos têm três Vidas separadas.
- **Só o mestre** vê o menu e as fichas. Os jogadores veem só as rolagens que você mostrar.

## Tokens das criaturas

Os tokens ficam na pasta `D.I 2027\OUTROS\OWLBEAR\Tokens do bestiário`. O nome de cada arquivo começa com o código do ser, por exemplo `B04-1 Umbrafavo - Comum.webp`.

1. No painel, abra a aba **Seres** e clique em **Enviar tokens para o Owlbear**.
2. Clique em **Escolher os tokens**, selecione os arquivos da pasta (Ctrl+A) e escolha a pasta da biblioteca onde eles vão ficar.

Cada token chega no tamanho do ser. Quando você põe um deles na cena, ele já se liga à ficha.

- **Trocar o tamanho de um token:** ponha `[2x2]` no fim do nome do arquivo antes de enviar. Os filhotes dos seres grandes já vêm com `[1x1]`.
- **Nome nos tokens:** a opção "Pôr o nome do ser no nome do token" vem desligada. Assim o token se chama só `B04-1`, e o nome da espécie não vaza.

## Instalar (uma vez só)

O Owlbear só instala extensões que estão num endereço da internet. O GitHub Pages hospeda de graça.

1. **Criar o repositório.**
   - Entre em github.com e clique em **New repository**.
   - Dê o nome `di-owlbear`, deixe **Public** marcado e clique em **Create repository**.
2. **Mandar os arquivos.**
   - Na página do repositório novo, clique em **uploading an existing file**.
   - Arraste **todos os arquivos desta pasta** (menos este LEIA-ME, que é opcional) e clique em **Commit changes**.
3. **Ligar o site.**
   - Vá em **Settings → Pages**.
   - Em *Branch*, escolha `main` e `/ (root)` e clique em **Save**.
   - Espere 1 ou 2 minutos. O endereço vai aparecer no topo: `https://rugaleztwt.github.io/di-owlbear/`.
4. **Conferir.** Abra `https://rugaleztwt.github.io/di-owlbear/manifest.json` no navegador. Tem que aparecer um texto que começa com `{ "name": "Bestiário DI"`.
5. **Adicionar no Owlbear.**
   - Na página do seu perfil no Owlbear, em *Extensions*, clique em **Add Extension** e cole o endereço do passo 4.
   - Depois, dentro da sala, abra o menu de extensões e ligue o **Bestiário DI**.
6. **Carregar o bestiário.**
   - No Bestiário da Floresta de Umbra, na Visão do Mestre, clique em **Exportar para o Owlbear** e depois em **Copiar**.
   - No Owlbear, abra o ícone do Bestiário DI, cole o texto e clique em **Importar**.

Quando mudar alguma ficha no bestiário, repita só o passo 6.

## Sobre privacidade

O repositório é público, mas **nenhuma ficha vai para ele**: ele só tem o programa. O bestiário importado fica guardado só no navegador do computador do mestre.

Se você trocar de navegador ou limpar os dados do site, importe de novo (passo 6). Os tokens continuam ligados, porque essa informação fica na cena do Owlbear.

## Arquivos

| Arquivo | O que é |
|---|---|
| `manifest.json` | A "carteira de identidade" da extensão; é o endereço dela que vai no Owlbear |
| `index.html`, `app.js`, `estilo.css` | O painel |
| `background.html`, `background.js` | O menu do token e os avisos para a mesa |
| `comum.js` | As peças que o painel e o fundo usam juntos |
| `motor.js` | O mesmo motor de dados do bestiário |
| `obr.js` | Carrega o kit oficial do Owlbear (SDK 3.1) |
| `icon.png`, `ligar.svg`, `ficha.svg` | Os ícones |
