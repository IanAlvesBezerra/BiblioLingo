# Decisões de Design — BiblioLingo

## Conceito Geral
- **Norte criativo:** "Terra, Linho e Luz" — estética tátil, serena e editorial na leitura, acolhedora e física na gamificação.
- **Carregamento de fontes:** Arquivos `.ttf` empacotados localmente via `expo-font` (100% offline).

---

## Tipografia
- **Títulos, capas, pop-up do mapa e celebração:** `Lora` (Medium / SemiBold / Bold).
- **Títulos grandes (Onboarding e Conclusão — opcional):** `Cormorant Garamond`.
- **Leitura longa (`BLIVRE`):** `Literata` (Regular / Italic / SemiBold) — `18px` base, entrelinha `1.65–1.72x`, multiplicador `0.85` (`~15px`) a `1.45` (`~26px`).
- **Interface, botões, contadores e referências:** `Inter` (Regular / Medium / SemiBold / Bold) com `fontVariant: ['tabular-nums']` e `maxFontSizeMultiplier={1.2}` em pílulas/botões fixos.
- **Coluna de versículos:** Alinhada à esquerda fora do texto (`width: 28–32px`, `36–40px` em fonte grande), alinhamento à direita, `Inter` `12px`, `tabular-nums`, cor secundária.
- **Referências e rótulos curtos:** `11–13px`, caixa alta ou versalete, tracking `+0.06em` a `+0.08em`.
- **Contexto (`context_intro`):** `Inter` `14px` (Regular / Medium).
- **Nota cristocêntrica (`christ_connection`):** `Lora` `16–17px` ou `Literata` itálico.
- **Selo `BLIVRE` (rodapé da leitura):** Filete curto (`48px`) acima + `Inter` `11.5px` na cor secundária.
- **Atribuição legal `BLIVRE` (Configurações):** `Inter` `13px`, entrelinha `1.5`.

---

## Paleta de Cores (Claro: *Pergaminho* / Escuro: *Vigília*)
- **Fundo / Tela (`bg.canvas`):** `#F7F2E8` / `#1A1512`
- **Superfície / Cards (`bg.surface`):** `#FBF8F2` / `#251E19`
- **Fundo rebaixado (`bg.subtle`):** `#EFE7D8` / `#14100D`
- **Borda / Divisor (`border.default`):** `#D8CCBA` / `#3A3028`
- **Texto principal (`text.primary`):** `#2C221B` / `#EAE1D3`
- **Texto secundário (`text.muted`):** `#615043` / `#B6A695`
- **Primária / Marca (`brand.primary`):** `#6E4730` / `#C99D6F`
- **Base 3D tátil (`brand.lip`):** `#4E3120` / `#96704B`
- **Ofensiva (`streak.fg` / `bg`):** `#B34B24` / `#F6E5DB` (claro) · `#EA8B57` / `#332118` (escuro)
- **Congelamento (`freeze.fg` / `bg`):** `#3E5E6B` / `#E2ECEF` (claro) · `#93B8C6` / `#1E2A30` (escuro)
- **XP / Nível (`xp.text` / `bar` / `bg`):** `#8C6218` / `#C89B54` / `#F5ECD7` (claro) · `#E2B96D` / `#D8B06E` / `#2E2518` (escuro)
- **Acerto (`quiz.correct.fg` / `bg` / `lip`):** `#4D5E3C` / `#E5ECDC` / `#3A472D` (claro) · `#99B37D` / `#222A1C` / `#667553` (escuro)
- **Erro educativo (`quiz.retry.fg` / `bg`):** `#943F2C` / `#F4E4DF` (claro) · `#E0917B` / `#33201B` (escuro)
- **Revisão final (`quiz.review.fg` / `bg`):** `#8F651D` / `#F5EBD3` (claro) · `#E0B467` / `#302617` (escuro)
- **Nota cristocêntrica / Palavras de Jesus (`scripture.christ`):** `#8A3528` / `#E08E79`
- **Ouro / Lamparina (detalhes gráficos):** `#C89B54` / `#D8B06E`

---

## Estados dos Nós e Trilha do Mapa
- **Nó `completed`:** Preenchimento `#566146` / `#8EA076`, borda inferior `#3D4631` / `#667553`, ícone/texto `#FBF8F2` / `#1A1512`.
- **Nó `current`:** Preenchimento `#6E4730` / `#C99D6F`, borda inferior `#4E3120` / `#96704B`, anel externo suave (`#C89B54` ~35% opacidade).
- **Nó `locked`:** Preenchimento `#DDD2C1` / `#2C241E`, borda inferior `#C5B7A2` / `#1E1814`, texto/ícone `#847463` / `#786859`.
- **Trilha conectora:** `#D2C5B1` / `#3A3028` (pendente) · `#6F7C5D` / `#8EA076` (concluída), `3–4px`, `strokeLinecap="round"`.

---

## Cores por Trilha (`trailThemes`)
- **Mapa Principal — "Quem é Jesus?" (João):** `#6E4730` (claro) / `#C99D6F` (escuro)
- **Mapa Principal — Antigo Testamento:** `#8A5E2E` (claro) / `#D4A46A` (escuro)
- **Mapa Principal — Salmos e Profetas:** `#535E45` (claro) / `#95A67E` (escuro)
- **Mapa Principal — Atos e Epístolas:** `#475D66` (claro) / `#8EB0BD` (escuro)
- **Sazonal — Páscoa:** `#7D3530` (claro) / `#D4827C` (escuro)
- **Sazonal — Advento / Natal:** `#3F523D` (claro) / `#8BA687` (escuro) + acento `#C89B54`
- **Sazonal — Ano Novo:** `#6A6242` (claro) / `#C4BA8A` (escuro)

---

## Marca, Ícones, Formas e Texturas
- **Ícone do app:** Páginas abertas formando o vão de uma cruz ou lamparina/chama mínima em `#F7F2E8` sobre `#6E4730` (com camada monocromática).
- **Splash screen:** Fundo liso `#F7F2E8` (claro) / `#1A1512` (escuro).
- **Biblioteca de ícones:** `lucide-react-native` ou `phosphor-react-native`, traço `1.75px` arredondado; preenchido/duotone apenas no item ativo.
- **Raios de borda:** Chips `8px`, botões `14px`, cards `16px`, *bottom sheets* `24px`, pílulas `999px`.
- **Grade e margens:** Base `4pt`, margem lateral `20px`.
- **Elevação e botões táteis:** Elevação tonal com borda `1px`; sombras tintas em marrom (`rgba(44, 34, 27, 0.06)` a `0.14`); botões principais, nós (`64–68px`) e opções de quiz com `borderBottomWidth: 3–4` (reduzido para `1px` + `translateY: 2` no `onPressIn`).
- **Textura de papel:** Opacidade `2–4%` restrita ao *Onboarding* e *Conclusão*; fundo 100% liso atrás do texto bíblico.
- **Barras do sistema (Android):** Claro com ícones escuros e `navigationBar` `#EFE7D8`; escuro com ícones claros e `navigationBar` `#14100D`.

---

## Componentes e Telas
- **Header do Mapa:** Título compacto (`Lora` `18px`) + 3 pílulas com `tabular-nums` (🔥, 🧊, ⚡) e borda inferior fina.
- **Card de Trilha Sazonal no Mapa:** Faixa horizontal fina acima do caminho, borda `1px` ou tracejada, micro-rótulo *"Opcional · Conta para a ofensiva"*.
- **Pop-up do nó:** Ancorado abaixo da bolinha com seta para cima, borda `1.5px` na cor do nó, título em `Lora`, metadados e botão 3D cheio.
- **Barra de abas inferior:** 3 itens (*Mapa*, *Sazonais*, *Perfil*), ícone ativo preenchido/duotone em `brand.primary`.
- **Card `context_intro`:** Fundo `bg.subtle` com barra vertical esquerda de `3px` em ouro velho/cedro.
- **Barra de progresso de leitura:** `4px` de altura no topo, vinculada à rolagem.
- **Botão de conclusão de leitura:** Altura `52–56px`, rótulo unificado curto (*"Responder 10 perguntas"*).
- **Opções de quiz:** Altura mínima `56px`, `borderBottomWidth: 3`; `true_false` em cores neutras iguais antes da escolha.
- **Feedback do quiz:** *Bottom bar* com chip de referência bíblica, explicação curta e botão *"Continuar"*.
- ***Bottom sheet* "Rever texto":** Mesma diagramação da leitura longa com alça superior em areia.
- **Celebração (Conclusão):** Halo radial suave em ouro velho, partículas discretas douradas e folhas finas de oliveira, card *"Cristo nesta leitura"* centralizado e grid de 3 métricas (`tabular-nums`).
- **Perfil:** Grade 2×2 de estatísticas + card de Congelamentos com 2 slots em azul-ardósia mineral e mini-barra `0/7`.

---

## Movimento e Micro-interações
- **Curva padrão:** `Easing.out(Easing.cubic)` ou *spring* amortecido (`120–280ms`), sem efeito elástico exagerado.
- **Toque no nó (`bubble.wav`):** Escala `0.94 → 1.0` (`120ms`) + abertura do pop-up com `fade + translateY`.
- **Início da leitura (`start_reading.wav`):** *Slide* lateral ou *fade* quente (`260ms`).
- **Leitura → Quiz (`woosh_up.wav`):** Subida suave da pergunta (`280ms`).
- **Voltar pelo `✕` (`woosh_down.wav`):** Fechamento descendente (`220ms`).
- **Modal de saída (`dialog_stay` / `dialog_exit`):** *Fade + scale* curto (`180ms`).
- **Acerto (`correct.wav`):** Pulso leve (`1.02`) + avanço da barra + háptico de sucesso/leve.
- **Erro (`wrong.wav`):** Vibração horizontal mínima (`±4px`, `2 ciclos`) + háptico médio/aviso.
- **Conclusão (`complete.wav`):** Barra de XP animada, virada numérica da ofensiva e partículas douradas discretas.