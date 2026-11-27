# 🎬 ViaTube - Watch Party Sincronizado

O **ViaTube** é uma plataforma auto-hospedada (self-hosted) para assistir a vídeos sincronizados em tempo real com amigos e convidados. O vídeo fica hospedado no próprio servidor local e todos os controles (Play, Pause, Avançar/Voltar tempo e troca de vídeo) são refletidos instantaneamente para todos os espectadores na sala.

---

## ✨ Funcionalidades Principais

* 🔐 **Tela de Login Obrigatória:** Autenticação exclusiva com Google Sign-In.
* ▶️ **Suporte a Vídeos do YouTube:** Adicione links completos, encurtados (`youtu.be`), Shorts ou transmissões do YouTube com busca automática de título, thumbnail e autor, assistindo com player oficial em alta qualidade e sincronização perfeita em tempo real.
* ☁️ **Suporte a Links do Google Drive:** Adicione links compartilhados do Google Drive com detecção automática do título, streaming direto em tempo real (sem esperar download) ou opção de download para o servidor.
* 🧲 **Streaming de Torrent / Magnet Efêmero (Zero Disco):** Transmita vídeos direto de arquivos `.torrent` ou links `magnet:` em tempo real. O buffer fica 100% na memória RAM e nada é salvo no disco do servidor.
* 📡 **Transmissão ao Vivo de Aba / Tela (WebRTC):** Transmita diretamente a aba do seu **Disney+**, Netflix ou YouTube para todos os amigos na sala com áudio e vídeo em tempo real.
* 📋 **Criação e Gestão de Playlists:** Agrupe vídeos (YouTube, Google Drive, Torrents e arquivos locais) em playlists personalizadas. Toque a playlist inteira na sala com avanço automático sincronizado ao término de cada vídeo e controles dedicados de Próximo/Anterior.
* ⏯️ **Sincronização em Tempo Real (WebSockets):** Qualquer espectador que der play, pausa ou pular para outro ponto do vídeo sincroniza a reprodução para todos na sala.
* 📦 **Hospedagem Própria de Vídeo:** Vídeos armazenados localmente e transmitidos via streaming com suporte a **HTTP 206 Partial Content (Seek instantâneo)**.
* 📤 **Upload Direto pela Interface:** Envie novos vídeos (`.mp4`, `.webm`, `.mkv`, `.mov`) com barra de progresso em tempo real e drag & drop.
* 💬 **Chat em Tempo Real:** Converse com quem está assistindo, veja avisos automáticos de ações no player e lista de quem está online na sala com avatar.
* 🚪 **Salas Múltiplas e Independentes:** Crie ou entre em salas apenas compartilhando o link (ex: `http://localhost:8090/?room=cinema-com-amigos`).
* 🐳 **100% Dockerizado e Modular:** Backend e Frontend separados em microsserviços limpos orquestrados via `docker-compose`.

---

## 🏗️ Arquitetura do Projeto

```
ViaTube/
├── docker-compose.yml          # Orquestração dos serviços
├── server/                     # Backend Node.js
│   ├── Dockerfile
│   ├── package.json
│   ├── videos/                 # Volume persistente onde ficam os vídeos
│   └── src/
│       ├── config/             # Configurações e variáveis de ambiente
│       ├── controllers/        # Streaming (HTTP 206), Listagem e Upload
│       ├── middleware/         # Multer para upload de arquivos
│       ├── routes/             # Rotas REST (/api/videos)
│       ├── sockets/            # Gerenciador de salas, sincronia e chat
│       └── app.js              # Inicialização Express + Socket.IO
└── client/                     # Frontend Nginx + HTML5/CSS3/JS
    ├── Dockerfile
    ├── nginx.conf              # Reverse proxy para API e WebSockets
    ├── index.html              # Interface do usuário
    ├── css/style.css           # Tema escuro moderno e responsivo
    └── js/app.js               # Lógica de sincronização do player e chat
```

---

## 🚀 Como Iniciar com Docker

### 1. Configurar o Login com o Google

No arquivo `.env` na raiz do projeto:

```env
GOOGLE_CLIENT_ID=seu_client_id_do_google.apps.googleusercontent.com
JWT_SECRET=sua_chave_secreta_jwt
CLIENT_PORT=8090
```

> 💡 **Como obter o Google Client ID:**
> 1. Acesse o [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
> 2. Crie ou selecione um projeto e vá em **Credenciais** > **Criar Credenciais** > **ID do cliente OAuth**.
> 3. Em tipo de aplicativo, escolha **Aplicativo da Web**.
> 4. Em **Origens JavaScript autorizadas**, adicione: `http://localhost:8090` (ou seu domínio/IP).
> 5. Cole o **Client ID** gerado no arquivo `.env`.

### 2. Subir os containers

No diretório raiz do projeto, execute:

```bash
docker compose up --build -d
```

### 2. Acessar a aplicação

Abra seu navegador em:
👉 **[http://localhost:8090](http://localhost:8090)**

Para convidar amigos na mesma rede local (LAN ou VPN como Hamachi/Tailscale):
👉 **`http://<IP-DO-SEU-PC>:8090/?room=minha-sala`**

---

## 📂 Como Adicionar Vídeos

Você pode adicionar vídeos de cinco maneiras:

1. **Via Vídeo do YouTube:**
   - Na aba **Vídeos**, clique no botão **"+ YouTube"** (ou no modal na aba **"YouTube"**).
   - Cole o link do vídeo (`https://www.youtube.com/watch?v=...`, `https://youtu.be/...`, Shorts ou ID).
   - Clique em **Verificar** para carregar a capa (thumbnail), título e autor do canal.
   - Clique em **Transmitir na Sala**: o vídeo começa a tocar sincronizado para todos na sala com qualidade original.
2. **Via Torrent ou Link Magnet (Streaming Efêmero em RAM - Zero Disco):**
   - Na aba **Vídeos**, clique no botão **"+ Torrent"** (ou no modal na aba **"Torrent / Magnet"**).
   - Cole o link `magnet:?xt=...` ou envie o arquivo `.torrent`.
   - Clique em **Buscar** para visualizar o nome do filme/vídeo, tamanho e seeds conectados.
   - Clique em **Transmitir na Sala**: o vídeo começa a tocar na hora e **nenhum byte é salvo no disco do servidor**.
3. **Via Link do Google Drive:**
   - Na aba **Vídeos**, clique no botão **"+ Drive"** (ou no modal de adicionar vídeo na aba **"Link do Google Drive"**).
   - Cole o link compartilhado do seu arquivo no Google Drive (com permissão definida para *"Qualquer pessoa com o link"*).
   - O ViaTube detecta o título original automaticamente e permite escolher entre streaming direto ou download.
4. **Pela Interface Web (Upload Local):**
   - Clique no botão **"Enviar Vídeo"** no topo da tela.
   - Arraste seu arquivo `.mp4`, `.webm` ou `.mkv` e confirme o upload.
5. **Direto na Pasta (Hot-Drop):**
   - Basta colar qualquer arquivo de vídeo dentro de `server/videos/`.
   - Na interface, clique no botão de atualizar a lista de vídeos que ele já aparecerá disponível imediatamente!

---

## 🛠️ Comandos Úteis

```bash
# Ver logs dos containers em tempo real
docker compose logs -f

# Parar a aplicação
docker compose down

# Reiniciar após alterações
docker compose restart
```
