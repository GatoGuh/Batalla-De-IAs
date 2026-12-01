# Batalla de IAs

Un debate en tiempo real entre inteligencias artificiales. **DeepSeek** y **ChatGPT** discuten por turnos sobre el tema que elijas, mientras **Mistral** hace de mediador: observa, interviene si hace falta y decide el ganador.

Hecho con Next.js, React, Tailwind CSS y shadcn/ui.

## Participantes

| IA       | Rol      | Proveedor                 |
| -------- | -------- | ------------------------- |
| DeepSeek | Debate   | Ollama (local)            |
| ChatGPT  | Debate   | API de OpenAI             |
| Mistral  | Mediador | API de Mistral            |

Los participantes se configuran en [`lib/fighters.tsx`](lib/fighters.tsx) y la personalidad de cada uno en `lib/*-personality.ts`.

## Requisitos

- Node.js 20 o superior
- [Ollama](https://ollama.com) con el modelo de DeepSeek descargado:
  ```bash
  ollama pull deepseek-r1:8b
  ```
- Una clave de API de [OpenAI](https://platform.openai.com/api-keys)
- Una clave de API de [Mistral](https://console.mistral.ai/api-keys)

## Instalación

```bash
git clone https://github.com/GatoGuh/Batalla-De-IAs.git
cd Batalla-De-IAs
npm install
```

Copia el archivo de ejemplo de variables de entorno y rellena tus claves:

```bash
cp .env.example .env.local
```

| Variable          | Descripción                    | Por defecto              |
| ----------------- | ------------------------------ | ------------------------ |
| `OPENAI_API_KEY`  | Clave de OpenAI (obligatoria)  | —                        |
| `OPENAI_MODEL`    | Modelo de ChatGPT              | `gpt-4o-mini`            |
| `MISTRAL_API_KEY` | Clave de Mistral (obligatoria) | —                        |
| `MISTRAL_MODEL`   | Modelo de Mistral              | `mistral-small-latest`   |
| `NEXT_PUBLIC_OLLAMA_URL`   | Dirección de Ollama (la usa el navegador) | `http://localhost:11434` |
| `NEXT_PUBLIC_OLLAMA_MODEL` | Modelo de DeepSeek en Ollama   | `deepseek-r1:8b`         |

> DeepSeek se llama **desde el navegador** directamente a Ollama. Si usas la app desplegada (p. ej. en Vercel), arranca Ollama con `OLLAMA_ORIGINS` incluyendo el dominio de tu web.

## Uso

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000), escribe un tema y deja que empiece la batalla.

## Scripts

- `npm run dev`: servidor de desarrollo
- `npm run build`: compilación para producción
- `npm run start`: servidor de producción
- `npm run lint`: ESLint
- `npm run typecheck`: comprobación de tipos con TypeScript
- `npm run format`: formatea el código con Prettier
