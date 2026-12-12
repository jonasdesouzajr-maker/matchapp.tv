[![Dois espectadores escolhem um filme no Rio de Janeiro](images/movie-night-rio.webp)](https://matchapp.tv/together.html)

# Como duas pessoas chegam ao mesmo filme?

Uma quer uma comédia. A outra só tem acesso a uma plataforma e prefere respeitar um limite de idade. O Match Together precisa encontrar um filme que atenda aos dois pedidos e mostrar a mesma escolha nas duas telas.

[Abrir o Match Together](https://matchapp.tv/together.html) · [Ver o código](../together.js) · [Read in English](../README.md)

## O filtro vem antes da IA

No fluxo clássico, quem cria a sessão entra na conta e compartilha um link. Depois que a outra pessoa envia suas preferências, a função `tgTryResolve` em [together.js](../together.js) percorre o catálogo.

1. **Cada pessoa tem direito a veto.** O trecho `participants.every(…)` exige que o título passe pelos [critérios de cada participante](../matching-policy.js). Uma preferência que aparece em apenas uma das telas continua valendo.
2. **A IA recebe uma lista curta.** O [classificador](../match-ai-rank.js) pode escolher entre até 20 candidatos. Se devolver um identificador desconhecido, o navegador ainda pode selecionar um título elegível.
3. **A sessão guarda uma única resposta.** Antes de publicar o resultado, o sistema confere a identidade do título, verifica a plataforma quando possível e tenta reservar a escolha. As duas telas consultam o resultado salvo.

Se a lista ficar vazia, o aplicativo pede que as pessoas revejam as escolhas. E se outra sessão reservar o mesmo filme primeiro? A sessão que perdeu a disputa não pode exibir uma escolha que não conseguiu confirmar.

## Veja a disputa acontecer no teste

Com Node.js 24 e npm instalados, execute estes comandos na raiz do projeto.

```sh
npm ci --ignore-scripts
node --test tests/together-matching-reliability-20261018.test.cjs
```

Abra o [arquivo de testes](../tests/together-matching-reliability-20261018.test.cjs) e procure por `classic atomic claim collision`. O teste simula duas tentativas de reserva sem usar contas reais. Ele verifica se o título chegou a ser publicado ou exibido.

O [Jonas do site](../jonas/jonas.js) faz parte deste repositório. A [experiência com Jonas e Aureya](https://github.com/jonasdesouzajr-maker/matchapp-ai) tem versões próprias em React e Python, com falas pré-gravadas.

[Conheça a história do projeto](https://matchapp.tv/founder/) · [Baixe o app para Android](https://play.google.com/store/apps/details?id=com.jonas.papercup)
