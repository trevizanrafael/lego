# 🧱 LEGO Heróis & Guerra Urbana — Mundo Aberto 3D

Um jogo **Sandbox de Mundo Aberto 3D estilo LEGO** construído em **Three.js (WebGL / HTML5)** sem necessidade de engine externa. O jogo combina a ação explosiva e os poderes de **Super-Heróis estilo LEGO Marvel** com o **combate ao crime urbano realista** (**Polícia/BOPE** contra **3 Facções Rivais**: **CV**, **PCC** e **A.R.E.S.**).

---

## ▶️ Como Rodar

Precisa do [Node.js](https://nodejs.org) 18 ou mais novo. O jogo funciona **sem internet**: Three.js e fontes já vêm no repositório.

```bash
npm start
```

Abre em `http://localhost:5173`. Com Python 3.8+ instalado, o mesmo comando liga também o painel de rádios em `/configs`.

| Comando | Para quê |
| :--- | :--- |
| `npm run build` | Gera em `dist/` a versão compactada, pronta para qualquer hospedagem estática (antes, rode `npm install`) |
| `npm run preview` | Abre a versão de `dist/` para conferir |
| `npm test` | Roda todos os testes (usa bastante memória: cerca de 4 GB por arquivo, 3 em paralelo) |

Por segurança, só este computador acessa o jogo. Para abrir em outro aparelho da mesma rede, rode `LEGO_LAN=1 npm start`.

O plano do produto, com o que está pronto e o que falta, está em [`PLANO_PRODUTO.md`](PLANO_PRODUTO.md).

---

## 🎮 Pilares do Jogo

* **100% Mundo Aberto (Sem Modo História Linear):** Liberdade total desde o primeiro segundo para voar pelos arranha-céus, impedir assaltos no **Super Banco Central**, separar guerras de facções nas ruas, dirigir viaturas/tanques/jatos e desbloquear heróis e chefões.
* **Estética LEGO 3D Autêntica:** Minifiguras articuladas 3D e *Big-Figs* gigantes em plástico brilhante reflexivo, objetos de rua que desmontam em pecinhas físicas ao quebrar e chuva de **Studs** (Prata, Ouro, Azul e Roxo).
* **Modo Solo Ágil (1 Herói por Vez):** Controle 1 personagem na tela (estilo *GTA / Spider-Man*) com câmera em 3ª pessoa livre no mouse e troque instantaneamente para qualquer herói desbloqueado pela **Roda/Grade de Seleção (`Tab` / `U`)** — inclusive no meio do ar.
* **Mapa 100% Feito sob Medida:** Uma Grande Ilha Metropolitana completa com **10 regiões conectadas**, além da **Ilha da Prisão** e do **Aeroporta-Aviões no Céu**. Todos os prédios possuem terraços acessíveis no topo, e **apenas o Super Banco Central possui um interior monumental aberto** (sem tela de carregamento).

---

## 🗺️ As 10 Regiões do Mapa

| Posição | Região | Destaques do Cenário |
| :---: | :--- | :--- |
| **Centro** | **1. Centro Financeiro & Super Banco Central** | Arranha-céus, painéis neon estilo Times Square e o **Super Banco Central** (único prédio com **interior gigante aberto**: saguão de mármore, colunas destrutíveis, laseres e a **Porta Gigante do Cofre**). |
| **Centro** | **2. Complexo da Torre dos Heróis** | O arranha-céu mais alto da cidade, com heliponto no topo, antena panorâmica e terminal central. |
| **Centro** | **3. Parque Central & Lago** | Área verde no coração da metrópole com árvores LEGO, pontes, quiosques, lago e espaço aberto para batalhas gigantes. |
| **Norte** | **4. Bairro Residencial / Subúrbio** | Casas com quintal e cercas quebráveis, praça, pizzaria/lanchonete e **Posto de Gasolina** (que explode em cadeia). |
| **Sul** | **5. Praia & Calçadão Turístico** | Faixa de areia, coqueiros, quiosques, píer de madeira com **Roda-Gigante** e rampa de lanchas no mar. |
| **Leste** | **6. Submundo / Distrito Industrial & Becos** | Fábrica abandonada, ferro-velho e becos com barricadas onde **CV** e **PCC** mantêm seus QGs e entram em guerra. |
| **Leste** | **7. Porto & Ponte Suspensa** | Guindastes amarelos gigantes, pilhas de contêineres coloridos, galpões portuários e ponte suspensa. |
| **Oeste** | **8. Aeroporto & Base Militar Terrestre** | Pista de pouso asfaltada, torre de controle e hangares abertos com jatos, helicópteros e tanques. |
| **Fora da Ilha (Sudeste)** | **9. Ilha da Prisão de Segurança Máxima** | Penitenciária murada ligada por ponte blindada onde os bandidos derrotados ficam presos e de onde tentam fugir. |
| **No Céu (Acima do Centro)** | **10. Aeroporta-Aviões no Céu** | Base aérea colossal sustentada por 4 turbinas nas nuvens, com caças e rampa de salto livre para a cidade. |

---

## 💥 Polícia vs. As 3 Facções Rivais

As 3 facções criminosas **são inimigas entre si** e entram em guerra aberta quando se encontram nas fronteiras dos bairros:

1. **🚓 Polícia & BOPE (Aliados):** Patrulham com viaturas, Caveirão e helicópteros, trocam tiro com as facções e seguem ordens do **Comandante Caveira**.
2. **🔴 `CV` (Comando Vermelho):** Roupas e veículos com detalhes vermelhos; dominam barricadas e galpões no Leste, usam motos, fuzis e RPGs e atacam carros-fortes.
3. **🔵 `PCC` (Primeiro Comando):** Trajes pretos/azuis e SUVs blindadas; especialistas em invadir o **Super Banco Central** para explodir o cofre e atacar a ponte da **Ilha da Prisão**.
4. **🟣 `A.R.E.S.` (Cyber-Mercenários):** Soldados em exoesqueleto, drones voadores, torretas laser e **Robôs Demolidores Gigantes (*Big-Fig*)**.

---

## 🦸‍♂️ Os 11 Personagens Jogáveis (8 Heróis + 3 Chefões)

### 🌟 Dupla Inicial (Liberada desde o início):
1. **Comandante Caveira** *(Operações Especiais / BOPE)* — Fuzil Tático, Granada Flashbang/Explosiva, rolamento tático, recruta policiais próximos e **chama o Caveirão ou Helicóptero Policial** pelo rádio.
2. **Solaris** *(Guerreiro Solar / Fogo)* — **Voo supersônico de cometa**, hover no ar, bolas de fogo explosivas, **Raio Solar Contínuo** (derrete objetos e cofres de Ouro LEGO) e explosão **Supernova**.

### 🔓 Heróis Desbloqueáveis (Comprados com Studs e Blocos Dourados):
3. **Titã Blindado** *(Mecha-Policial Pesado — Big-Fig)* — Armadura estilo Hulkbuster da Tropa de Elite em Preto e Dourado; superpulo, **Soco Foguete** (quebra paredes rachadas), terremoto de escudo, metralhadora e arremesso de carros.
4. **Vingador de Chumbo** *(Justiceiro Urbano Pesado)* — Sobretudo escuro e colete pesado; alterna entre **Duas Submetralhadoras**, **Escopeta de Impacto** e **Bazuca RPG** (destrói blindados, objetos prateados e helicópteros).
5. **Sombra Escarlate** *(Ninja de Gancho Magnético)* — **Balança pelos prédios** com Gancho Magnético, arranca armas/escudos das mãos dos bandidos, usa Katanas energizadas e fica invisível na bomba de fumaça.
6. **Turbo Fantasma** *(Motociclista Turbo Urbano)* — **Invoca sua Moto Energética** instantaneamente em qualquer lugar, cria parede de luz ciano que capota viaturas inimigas e usa correntes giratórias.
7. **Voltaico** *(Senhor da Tempestade / Eletricidade)* — **Teleporta através de postes de luz**, dispara corrente de raios em cadeia (*Chain Lightning*), carrega geradores elétricos e solta pulso EMP contra carros e drones.
8. **Vórtex** *(Colosso Simbionte / Metamorfo)* — **Alterna a qualquer momento entre tamanho normal ágil e tamanho Big-Fig monstruoso**, ataca com chicotes de tentáculos e puxa helicópteros do céu para o chão.

### 👑 Chefões Secretos (Liberados ao derrotá-los no Mundo Aberto):
9. **Barão Vermelho** *(Chefe Supremo do CV)* — Dois Fuzis Dourados, Lança-Granadas incendiário e escolta de motoqueiros.
10. **Mestre do Cofre** *(Estrategista Chefe do PCC)* — Metralhadora Giratória, Bomba C4 remota e SUV Blindada.
11. **General Overlord** *(Comandante Mecha da A.R.E.S. — Big-Fig)* — Canhão de Plasma, voo pesado a jato e Drones Laser.

---

## 🏆 O Que Fazer na Cidade

* **Primeiros Passos:** 9 objetivos curtos ensinam o básico em jogo. Dá para pular em Pausa > Cidade.
* **51 Blocos Dourados:** 22 espalhados pelas regiões, 21 dentro de cofres, paredes rachadas e objetos prateados, 6 em corridas e 2 em eventos de guerra.
* **6 Corridas de Anéis:** 3 de carro (pare 1 segundo no anel de largada) e 3 voando, com ouro, prata e bronze.
* **Melhorias:** multiplicadores de studs (x2 a x10) e ímã em 3 níveis, comprados com studs e liberados por blocos.
* **Pausa > Cidade:** hora do dia, ritmo da guerra (paz, normal, guerra total), confronto de facções, invasão de mechas e assalto ao banco.
* **Salvamento automático** a cada minuto e nos momentos importantes. "Continuar" volta ao lugar onde você parou.

---

## ⌨️ Controles Principais

| Tecla / Mouse | Ação |
| :---: | :--- |
| `W`, `A`, `S`, `D` | Movimentar personagem / Dirigir veículo / Voar |
| `Mouse` | Girar câmera 3D em 3ª pessoa e mirar |
| `Espaço` | Pular / Subir no voo (2x `Espaço` ativa Voo / Gancho / Superpulo) |
| `Shift Esquerdo` | Correr / Voo Supersônico / Descer no voo / Turbo no veículo |
| `Clique Esquerdo` | Ataque Principal / Atirar / Socar |
| `Clique Direito` ou `E` | Poder Especial / Habilidade Única do Herói |
| `F` | Entrar/Sair de Veículo próximo ou Transformar (Vórtex) |
| `Tab` ou `U` | Abrir Roda / Grade de Seleção de Personagens |
| `M` | Abrir Mapa Completo da Cidade |

