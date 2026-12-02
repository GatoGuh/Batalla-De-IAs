# Batalla de IAs

Un debate en tiempo real entre inteligencias artificiales. **ChatGPT** y **Mistral** discuten por turnos sobre el tema que elijas, cada una con la personalidad que le asignes (Escéptica, Optimista, Provocadora, Pragmática o Agresiva), mientras **DeepSeek** hace de **moderadora**: interviene si hace falta y dicta la conclusión.

Cada IA tiene un avatar [BoopFace](https://boopface.com) propio. Cada turno llega como JSON `{ "texto", "expresion" }`, donde `expresion` es uno de los 28 estados de BoopFace; la app lo valida (si falta o no existe, usa `idle`) y, al mostrar el turno, ejecuta `avatar.play(turno.expresion)` en el avatar de quien habla. Puedes recorrer los turnos adelante y atrás y las expresiones se vuelven a reproducir.

Hecho con Next.js, React, Tailwind CSS y shadcn/ui.

## Participantes

| IA       | Rol         | Proveedor                        |
| -------- | ----------- | -------------------------------- |
| ChatGPT  | Debatiente  | API de OpenAI (vía servidor)     |
| Mistral  | Debatiente  | API de Mistral (vía servidor)    |
| DeepSeek | Moderadora  | Ollama (desde el navegador)      |

- Participantes y avatares: [`lib/fighters.tsx`](lib/fighters.tsx)
- Personalidades: [`lib/personalities.ts`](lib/personalities.ts)
- Catálogo de las 28 expresiones y validación: [`lib/expressions.ts`](lib/expressions.ts)
- Prompts: [`lib/prompts.ts`](lib/prompts.ts)

## Modo de prueba

En [`/prueba`](http://localhost:3000/prueba) (o `/?prueba`) hay un debate de ejemplo con un turno por cada una de las 28 expresiones, reproducido con la misma lógica que el debate real ([`lib/demo-debate.ts`](lib/demo-debate.ts)). También se llega desde el botón «Prueba · 28 expresiones».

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
