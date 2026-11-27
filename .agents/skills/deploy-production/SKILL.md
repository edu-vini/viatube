---
name: deploy-production
description: >-
  Use esta skill para realizar o deploy completo no projeto ViaTube: sincroniza a branch production com a origin, comita todas as alterações do contexto de trabalho na branch homolog, realiza o merge da homolog na branch production e sobe a branch production para o GitHub via Personal Access Token (PAT).
---

# Deploy Production - ViaTube

Esta skill gerencia o fluxo contínuo de publicação do projeto **ViaTube**, garantindo integridade entre o ambiente de trabalho atual, a branch `homolog` e a branch `production`.

---

## O que a skill faz

1. **Autenticação Segura com PAT**: Lê o token do GitHub configurado em local seguro (`.secrets/github_token` ou `.env.deploy`) e garante o acesso autenticado ao repositório remoto (`https://github.com/edu-vini/viatube.git`).
2. **Sincronização de Production**: Sincroniza a branch local `production` com o estado mais recente do `origin/production`.
3. **Commit na branch Homolog**: Coleta todas as alterações de contexto não salvas no workspace, direciona-as para a branch `homolog`, cria o commit e atualiza o `origin/homolog`.
4. **Merge com a Production**: Realiza o merge da branch `homolog` na `production`.
5. **Publicação (Push)**: Sobe a branch `production` atualizada diretamente para o GitHub.

---

## Localização Segura das Credenciais (PAT)

Por segurança contra vazamentos acidentais em repositórios remotos, a PAT **nunca é versionada no Git**. Os seguintes arquivos locais são ignorados no `.gitignore`:

1. **`.secrets/github_token`**: Contém o token bruto.
2. **`.env.deploy`**: Contém a variável `GITHUB_PAT` e a URL do repositório.
3. **`.git/config`**: A URL do remote `origin` local é mantida com a autenticação configurada.

> [!IMPORTANT]
> O `.gitignore` do projeto está configurado para ignorar `.secrets/`, `.env.deploy`, `*.token` e `.env`. Nunca remova essas regras do `.gitignore`.

---

## Procedimento de Execução do Deploy

Ao ser acionada, a IA deve executar a seguinte sequência de passos:

### 1. Garantir Autenticação com a PAT
Verificar se o remote `origin` está com a PAT configurada:
```bash
# Ler o token de .secrets/github_token ou .env.deploy
TOKEN=$(cat .secrets/github_token 2>/dev/null || grep -E '^GITHUB_PAT=' .env.deploy | cut -d'=' -f2)
git remote set-url origin "https://${TOKEN}@github.com/edu-vini/viatube.git"
```

### 2. Verificar Estado Inicial e Repositório
- Verificar se já existem commits (`git rev-parse --verify HEAD`).
- Se for repositório vazio (sem commits anteriores):
  ```bash
  git checkout -B homolog
  git add -A
  git commit -m "<mensagem do commit>"
  git push -u origin homolog
  git checkout -B production
  git push -u origin production
  ```
  *(Se for o caso acima, o fluxo inicial é concluído com sucesso).*

### 3. Preservar Alterações de Contexto Temporariamente
Se houver alterações pendentes no workspace:
```bash
git stash push --include-untracked -m "temp-context-stash"
```

### 4. Sincronizar a branch `production`
```bash
git fetch origin

# Se production remota existir, sincronizar
git checkout production 2>/dev/null || git checkout -b production origin/production
git pull origin production || true
```

### 5. Preparar e Comitar na branch `homolog`
```bash
# Alternar para a homolog
git checkout homolog 2>/dev/null || git checkout -b homolog origin/homolog 2>/dev/null || git checkout -b homolog

# Restaurar as alterações de contexto se houve stash
git stash pop || true

# Adicionar todos os arquivos do contexto (respeitando .gitignore)
git add -A

# Comitar as alterações
git commit -m "<mensagem informada pelo usuario ou padrao>"

# Subir a branch homolog
git push -u origin homolog
```

### 6. Realizar o Merge na branch `production`
```bash
git checkout production
git merge homolog -m "chore(deploy): merge homolog into production"
```

### 7. Subir a branch `production` para o GitHub
```bash
git push -u origin production
```

---

## Tratamento de Cenários Especiais

- **Conflitos de Merge**: Se ocorrer algum conflito durante `git merge homolog`, a IA deve analisar os conflitos, solicitar orientação se houver dúvida ou resolvê-los de forma consistente, concluir com `git commit` e dar o push final.
- **Arquivos Protegidos**: Arquivos sensíveis (`.env`, `.env.deploy`, `.secrets/`) e arquivos de mídia em `server/videos/*` são protegidos pelo `.gitignore` e nunca serão comitados ou enviados ao repositório.
