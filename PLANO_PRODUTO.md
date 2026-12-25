# Plano de Produto

Objetivo: transformar o protótipo num jogo que qualquer pessoa abre, entende em um minuto e tem motivo para voltar.

## Pronto

| Frente | Como era | Como ficou |
| :--- | :--- | :--- |
| **Abrir o jogo** | Three.js e fontes vinham da internet: sem rede, tela preta | Tudo no repositório, `npm start` abre, `npm run build` gera a versão para publicar |
| **Memória** | A cidade guardava dados de malha que nunca usava | Malhas estáticas compactadas depois de montar o mapa |
| **Primeira impressão** | A câmera nascia olhando para o céu; jogo novo herdava dados do save antigo | Câmera firme, jogo novo limpo, "Continuar" volta ao lugar onde você parou |
| **Salvar** | Só pela pausa | Automático a cada minuto e nos momentos importantes |
| **Imagem** | Cidade quase preta, de dia e de noite | Luz ambiente nublada, noite legível e ajuste de **Brilho** |
| **O que fazer** | Cidade grande sem objetivos fora dos territórios | Guia inicial, 51 Blocos Dourados, 6 corridas, melhorias, eventos de guerra e painel Cidade |
| **Mapa** | Abria com o continente inteiro e rótulos empilhados | Abre centrado no jogador, com blocos por perto e corridas marcadas |
| **Qualidade** | Testes só na mão | Testes e build automáticos em cada pull request |

## Antes de publicar

1. **Nome e marca.** "LEGO" é marca registrada e a empresa não autoriza jogos de terceiros com o nome. "Cidade de Deus" é título de livro e filme. Para vender ou divulgar, o jogo precisa de nome próprio.
2. **Facções reais.** `CV` e `PCC` são organizações criminosas que existem. Lojas podem recusar o jogo, e há risco para quem publica. O caminho simples é trocar por nomes fictícios, mantendo cores e personagens.
3. **Músicas.** Conferir a licença de cada faixa e capa da rádio. O que veio do YouTube não pode ir junto num jogo publicado.
4. **Desempenho em PC comum.** Medir FPS em placa de vídeo real (Configurações > Vídeo > Mostrar FPS), no preset Automático, em centro, porto e favela. Meta: 60 FPS.

## Próximas melhorias

1. **Equilíbrio:** ajustar preços, medalhas e dificuldade com gente jogando.
2. **Variedade:** mais tipos de evento (escolta, fuga da prisão, perseguição) sobre a base de `CityWarEvent`.
3. **Acessibilidade:** remapear teclas, legendas e modo para daltônicos.
4. **Celular:** controles de toque e um preset mais leve.
5. **Distribuição:** página própria (itch.io ou site) a partir de `dist/`, e depois versão para desktop.
