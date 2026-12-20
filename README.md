# BiblioLingo

Aplicativo mobile gamificado (React Native + Expo) focado em desenvolver o hábito diário de leitura da Bíblia, mostrando como **toda a Escritura aponta para Cristo**.

- Especificação completa: [SPEC.md](./SPEC.md)

## Estrutura do Repositório

```text
BiblioLingo/
├── SPEC.md                        # Especificação de produto e arquitetura
├── apps/mobile/                   # Aplicativo React Native + Expo (Fase 0/1)
├── content/
│   ├── bible/                     # Base local da Bíblia Livre (BLIVRE - CC BY)
│   ├── plans/                     # Planos editoriais das trilhas
│   └── generated/                 # Trilhas geradas com IA (draft -> approved)
└── tools/content-pipeline/        # CLI Node/TS para baixar BLIVRE e gerar quizzes via Gemini
```

## Pré-requisitos (Primeiro Projeto Mobile)

1. **Node.js LTS** (v20 ou v22) — https://nodejs.org/ ou `winget install OpenJS.NodeJS.LTS`
2. **Expo Go** instalado no seu celular (Android na Play Store ou iPhone na App Store)
3. **Chave gratuita do Google AI Studio** (para gerar perguntas no pipeline) — https://aistudio.google.com/apikey

## Como usar o Pipeline de Conteúdo (Gemini Free Tier)

```powershell
cd tools/content-pipeline
npm install

# 1) Baixar e estruturar a Bíblia Livre (BLIVRE - CC BY)
npm run fetch-blivre

# 2) Configurar sua chave gratuita do Gemini
Copy-Item .env.example .env
# Edite o .env e cole sua GEMINI_API_KEY

# 3) Gerar 10 perguntas por dia para a trilha inicial (pode testar só o dia 1 primeiro)
npm run generate -- quem-e-jesus-joao --day 1
# Ou a trilha inteira:
npm run generate -- quem-e-jesus-joao

# 4) Após revisar o arquivo em content/generated/<trilha>.json e mudar review_status para "approved":
npm run build-bundles
```

## Publicação Dinâmica de Novas Trilhas (GitHub Pages — R$ 0)

O comando `npm run build-bundles` gera automaticamente os JSONs aprovados e o manifesto `index.json` em **dois lugares**:
- `apps/mobile/assets/content/` (embutido no app para funcionar 100% offline na 1ª abertura);
- `docs/content/` (pronto para publicação estática gratuita via **GitHub Pages**).

### Como ativar em 3 passos:
1. Suba o repositório para o GitHub e ative **Settings → Pages → Source: Deploy from a branch → `main` / `/docs`**.
2. Sua URL do catálogo será `https://<seu-usuario>.github.io/BiblioLingo/content`.
3. Coloque essa URL em `apps/mobile/app.json` (`expo.extra.contentBaseUrl`) ou em `apps/mobile/.env` (`EXPO_PUBLIC_CONTENT_BASE_URL=...`).

A partir daí, toda vez que você aprovar uma nova trilha (ex.: *João 8–14* ou *Páscoa*), rodar `npm run build-bundles` e der `git push`, o app baixa somente o que mudou em segundo plano e salva no SQLite local para uso offline!

## Licença do Texto Bíblico (MVP)

Textos bíblicos da **Bíblia Livre (BLIVRE)**, Copyright © Diego Santos, Mario Sérgio e Marco Teles. Licença **Creative Commons Atribuição Brasil (CC BY)**.
