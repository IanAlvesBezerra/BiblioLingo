---
description: Diretrizes de fluxo Git (commit e push) e publicação de trilhas do BiblioLingo
---

# Fluxo de Commit e Push (Git)

- Quando houver alterações concluídas prontas para commit ou quando o usuário pedir para publicar/commitar, o próprio agente deve cuidar de `git add`, `git commit` e `git push` (sem apenas entregar os comandos para o usuário copiar, salvo se solicitado).
- Antes de executar o commit, quando o usuário ainda não tiver definido a mensagem exata, apresente brevemente os arquivos alterados e proponha uma mensagem no padrão Conventional Commits em português (`feat:`, `fix:`, `chore:`, `docs:`) pedindo confirmação rápida.
- Após a aprovação do usuário, execute `git add`, `git commit` e `git push` automaticamente e confirme o hash do commit publicado.
- Nunca inclua rascunhos não aprovados (`content/drafts/`) nos commits — apenas trilhas aprovadas em `content/generated/` e empacotadas em `docs/content/` e `apps/mobile/assets/content/`.
