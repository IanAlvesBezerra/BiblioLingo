# Especificação de Produto e Arquitetura — BiblioLingo

> **Versão:** 2.0 (Fases 3A–3D — Sync em Nuvem, Amigos, Calendário e Conquistas)  
> **Status:** Em evolução ativa (MVP + Pós-MVP Fase 3 concluídos)  
> **Plataforma:** Mobile (iOS e Android via React Native + Expo)  
> **Modelo de Dados:** Local-first (SQLite) com sincronização opcional em nuvem (Supabase)

---

## 1. Visão Geral do Produto

### 1.1 Proposta de Valor
O **BiblioLingo** é um aplicativo mobile gamificado, inspirado na experiência do Duolingo, criado para ajudar pessoas a desenvolverem o **hábito diário de leitura da Bíblia** com um propósito claro: **mostrar como toda a Bíblia é sobre Cristo, direta ou indiretamente** (do Antigo ao Novo Testamento).

Em vez de leituras desconexas, o aplicativo organiza as Escrituras em um **mapa principal progressivo** — iniciando pela trilha **"Quem é Jesus?"** (a partir do Evangelho de João) — complementado por **trilhas sazonais opcionais**. Cada leitura diária (podendo durar de alguns minutos até **10–15 minutos** em capítulos mais longos) é acompanhada de **10 perguntas rápidas de compreensão** que comprovam a leitura e alimentam uma **sequência diária (ofensiva)**.

### 1.2 Princípios do Produto
- **Foco cristocêntrico:** toda trilha e passagem ajuda o leitor a enxergar quem Jesus é e como a Escritura inteira aponta para Ele.
- **Fricção zero para começar:** sem cadastro obrigatório no MVP — abrir o app e iniciar a jornada imediatamente.
- **Respeito ao texto bíblico:** sem mutilar capítulos longos apenas para caber em 2 minutos; leituras de 10 a 15 minutos são bem-vindas quando o capítulo ou raciocínio pedir.
- **Aprendizado sem punição (sem sistema de vidas):** nunca haverá limite de erros ou bloqueio por "vidas". Errar apenas gera correção explicativa, permite rever o texto e repete a pergunta ao final da fila até o acerto. *(Regra de negócio silenciosa: a interface não menciona "vidas" ao usuário.)*
- **Conteúdo igual, confiável e offline:** trilhas e perguntas são pré-geradas com IA (Google Gemini) e revisadas antes da publicação, garantindo qualidade teológica, custo zero em produção e uso offline.
- **Perguntas independentes de tradução:** perguntas focam na compreensão do texto (nunca em digitar/preencher palavras literais), garantindo compatibilidade caso novas traduções sejam adicionadas no futuro.

### 1.3 Escopo do MVP vs. Pós-MVP

| Funcionalidade | MVP (v1.0) | Pós-MVP (v1.x / v2.0) |
| :--- | :---: | :---: |
| Mapa visual de avanço principal (iniciando em *"Quem é Jesus?"* — João) | ✅ | ✅ |
| Trilhas sazonais alternativas e não obrigatórias (contam para a ofensiva) | ✅ | ✅ |
| Leitura bíblica confortável (incluindo capítulos de 10–15 min, tradução BLIVRE) | ✅ | ✅ |
| Quiz de comprovação com **10 perguntas** (`múltipla escolha` e `V/F`) | ✅ | ✅ |
| Correção com repetição de erros + botão "Rever texto" (**sem vidas**) | ✅ | ✅ |
| Contador de ofensiva diária (Streak) + reinício ao falhar | ✅ | ✅ |
| Congelamento de ofensiva (*Streak Freeze*) | ✅ | ✅ |
| Sistema de XP e Níveis | ✅ | ✅ |
| Feedback sensorial (háptico nas respostas + 5 efeitos sonoros configuráveis) | ✅ | ✅ |
| Notificações locais diárias (horários e estratégia a definir) | ✅ | ✅ |
| Persistência local-first (sem login obrigatório) | ✅ | ✅ |
| Pipeline CLI para pré-gerar perguntas via **Google Gemini API (Free Tier)** | ✅ | ✅ |
| Login e sincronização na nuvem (Supabase/Firebase) | ❌ *(arquitetura pronta)* | ✅ |
| Download dinâmico de novas trilhas via CDN/JSON remoto | ❌ *(embutido no MVP)* | ✅ |
| Medalhas e conquistas exclusivas por trilha concluída | ❌ | ✅ |
| Ranking / Ligas / Amigos | ❌ | ✅ |
| Múltiplas traduções (ex.: NVI após licenciamento oficial) | ❌ *(schema pronto)* | ✅ |

> **Decisão definitiva de design:** o aplicativo **não** terá sistema de vidas/corações (nem no MVP, nem no Pós-MVP).

---

## 2. Arquitetura de Conteúdo

### 2.1 Dois Eixos de Progressão
1. **Mapa de Avanço Principal (Jornada Cristocêntrica):**
   - É o caminho central do app (estilo mapa sinuoso do Duolingo), organizado em trilhas/unidades sequenciais que percorrem a Bíblia mostrando como toda a Escritura aponta para Cristo.
   - **Trilha 1 (Inicial):** **"Quem é Jesus?"**, começando pelo **Evangelho de João** (ex.: João 1 em diante — o Verbo encarnado, testemunho de João Batista, os sinais, os discursos "Eu Sou", cruz e ressurreição).
   - **Próximas trilhas do mapa principal (exemplos futuros):** *"As Promessas de Cristo no Antigo Testamento"*, *"Cristo nos Salmos e Profetas"*, *"A Igreja e a Vida em Cristo (Atos e Epístolas)"*.
2. **Trilhas Sazonais (Alternativas e Opcionais):**
   - Ficam **fora do mapa principal**, em uma seção/aba própria de **Temporadas / Especiais** (ex.: Páscoa, Advento/Natal, Ano Novo).
   - São **100% opcionais**: o usuário nunca é obrigado a fazê-las para desbloquear o mapa principal.
   - **Contam normalmente para a ofensiva diária (`+1 dia`) e XP:** o usuário pode escolher em um dia fazer sua leitura na trilha sazonal ou no mapa principal (ou em ambos).
   - Quando uma temporada passa, quem já iniciou a trilha sazonal ainda pode concluí-la sem perder progresso.

### 2.2 Estrutura Hierárquica
```text
Trilha (Trail) [category: 'main_path' | 'seasonal']
 └── Dia / Lição (Lesson) [1..N]
      ├── Contexto curto ("O fio da história")
      ├── Passagem Bíblica (trecho ou capítulo completo; leitura + quiz: ~5 a 15 min)
      ├── Nota "Onde Cristo aparece aqui" (conexão cristocêntrica da passagem)
      └── Quiz (exatamente 10 perguntas de compreensão sobre o texto lido)
```

### 2.3 Diretrizes Editoriais de Cada Lição
- **Extensão e duração:** flexível conforme o texto — podendo ir de passagens médias até capítulos completos mais longos (**10 a 15 minutos** de leitura + quiz), respeitando a integridade narrativa e teológica da passagem.
- **Linha de raciocínio:** toda lição traz:
  - `context_intro` (antes da leitura): 1–2 frases ligando o texto à trilha e ao dia anterior.
  - `christ_connection` (ao final da leitura ou conclusão): 1–2 frases destacando como a passagem revela ou aponta para Cristo.
- **Regras do Quiz (10 perguntas por lição):**
  - **Tipos permitidos (independentes de tradução):**
    1. `multiple_choice` — Múltipla escolha (4 alternativas, 1 correta).
    2. `true_false` — Verdadeiro ou Falso sobre fatos/ensinamentos explícitos do texto.
  - **Proibido:** perguntas de preencher lacuna (*fill-in-the-blank*) ou digitação de resposta exata, pois palavras específicas variam entre traduções bíblicas.
  - **Distribuição sugerida por lição:** 7 perguntas `multiple_choice` + 3 perguntas `true_false` (equilibra profundidade e ritmo para um bloco de 10 questões).
  - **Foco das perguntas:** compreensão real dos eventos, falas, significados e da revelação de Cristo no texto lido — evitando "pegadinhas" de memorização irrelevante.

### 2.4 Tradução Bíblica e Direitos Autorais
- **MVP:** **Bíblia Livre (`BLIVRE`)** — tradução moderna em português sob licença **Creative Commons Atribuição (CC BY)**, gratuita inclusive para apps comerciais e geração de perguntas com IA.
  - **Obrigação legal:** exibir atribuição clara na tela *Sobre / Configurações* e identificação discreta `BLIVRE` abaixo de cada passagem:
    > *"Textos bíblicos da Bíblia Livre (BLIVRE), Copyright © Diego Santos, Mario Sérgio e Marco Teles. Licença Creative Commons Atribuição Brasil."*
- **Preparação para NVI (futuro):**
  - Todo trecho bíblico é indexado por referência canônica (`book_code`, `chapter`, `verse_start`, `verse_end`) + `translation_id`.
  - Como as perguntas avaliam **compreensão** (e não preenchimento literal), o mesmo conjunto de perguntas funcionará sem quebra se a **NVI** for adicionada após licenciamento oficial junto à **Biblica, Inc.** (ou via API.Bible).

---

## 3. Fluxo de Telas e Experiência do Usuário

```mermaid
flowchart TD
    A["Abertura do App"] --> B{"Primeiro acesso?"}
    B -- Sim --> C["Onboarding\n(Apresentação da jornada 'Quem é Jesus?'\n+ configuração de lembrete)"]
    C --> D["Home: Mapa Principal\n(Trilha 'Quem é Jesus?' — João)"]
    B -- Não --> D
    D --> E["Aba Sazonais\n(Trilhas opcionais de época)"]
    E --> G["Tela de Leitura Diária\n(Contexto + Passagem + Progresso de leitura)"]
    D --> G
    D --> F["Perfil & Configurações\n(Ofensiva, XP, Lembrete, Fonte, Créditos)"]
    G --> H["Tela de Quiz\n(10 perguntas — Múltipla escolha e V/F)"]
    H --> I{"Todas as 10 respondidas\ncorretamente?"}
    I -- "Errou alguma" --> J["Feedback explicativo +\npergunta volta ao fim da fila"]
    J --> H
    I -- Sim --> K["Tela de Conclusão\n(+1 Ofensiva, +XP, Nota Cristocêntrica)"]
    K --> D
```

### 3.1 Detalhamento das Telas do MVP
1. **Onboarding (rápido e direto):**
   - Tela 1: Boas-vindas com a proposta do app (*"Descubra Cristo em toda a Bíblia, um dia de cada vez"*) apresentando a trilha inicial **"Quem é Jesus?" (Evangelho de João)**.
   - Tela 2: Convite para ativar lembretes diários (com opção de ajustar ou pular).
2. **Home — Mapa Principal:**
   - **Header fixo:** título da trilha atual do mapa principal + indicadores de 🔥 Ofensiva (`streak`), 🧊 Congelamentos (`freezes`) e ⚡ XP / Nível.
   - **Card discreto de Trilha Sazonal (quando houver temporada ativa):** atalho opcional convidando o usuário a conhecer a trilha da época, sem poluir o caminho principal.
   - **Mapa visual em caminho sinuoso:** nós numerados (Dia 1, Dia 2, ...) com estados `completed`, `current` e `locked`, conectados por **pegadas vetoriais em curva S** (simbolizando a caminhada cristã, alternando pé esquerdo/direito e mudando da cor areia para verde-oliva nos trechos concluídos). Ao tocar em um nó, abre-se uma **caixa de diálogo/pop-up logo abaixo da bolinha clicada** (com seta apontando para o nó) para iniciar a leitura.
   - **Modo imersivo Android:** barra de navegação do sistema oculta automaticamente (`expo-navigation-bar`), aparecendo apenas quando o usuário desliza a borda, combinada com *safe-area insets* na barra inferior do app.
3. **Aba Trilhas Sazonais (e Histórico do Mapa):**
   - Lista trilhas sazonais ativas (em destaque) e anteriores (para quem já começou ou deseja explorar), sempre deixando claro que são **opcionais e contam normalmente para a ofensiva diária**.
4. **Tela de Leitura Diária (otimizada para 10–15 min):**
   - Barra de progresso de leitura vinculada à rolagem do texto + botão fechar.
   - Card curto **"Na leitura de hoje"** (`context_intro`).
   - Experiência de leitura confortável para capítulos longos: tipografia legível, espaçamento generoso, **numeração dos versículos recuada à esquerda** (alinhamento estilo lista enumerada fora do bloco do texto), ajuste rápido de tamanho da fonte (`A-` / `A+`) e preservação de posição caso o usuário troque de aplicativo no meio da leitura.
   - Botão ao final da passagem: **"Concluir leitura e responder perguntas (10)"**.
5. **Tela de Quiz (10 perguntas, sem vidas):**
   - Indicador claro de progresso (`1 / 10` até `10 / 10`) e barra superior.
   - **Botão "Rever texto":** sempre acessível no topo; abre um *bottom sheet* com a passagem bíblica completa (mantendo a rolagem/pesquisa visual fácil em capítulos mais longos).
   - **Feedback imediato a cada resposta (visual + háptico + sonoro):**
     - **Acerto:** destaque verde, vibração rápida, som ascendente curto + explicação curta confirmando a referência do versículo.
     - **Erro:** destaque suave de correção, vibração mais longa, som descendente suave + explicação com referência do versículo (ex.: *"Releia João 1:14 — ..."*) + aviso discreto de que a pergunta voltará no final para fixação.
   - Quando terminar a 1ª passagem pelas 10 perguntas, entra em etapa de **"Revisando os pontos que faltaram"** reapresentando apenas as perguntas erradas até que todas sejam acertadas.
6. **Tela de Conclusão (Celebração):**
   - Card curto **"Cristo nesta leitura"** (`christ_connection`).
   - Atualização animada da ofensiva (se for a 1ª leitura do dia), resumo de XP ganho, precisão na 1ª tentativa (ex.: `8/10`) e progresso do nível.
7. **Perfil & Configurações:**
   - Estatísticas: ofensiva atual, maior ofensiva (`longest_streak`), total de leituras concluídas, nível e XP total.
   - Inventário de Congelamentos de Ofensiva e explicação das regras.
   - Configurações: notificações, tamanho padrão da fonte, tema (claro/escuro/sistema) e créditos obrigatórios da tradução (`BLIVRE`).

---

## 4. Regras de Negócio (Gamificação, Ofensiva e Notificações)

### 4.1 Regras da Ofensiva Diária (Streak)
- **Referência temporal:** dia calendário no **fuso horário local do usuário** (`YYYY-MM-DD`, de `00:00` a `23:59`).
- **O que conta para a ofensiva:** concluir **qualquer lição** (leitura + 10 perguntas), seja do **Mapa Principal** ou de uma **Trilha Sazonal opcional**.
- **Incremento:**
  - Se `last_completed_date == D`: ofensiva **não aumenta novamente** no mesmo dia (o usuário pode fazer outra lição no mapa principal ou numa trilha sazonal e ainda ganhar XP).
  - Se `last_completed_date == D - 1`: `current_streak += 1`.
  - Se `last_completed_date == null`: `current_streak = 1`.
- **Falha e Congelamento (*Streak Freeze*):**
  - Ao abrir o app (ou concluir uma lição) no dia `D`, calcula-se `missed_days = diffDays(D, last_completed_date) - 1`.
  - Se `missed_days > 0`:
    - Se `freezes_available >= missed_days`: consome `missed_days` congelamento(s), registra evento `freeze_used`, mantém `current_streak` preservado (sem somar os dias pulados) e exibe um aviso amigável.
    - Se `freezes_available < missed_days`: `current_streak` reinicia para `0` (e passa para `1` ao concluir a leitura do dia `D`), mantendo `longest_streak` salvo no histórico.
- **Como ganhar Congelamentos no MVP:**
  - Novo usuário começa com **1 congelamento gratuito**.
  - A cada **7 dias consecutivos** de leitura real (sem contar dias congelados), ganha **+1 congelamento**.
  - Limite máximo acumulado: **2 congelamentos**.
- **Proteção básica contra alteração de relógio (offline):**
  - Salvar `last_completed_at_utc` junto com `last_completed_local_date`. Se o relógio do aparelho recuar para uma data anterior ao último registro salvo, o app não concede novo incremento retroativo.

### 4.2 Regras de XP e Níveis
- **Ganho de XP:**
  - Conclusão de lição nova (leitura + 10 perguntas): **`30 XP`**.
  - Bônus de 1ª lição do dia (hábito diário): **`+10 XP`**.
  - Bônus de precisão (10/10 na 1ª tentativa): **`+10 XP`** (ou `+5 XP` para 8–9/10).
  - Refazer lição já concluída: **`5 XP`** (no máximo 1x por dia por lição).
- **Progressão de Níveis:**
  - XP necessário para avançar do nível `L` para `L + 1` = `60 * L` (ex.: Nível 1→2: 60 XP; Nível 2→3: 120 XP; Nível 3→4: 180 XP).

### 4.3 Notificações Locais (Estratégia Magnética em 2 Camadas + Resfriamento)
- 100% locais via `expo-notifications` (sem servidor push no MVP), reagendadas automaticamente sempre que o app abre, conclui uma lição ou altera preferências.
- **Momento do convite:** após concluir a **1ª leitura** (na tela de conclusão, aproveitando a conquista do 1º dia de ofensiva) + controle completo no **Perfil**.
- **Ancoragem em rotinas (3 presets + ajuste fino de ±30 min):**
  - `07:30` (Manhã — começar o dia na Palavra)
  - `12:30` (Almoço — pausa no meio do dia)
  - `20:30` (Noite — encerrar o dia com calma)
- **Camada 1 — Convite Dinâmico (no horário escolhido):** usa mensagens magnéticas sob medida pré-geradas pela IA junto com cada lição (`notifications.daily_title` / `daily_body`, com fallback automático para título + passagem).
- **Camada 2 — Resgate de Ofensiva (`21:30`, ou `22:00` se o lembrete principal for `>= 20:00`):** dispara apenas se o usuário ainda não leu hoje e tem ofensiva ativa (`>= 1`), adaptando o texto conforme o estoque de *Streak Freeze* (desativável no Perfil).
- **Regra de Ouro (Supressão Imediata):** ao concluir qualquer leitura do dia (Mapa Principal ou Sazonal), todas as notificações restantes daquele dia são canceladas imediatamente.
- **Reengajamento Gentil com Resfriamento Automático:** caso o usuário fique dias sem abrir o app, agenda localmente Dia `+1` (normal), Dia `+2` (aviso de congelamento/recomeço), Dia `+4` (curiosidade na próxima passagem) e Dia `+7` (último convite acolhedor) — e depois **silêncio total** até o retorno.

### 4.4 Efeitos Sonoros e Feedback Háptico
- **Efeitos sonoros locais suaves (`expo-audio` com pré-download local e pool de players, 100% offline, com opção de ativar/desativar no Perfil):**
  1. **Bolha (`bubble.wav`):** ao clicar na bolinha de uma atividade no mapa.
  2. **Início da leitura (`start_reading.wav`):** som ascendente um pouco maior ao tocar em *"Iniciar leitura do dia"*.
  3. **Woosh ascendente (`woosh_up.wav`):** ao tocar em *"Li o texto — responder 10 perguntas"*.
  4. **Woosh descendente (`woosh_down.wav`):** ao tocar nos botões `✕` superiores de voltar (leitura e quiz).
  5. **Diálogo de saída do quiz (`dialog_stay.wav` / `dialog_exit.wav`):** som positivo suave ao desistir de sair (*"Continuar respondendo"*) e som calmo de encerramento ao confirmar saída (*"Sair mesmo assim"*).
  6. **Acerto (`correct.wav`):** som ascendente curto ao acertar uma pergunta no quiz.
  7. **Erro (`wrong.wav`):** som descendente suave ao errar uma pergunta no quiz.
  8. **Conclusão (`complete.wav`):** pequeno jingle celebratório ao concluir a tarefa do dia.
- **Feedback háptico (`expo-haptics` / `Vibration`):** vibração rápida ao acertar e vibração mais longa ao errar.

### 4.5 Identidade Visual Oficial ("Terra, Linho e Luz")
- **Modos:** Claro (*Pergaminho*: `#F7F2E8` / `#FBF8F2` / cedro `#6E4730`) e Escuro (*Vigília*: `#1A1512` / `#251E19` / dourado-cedro `#C99D6F`), com alternância rápida (`☀️` / `🌙`) exclusivamente no botão do canto superior direito.
- **Tipografia offline (`expo-font`):** `Lora` (títulos e pop-ups), `Literata` (leitura bíblica longa com escala `0.85`–`1.45` e entrelinha `1.68x`, mais itálico na nota cristocêntrica) e `Inter` com `tabular-nums` (interface, pílulas, referências e botões).
- **Cores por trilha:** *Quem é Jesus?* (João) em cedro (`#6E4730`/`#C99D6F`), *Advento* em verde-oliva (`#3F523D`/`#8BA687`) com acento ouro velho (`#C89B54`).

---

## 5. Pipeline de Pré-Geração de Perguntas com Google Gemini API

A geração de perguntas acontece **fora do aplicativo mobile**, em um CLI local (`tools/content-pipeline`) usando o **Google Gemini API (Free Tier via Google AI Studio)**, gerando bundles JSON versionados e revisados antes de entrarem no app.

### 5.1 Fluxo do Pipeline
```mermaid
flowchart LR
    A["1. Curadoria da Trilha\n(trail-plan.yaml)"] --> B["2. Extração Bíblica\n(Base local BLIVRE)"]
    B --> C["3. Geração via Google Gemini API\n(Free Tier + Structured Output)"]
    C --> D["4. Validação Automática\n(Zod Schema + Regras de 10 perguntas)"]
    D --> E["5. Revisão Humana\n(status: draft -> approved)"]
    E --> F["6. Build do Bundle\n(apps/mobile/assets/content/*.json)"]
```

### 5.2 Configuração do Provedor (Google Gemini API Free Tier)
- Uso do SDK oficial `@google/genai` com chave gratuita do **Google AI Studio** (`GEMINI_API_KEY` em `.env`, nunca versionada no Git nem embutida no app mobile).
- Uso de **Structured Outputs** (`responseMimeType: "application/json"` + `responseSchema`) para garantir JSON válido.
- Controle simples de intervalo entre chamadas (*rate-limit delay*, ex.: 2–5s entre lições) para respeitar confortavelmente as cotas gratuitas por minuto do Free Tier.

### 5.3 Regras do Prompt para Garantir Qualidade e Fidelidade
- Entrada do prompt: **texto integral da passagem bíblica do dia** + tema da trilha + contexto do dia anterior.
- Instruções rígidas:
  - Gerar **exatamente 10 perguntas** por lição (ex.: 7 `multiple_choice` e 3 `true_false`).
  - **Proibido** gerar perguntas de completar lacunas, memorização de número de versículo ou palavras literais que variem entre traduções.
  - Todas as perguntas devem ser **respondíveis exclusivamente com base na passagem fornecida**, avaliando compreensão dos fatos, ensinamentos e do que o texto revela sobre Cristo.
  - Incluir obrigatoriamente `verse_reference` e `explanation` clara (1–2 frases) para cada pergunta.
  - Sugerir também o rascunho de `christ_connection` e as mensagens de notificação da lição (`notifications`: `daily_title`, `daily_body`, `reengage_title`, `reengage_body`) na mesma chamada (sem custo extra de requisições).
- **Trava de publicação:** o script de build do app rejeita qualquer trilha cujo campo `review_status` não seja `"approved"` ou que tenha número diferente de 10 perguntas por lição.

### 5.4 Formato JSON de uma Trilha (Contrato de Conteúdo)
```json
{
  "id": "quem-e-jesus-joao",
  "version": 1,
  "category": "main_path",
  "order_in_main_path": 1,
  "title": "Quem é Jesus?",
  "subtitle": "Descubra quem Cristo é desde o princípio pelo Evangelho de João",
  "season_start_mmdd": null,
  "season_end_mmdd": null,
  "theme_color": "#2563EB",
  "review_status": "approved",
  "lessons": [
    {
      "id": "joao-d1",
      "day_number": 1,
      "title": "O Verbo que se fez carne",
      "estimated_minutes": 10,
      "context_intro": "Começamos nossa jornada no Evangelho de João descobrindo que Jesus não começou a existir em Belém — Ele já estava com Deus antes da criação.",
      "christ_connection": "João apresenta Jesus como o próprio Verbo eterno de Deus que veio habitar entre nós, revelando a graça e a verdade do Pai.",
      "passage": {
        "translation_id": "blivre",
        "reference_label": "João 1:1-18",
        "book_code": "JHN",
        "chapter": 1,
        "verse_start": 1,
        "verse_end": 18,
        "verses": [
          { "number": 1, "text": "..." }
        ]
      },
      "questions": [
        {
          "id": "joao-d1-q1",
          "type": "multiple_choice",
          "prompt": "Segundo o início do Evangelho de João, qual é a relação do Verbo com a criação de todas as coisas?",
          "options": [
            "O Verbo foi a primeira coisa criada após a luz",
            "Todas as coisas foram feitas por meio do Verbo, e sem Ele nada foi feito",
            "O Verbo criou apenas os seres humanos",
            "João Batista auxiliou o Verbo na criação"
          ],
          "correct_index": 1,
          "verse_reference": "João 1:3",
          "explanation": "O texto afirma que todas as coisas foram feitas por meio dele, e sem ele nada do que foi feito se fez."
        },
        {
          "id": "joao-d1-q2",
          "type": "true_false",
          "prompt": "João Batista era a própria luz que veio ao mundo para iluminar a humanidade.",
          "options": ["Verdadeiro", "Falso"],
          "correct_index": 1,
          "verse_reference": "João 1:8",
          "explanation": "Falso. João Batista não era a luz, mas veio para dar testemunho a respeito da luz."
        }
      ]
    }
  ]
}
```
*(Em produção, o array `questions` de cada lição conterá sempre exatamente 10 itens validados via Zod.)*

---

## 6. Arquitetura Técnica e Modelo de Dados

### 6.1 Stack Recomendada
- **Framework Mobile:** React Native + **Expo** (TypeScript).
- **Navegação:** **Expo Router** (roteamento baseado em arquivos).
- **Banco de Dados Local:** **SQLite (`expo-sqlite`)** — transações atômicas na atualização de ofensiva/XP e espelhamento direto para PostgreSQL/Supabase no futuro.
- **Estado de UI:** **Zustand** (estado da sessão de leitura/quiz — inclusive fila de perguntas erradas — e cache de perfil).
- **Estilização e Animações:** **NativeWind** (ou `StyleSheet` com design tokens) + **React Native Reanimated**.
- **Notificações:** **`expo-notifications`**.
- **Pipeline de Conteúdo:** Node.js + TypeScript + **`@google/genai`** + **Zod**.

### 6.2 Modelo de Dados Local (Preparado para Sync em Nuvem)
Todas as tabelas de progresso possuem `id` (UUID v4), `updated_at` (ISO-8601 UTC) e `synced_at` (`NULL` até futura sincronização).

1. **`user_profile`**
   - `id` (TEXT PK, UUID)
   - `remote_user_id` (TEXT NULL)
   - `current_streak` (INTEGER DEFAULT 0)
   - `longest_streak` (INTEGER DEFAULT 0)
   - `streak_freezes` (INTEGER DEFAULT 1)
   - `days_toward_next_freeze` (INTEGER DEFAULT 0) *(0..6; ao atingir 7 concede +1 freeze até máx. 2)*
   - `total_xp` (INTEGER DEFAULT 0)
   - `last_completed_local_date` (TEXT NULL) *(`YYYY-MM-DD`)*
   - `last_completed_at_utc` (TEXT NULL)
   - `updated_at` (TEXT)
   - `synced_at` (TEXT NULL)

2. **`lesson_completions`**
   - `id` (TEXT PK, UUID)
   - `trail_id` (TEXT NOT NULL)
   - `trail_category` (TEXT NOT NULL) *(`main_path` | `seasonal`)*
   - `lesson_id` (TEXT NOT NULL)
   - `completed_local_date` (TEXT NOT NULL)
   - `completed_at_utc` (TEXT NOT NULL)
   - `first_try_correct_count` (INTEGER) *(0..10)*
   - `xp_earned` (INTEGER)
   - `is_first_completion` (INTEGER) *(1 ou 0)*
   - `synced_at` (TEXT NULL)

3. **`streak_events`**
   - `id` (TEXT PK, UUID)
   - `event_date` (TEXT NOT NULL) *(`YYYY-MM-DD`)*
   - `event_type` (TEXT NOT NULL) *(`completed` | `freeze_used` | `streak_reset`)*
   - `source_trail_category` (TEXT NULL) *(`main_path` | `seasonal`)*
   - `created_at_utc` (TEXT NOT NULL)
   - `synced_at` (TEXT NULL)

4. **`user_settings`**
   - `key` (TEXT PK) — ex.: `reminder_enabled`, `reminder_time`, `font_scale`, `theme_mode`, `translation_id`, `onboarding_completed`.
   - `value` (TEXT)
   - `updated_at` (TEXT)

### 6.3 Estrutura de Pastas Sugerida
```text
BiblioLingo/
├── SPEC.md
├── apps/
│   └── mobile/                 # App Expo (React Native + TypeScript)
│       ├── app/                # Rotas (Expo Router)
│       │   ├── onboarding.tsx
│       │   ├── (tabs)/
│       │   │   ├── index.tsx   # Mapa Principal ("Quem é Jesus?" -> ...)
│       │   │   ├── seasonal.tsx # Trilhas Sazonais opcionais
│       │   │   └── profile.tsx # Perfil, ofensiva, XP e configurações
│       │   └── lesson/
│       │       ├── [id]/read.tsx
│       │       ├── [id]/quiz.tsx
│       │       └── [id]/complete.tsx
│       ├── src/
│       │   ├── db/             # Schema SQLite, migrations e repositórios
│       │   ├── domain/         # Regras puras (streakEngine, xpEngine, quizEngine)
│       │   ├── services/       # Notificações, carregador de trilhas
│       │   └── components/     # Mapa sinuoso, leitor confortável, quiz + sheet "Rever texto"
│       └── assets/
│           └── content/        # Bundles JSON aprovados das trilhas
├── content/
│   ├── bible/                  # Base local da BLIVRE (CC BY)
│   ├── plans/                  # Planos editoriais das trilhas (YAML/JSON)
│   └── generated/              # Trilhas geradas (draft -> approved)
└── tools/
    └── content-pipeline/       # CLI Node/TS com @google/genai + Zod
```

---

## 7. Roadmap de Desenvolvimento

### Fase 0 — Fundação & Pipeline de Conteúdo (Gemini)
- Inicializar estrutura do repositório (`apps/mobile` com Expo + `tools/content-pipeline`).
- Baixar e estruturar a base local da **Bíblia Livre (`BLIVRE`)** em JSON.
- Criar o CLI de geração de perguntas com **Google Gemini API (Free Tier)** + validação Zod (garantindo 10 perguntas `multiple_choice`/`true_false` por lição).
- Definir o plano editorial e gerar/revisar as 2 primeiras trilhas:
  - **Mapa Principal — Trilha 1:** *"Quem é Jesus?"* (iniciando no Evangelho de João);
  - **Trilha Sazonal 1 (Opcional):** 1 trilha sazonal de validação (ex.: Páscoa ou Advento).

### Fase 1 — MVP Core (Leitura, Quiz de 10 Perguntas e Ofensiva)
- Configurar SQLite local (`expo-sqlite`) + migrations.
- Implementar e testar unitariamente `streakEngine`, `xpEngine` e `quizEngine` (incluindo fila de repetição de erros sem vidas e contagem unificada de ofensiva entre mapa principal e sazonais).
- Construir as telas principais: Onboarding -> Mapa Principal + Aba Sazonais -> Leitura confortável (com progresso de rolagem e ajuste de fonte) -> Quiz de 10 perguntas (com botão "Rever texto") -> Tela de Conclusão (com nota cristocêntrica).

### Fase 2 — Retenção, Polimento e Notificações
- Implementar os **5 efeitos sonoros** (`expo-audio`) + chave para silenciar no Perfil.
- Definir em conjunto os melhores horários e estratégia das notificações locais (`expo-notifications`) + implementar supressão automática ao concluir a leitura do dia.
- Adicionar micro-animações (conclusão, ofensiva, barra de XP) e refinar modo escuro/acessibilidade.
- Testar em Android e iOS via Expo Go / build interno.

### Fase 3 — Pós-MVP (Evolução)
- **3A (Concluído):** Download dinâmico de novas trilhas (mapa principal multi-trilhas e sazonais) via manifesto `index.json` estático em `docs/content/` (GitHub Pages) + cache offline `cached_trails` no SQLite + verificação `min_app_version` + painel local privado de revisão editorial (`content/drafts/` separado de `content/generated/`).
- **3B (Concluído):** Identidade final (ícone adaptativo + splash + 17 ícones SVG autorais), toasts flutuantes deslizáveis, seção *Temporadas passadas*, pager horizontal fluido entre as 4 abas com barra superior fixa e builds instaláveis Android via EAS Build.
- **3C (Concluído):** Login opcional (E-mail/Senha + Google Sign-In nativo no Android) + sincronização bidirecional via Supabase com RLS, nome de perfil, avatar híbrido ultra-comprimido (iniciais + 8 ilustrações + opt-in Google + upload 160×160 JPEG), recuperação de senha, exclusão definitiva de conta (`delete-account` Edge Function), Política de Privacidade (`docs/privacidade/`) e sistema completo de **Amigos** (4ª aba, código único + link clicável `docs/convite/`, ofensiva em dupla até 5 parcerias, ranking semanal por constância, encorajamentos, lembrete gentil 1×/dia e feed de marcos).
- **3D (Concluído):**
  - **Calendário mensal de dias de leitura** (no Perfil e visível para amigos, com barras verdes contínuas para sequências/semanas completas e destaque azul-gelo para dias congelados).
  - **Modal central de Configurações** (*Ajustes* dentro de Conta e Backup) reunindo Aparência, Lembretes, Sons, Tamanho real do texto bíblico (`Literata`), Catálogo de trilhas, Usuários bloqueados e Exclusão de conta.
  - **Sistema de Medalhas e Conquistas:**
    - **Regra permanente de conquistas de ofensiva:** marcos iniciais (`7` e `30` dias), marca de **6 meses (`180` dias)**, uma conquista **a cada 100 dias** (`100, 200, 300...`) e uma conquista **a cada ano** (`365, 730...`). O horizonte inicial implementado vai até `1.000` dias, expansível no futuro mantendo a mesma regra.
    - **Conquistas de leitura, compreensão, trilhas dinâmicas e comunidade** (ex.: 1ª leitura, 10/10 na 1ª tentativa, 25 leituras, 7 dias em dupla e uma medalha automática para cada trilha concluída do catálogo).
    - **Recompensa:** cada nova medalha desbloqueada concede **+1 Congelamento de Ofensiva** caso o usuário tenha menos de 2 congelamentos.
- **Próximas evoluções (3E / Loja):** Push Notifications remotas para interações de amigos (FCM + Edge Function), publicação na Google Play Store (Beta Fechado / Produção), build iOS e estudo de licenciamento de traduções adicionais (ex.: NVI).

---

## 8. Riscos e Pontos de Atenção

| Risco | Impacto | Mitigação |
| :--- | :--- | :--- |
| **Alucinação / erro teológico nas perguntas geradas por IA** | Alto | Pré-geração em lote via Gemini + prompt restrito ao texto fornecido + revisão humana obrigatória (`review_status: approved`). |
| **Fadiga no quiz de 10 perguntas após leitura de 10–15 min** | Médio | Perguntas objetivas (mistura de múltipla escolha + V/F), explicações curtas, botão "Rever texto" acessível e UX fluida sem travas/vidas. |
| **Direitos autorais de tradução bíblica** | Alto | Usar `BLIVRE` (CC BY) com atribuição visível no MVP; perguntas baseadas em compreensão (sem preencher lacunas) prontas para futura adição da `NVI` licenciada. |
| **Bugs de fuso horário / virada de meia-noite na ofensiva** | Médio | Regras puras em data local `YYYY-MM-DD` com testes unitários cobrindo todos os casos de borda. |
| **Perda de progresso durante leitura mais longa (10–15 min)** | Médio | Persistir posição da leitura/estado da sessão caso o app vá para segundo plano. |
