# 🤖 Kyro

Asistente personal **privado** en Telegram que corre en tu máquina local y piensa con IA local (Ollama + Whisper). Sin APIs de pago.

## Roadmap

| Fase | Estado | Qué hace |
|------|--------|----------|
| 1 · Esqueleto | ✅ | Bot de Telegram que responde a texto |
| 2 · Oído | ✅ | Transcribe notas de voz con Whisper local |
| 3 · Cerebro | ⏳ | Responde usando Ollama local |
| 4 · Acciones | ✅ | Controla el PC (volumen, energía, bloqueo, abrir apps/webs) y luz (simulada) vía JSON |

## Requisitos

- Node.js 20+ (probado en 22)
- Un bot creado con [@BotFather](https://t.me/BotFather) → necesitas su **token**
- _(Fase 2)_ `ffmpeg` ya incluido vía `ffmpeg-static` (no hay que instalar nada a mano)
- _(Fase 3)_ [Ollama](https://ollama.com) corriendo en `http://localhost:11434`

## Puesta en marcha

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar el token
cp .env.example .env   # en Windows PowerShell: copy .env.example .env
# edita .env y pega tu TELEGRAM_TOKEN

# 3. Arrancar en modo desarrollo (recarga al guardar)
npm run dev
```

Cuando veas `🤖 Kyro está en marcha`, escríbele por Telegram y te responderá.

## Estructura

```
src/
├── index.ts                # punto de entrada: arranca el bot
├── config/
│   └── env.ts              # carga y valida variables de entorno
├── bot/
│   └── bot.ts              # configuración del bot y handlers (texto + voz)
└── services/
    ├── voice.ts            # descarga la nota de voz de Telegram
    └── transcription.ts    # ffmpeg + Whisper local → texto
```

## Scripts

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Arranca con recarga automática (tsx watch) |
| `npm start` | Arranca una vez |
| `npm run typecheck` | Comprueba tipos sin compilar |
| `npm run build` | Compila a `dist/` |
