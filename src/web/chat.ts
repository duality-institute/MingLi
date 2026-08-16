export interface ChatTurnInput {
  message: string
  sessionId?: string
  /** `provider/model` identifier. Already allow-listed against `opencode models`
   *  by the caller; omitted means the mingli agent's configured default. */
  model?: string
}

interface OpenCodeEvent {
  type?: string
  sessionID?: string
  part?: { text?: string }
  error?: unknown
}

const encoder = new TextEncoder()
const chatTimeoutMs = Number(Bun.env.MINGLI_CHAT_TIMEOUT_MS ?? 10 * 60_000)

export function runMingliChat(input: ChatTurnInput): Response {
  const command = ["opencode", "run", "--agent", "mingli", "--format", "json"]
  if (input.sessionId) command.push("--session", input.sessionId)
  if (input.model) command.push("--model", input.model)

  const process = Bun.spawn(command, {
    cwd: new URL("../../", import.meta.url).pathname,
    stdin: new Blob([input.message]),
    stdout: "pipe",
    stderr: "pipe",
    env: processEnv(),
  })
  const stderr = new Response(process.stderr).text()
  const timeout = setTimeout(() => process.kill(), chatTimeoutMs)

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sessionId = input.sessionId ?? ""
      let text = ""
      let emittedError = ""

      try {
        const reader = process.stdout.getReader()
        const decoder = new TextDecoder()
        let buffered = ""

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffered += decoder.decode(value, { stream: true })
          const lines = buffered.split("\n")
          buffered = lines.pop() ?? ""
          for (const line of lines) {
            const event = parseEvent(line)
            if (!event) continue
            if (event.sessionID) sessionId = event.sessionID
            if (event.type === "text" && event.part?.text) {
              text += event.part.text
              send(controller, { type: "text", text: event.part.text, sessionId })
            } else if (event.type === "error") {
              emittedError = errorMessage(event.error)
            }
          }
        }
        const finalEvent = parseEvent(buffered)
        if (finalEvent) {
          if (finalEvent.sessionID) sessionId = finalEvent.sessionID
          if (finalEvent.type === "text" && finalEvent.part?.text) {
            text += finalEvent.part.text
            send(controller, { type: "text", text: finalEvent.part.text, sessionId })
          } else if (finalEvent.type === "error") {
            emittedError = errorMessage(finalEvent.error)
          }
        }

        const exitCode = await process.exited
        if (emittedError) throw new Error(emittedError)
        if (exitCode !== 0) {
          const detail = await stderr
          throw new Error(detail.trim() || `OpenCode exited with status ${exitCode}.`)
        }
        if (!text.trim()) throw new Error("OpenCode returned no response text.")
        send(controller, { type: "done", sessionId })
      } catch (error) {
        send(controller, { type: "error", detail: error instanceof Error ? error.message : String(error) })
      } finally {
        clearTimeout(timeout)
        controller.close()
      }
    },
    cancel() {
      clearTimeout(timeout)
      process.kill()
    },
  })

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  })
}

function parseEvent(line: string): OpenCodeEvent | undefined {
  if (!line.trim()) return undefined
  try {
    return JSON.parse(line) as OpenCodeEvent
  } catch {
    return undefined
  }
}

function send(controller: ReadableStreamDefaultController<Uint8Array>, value: unknown): void {
  controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`))
}

function errorMessage(error: unknown): string {
  if (typeof error === "string") return error
  if (typeof error === "object" && error !== null) {
    const data = (error as { data?: { message?: unknown } }).data
    if (typeof data?.message === "string") return data.message
  }
  return "OpenCode could not complete this response."
}

function processEnv(): Record<string, string> {
  return Object.fromEntries(Object.entries(Bun.env).filter((entry): entry is [string, string] => entry[1] !== undefined))
}
