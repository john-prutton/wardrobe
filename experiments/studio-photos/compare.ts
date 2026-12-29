/**
 * Runs every photo in `photos/` through each model and writes a side-by-side
 * page to `results/`. Each new image costs a few cents.
 */
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Base64 from "effect/encoding/Base64"
import * as FileSystem from "effect/FileSystem"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"
import * as Semaphore from "effect/Semaphore"

import { OpenRouterClient } from "@effect/ai-openrouter"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as NodeServices from "@effect/platform-node/NodeServices"

import { createHash } from "node:crypto"

import sharp from "sharp"

const models = [
  {
    name: "Nano Banana 3",
    slug: "nano-banana-3",
    id: "google/gemini-nano-banana-3",
    options: { resolution: "1K" },
  },
  {
    name: "GPT Image 2.6",
    slug: "gpt-image-2.6",
    id: "openai/gpt-image-2.6-sunburst",
    options: { quality: "high" },
  },
] as const
type Model = (typeof models)[number]

class ExperimentError extends Schema.TaggedError<
  ExperimentError,
  { readonly brand: unique symbol }
>()("ExperimentError", { message: Schema.String }) {}

/** Turns the photo upright and shrinks it. Re-encoding also drops metadata such as GPS location. */
const preparePhoto = (file: string) =>
  Effect.tryPromise({
    try: () =>
      sharp(file)
        .rotate()
        .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 92 })
        .toBuffer(),
    catch: (cause) => new ExperimentError({ message: `Couldn't read ${file}: ${String(cause)}` }),
  })

const restyle = Effect.fnUntraced(function* (model: Model, prompt: string, photo: Uint8Array) {
  const { client } = yield* OpenRouterClient.OpenRouterClient
  // The Images API, because GPT Image isn't available through chat (LanguageModel).
  const response = yield* client
    .createImages({
      payload: {
        model: model.id,
        prompt,
        input_references: [
          {
            type: "image_url",
            image_url: { url: `data:image/jpeg;base64,${Base64.encode(photo)}` },
          },
        ],
        aspect_ratio: "3:4",
        ...model.options,
      },
    })
    .pipe(Effect.timeout("4 minutes"))

  const image = response.data[0]
  if (image === undefined) return yield* new ExperimentError({ message: "No image came back." })
  return {
    bytes: yield* Effect.fromResult(Base64.decode(image.b64_json)),
    extension: image.media_type?.split("/")[1] ?? "png",
    cost: response.usage?.cost ?? undefined,
  }
})

/** OpenRouter's own explanation when there is one, such as "Insufficient credits". */
const describe = (error: Effect.Error<ReturnType<typeof restyle>> | PlatformError.PlatformError) =>
  "cause" in error && Predicate.hasProperty(error.cause, "error")
    ? JSON.stringify(error.cause.error)
    : "message" in error
      ? error.message
      : error._tag

interface Result {
  readonly file: string | undefined
  readonly note: string
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`)

const figure = (caption: string, { file, note }: Result) => `<figure>
  ${file === undefined ? `<p class="failed">${escapeHtml(note)}</p>` : `<a href="${encodeURIComponent(file)}"><img src="${encodeURIComponent(file)}" alt=""></a>`}
  <figcaption>${escapeHtml(caption)}${file === undefined ? "" : ` <small>${escapeHtml(note)}</small>`}</figcaption>
</figure>`

const page = (
  prompt: string,
  rows: ReadonlyArray<{ name: string; original: string; results: ReadonlyArray<Result> }>,
) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Studio photo comparison</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 2rem; color: #222; background: #fff }
  section { display: grid; grid-template-columns: repeat(${models.length + 1}, 1fr); gap: 1rem }
  figure { margin: 0 }
  img { width: 100%; height: 70vh; object-fit: contain; background: #f3f3f3 }
  small { color: #666 }
  .failed { color: #a00; overflow-wrap: anywhere }
  pre { white-space: pre-wrap }
</style>
<h1>Studio photo comparison</h1>
<p>Check the logo, pattern, colour, buttons and cut against the original. Click a photo for full size.</p>
${rows
  .map(
    ({ name, original, results }) => `<h2>${escapeHtml(name)}</h2>
<section>
${figure("Original", { file: original, note: "" })}
${results.map((result, index) => figure(models[index]!.name, result)).join("\n")}
</section>`,
  )
  .join("\n")}
<details><summary>Prompt</summary><pre>${escapeHtml(prompt)}</pre></details>
</html>
`

const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const here = import.meta.dirname

  const photosDir = path.join(here, "photos")
  yield* fs.makeDirectory(photosDir, { recursive: true })
  const photos = (yield* fs.readDirectory(photosDir))
    .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
    .sort()
  if (photos.length === 0) {
    return yield* new ExperimentError({
      message: `Put some JPEG, PNG or WebP photos in ${photosDir} first.`,
    })
  }

  const prompt = yield* fs.readFileString(path.join(here, "prompt.txt"))
  // One folder per prompt, so rerunning only pays for images that are still missing.
  const version = createHash("sha256").update(prompt).digest("hex").slice(0, 8)
  const outDir = path.join(here, "results", version)
  yield* fs.makeDirectory(outDir, { recursive: true })
  yield* Console.log(`${photos.length} photos × ${models.length} models`)

  // OpenRouter limits how much can be in flight on a small balance.
  const requests = yield* Semaphore.make(2)
  const existing = yield* fs.readDirectory(outDir)
  let total = 0
  let failures = 0
  const rows = yield* Effect.forEach(
    photos,
    Effect.fnUntraced(function* (name) {
      const prefix = path.parse(name).name
      const photo = yield* preparePhoto(path.join(photosDir, name))
      const original = `${prefix}-original.jpg`
      yield* fs.writeFile(path.join(outDir, original), photo)

      const results = yield* Effect.forEach(
        models,
        (model) =>
          Effect.gen(function* () {
            const done = existing.find((file) => file.startsWith(`${prefix}-${model.slug}.`))
            if (done !== undefined) return { file: done, note: "from an earlier run" }
            const [duration, { bytes, extension, cost }] = yield* requests.withPermit(
              Effect.timed(restyle(model, prompt, photo)),
            )
            const file = `${prefix}-${model.slug}.${extension}`
            yield* fs.writeFile(path.join(outDir, file), bytes)
            total += cost ?? 0
            const price = cost === undefined ? "cost unknown" : `$${cost.toFixed(3)}`
            const note = `${Math.round(Duration.toSeconds(duration))}s, ${price}`
            yield* Console.log(`✓ ${name}: ${model.name} (${note})`)
            return { file, note }
          }).pipe(
            // One failure shouldn't lose the images already paid for.
            Effect.catch((error) => {
              failures++
              return Console.error(`✗ ${name}: ${model.name}: ${describe(error)}`).pipe(
                Effect.as({ file: undefined, note: describe(error) }),
              )
            }),
          ),
        { concurrency: "unbounded" },
      )
      return { name, original, results }
    }),
    { concurrency: "unbounded" },
  )

  const report = path.join(outDir, "index.html")
  yield* fs.writeFileString(report, page(prompt, rows))
  yield* Console.log(`\nReported cost: $${total.toFixed(2)}, failures: ${failures}\nOpen ${report}`)
})

const OpenRouter = OpenRouterClient.layerConfig({
  apiKey: Config.Redacted("OPENROUTER_API_KEY"),
}).pipe(Layer.provide(FetchHttpClient.layer))

program.pipe(Effect.provide([OpenRouter, NodeServices.layer]), NodeRuntime.runMain)
