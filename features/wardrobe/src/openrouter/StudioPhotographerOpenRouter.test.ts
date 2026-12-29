import { assert, it } from "@effect/vitest"

import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Layer from "effect/Layer"

import sharp from "sharp"

import { StudioPhotographer } from "../StudioPhotographer.ts"
import { StudioPhotographerOpenRouter } from "./index.ts"

const model = "google/gemini-nano-banana-3"

interface SentRequest {
  readonly model: string
  readonly prompt: string
  readonly resolution?: string
  readonly input_references: ReadonlyArray<{ readonly image_url: { readonly url: string } }>
}

/** A photographer whose OpenRouter is faked, so tests are free and offline. */
const photographer = (respond: (body: SentRequest) => Response | Effect.Effect<Response>) =>
  StudioPhotographerOpenRouter({ model, resolution: "1K" }).pipe(
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) => {
          if (request.body._tag !== "Uint8Array") return Effect.die("expected a JSON body")
          const body = JSON.parse(new TextDecoder().decode(request.body.body)) as SentRequest
          const response = respond(body)
          return (response instanceof Response ? Effect.succeed(response) : response).pipe(
            Effect.map((response) => HttpClientResponse.fromWeb(request, response)),
          )
        }),
      ),
    ),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ OPENROUTER_API_KEY: "test" }))),
  )

const studioImage = () =>
  Response.json({
    created: 1,
    data: [{ b64_json: Buffer.from([7, 8, 9]).toString("base64"), media_type: "image/png" }],
  })

const sideways = Effect.promise(() =>
  sharp({ create: { width: 40, height: 20, channels: 3, background: "white" } })
    .withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "PRIVATE" } } })
    .jpeg()
    .toBuffer(),
).pipe(Effect.map((bytes) => ({ contentType: "image/jpeg", bytes }) as const))

it.effect("returns the studio photo and what made it", () =>
  Effect.gen(function* () {
    const studio = yield* StudioPhotographer
    const { image, madeWith } = yield* studio.shoot(yield* sideways)
    assert.strictEqual(image.contentType, "image/png")
    assert.deepStrictEqual([...image.bytes], [7, 8, 9])
    assert.strictEqual(madeWith.model, model)
    assert.match(madeWith.promptVersion, /^[0-9a-f]{8}$/)
  }).pipe(Effect.provide(photographer(studioImage))),
)

it.effect("sends the photo upright and without its metadata", () => {
  const requests: Array<SentRequest> = []
  return Effect.gen(function* () {
    const snapshot = yield* sideways
    assert.isTrue(snapshot.bytes.includes("PRIVATE"))
    yield* (yield* StudioPhotographer).shoot(snapshot)

    assert.strictEqual(requests.length, 1)
    const sent = requests[0]!
    assert.strictEqual(sent.model, model)
    assert.strictEqual(sent.resolution, "1K")
    const bytes = Buffer.from(sent.input_references[0]!.image_url.url.split(",")[1]!, "base64")
    const metadata = yield* Effect.promise(() => sharp(bytes).metadata())
    assert.deepStrictEqual([metadata.width, metadata.height], [20, 40])
    assert.isUndefined(metadata.exif)
    assert.isFalse(bytes.includes("PRIVATE"))
  }).pipe(
    Effect.provide(
      photographer((body) => {
        requests.push(body)
        return studioImage()
      }),
    ),
  )
})

it.effect("passes on why OpenRouter refused", () =>
  Effect.gen(function* () {
    const studio = yield* StudioPhotographer
    const error = yield* Effect.flip(studio.shoot(yield* sideways))
    assert.strictEqual(error._tag, "StudioPhotoFailed")
    assert.include(error.message, "Insufficient credits")
  }).pipe(
    Effect.provide(
      photographer(() =>
        Response.json({ error: { code: 402, message: "Insufficient credits" } }, { status: 402 }),
      ),
    ),
  ),
)

it.effect("fails without calling OpenRouter when the photo can't be read", () =>
  Effect.gen(function* () {
    const studio = yield* StudioPhotographer
    const error = yield* Effect.flip(
      studio.shoot({ contentType: "image/png", bytes: new Uint8Array([1, 2, 3]) }),
    )
    assert.strictEqual(error.message, "The photo couldn't be read.")
  }).pipe(Effect.provide(photographer(() => Effect.die("OpenRouter was called")))),
)

it.effect("sends one photo at a time", () => {
  let active = 0
  let most = 0
  return Effect.gen(function* () {
    const studio = yield* StudioPhotographer
    const snapshot = yield* sideways
    yield* Effect.all([studio.shoot(snapshot), studio.shoot(snapshot), studio.shoot(snapshot)], {
      concurrency: "unbounded",
    })
    assert.strictEqual(most, 1)
  }).pipe(
    Effect.provide(
      photographer(() =>
        Effect.gen(function* () {
          most = Math.max(most, ++active)
          yield* Effect.promise(() => new Promise((resolve) => setTimeout(resolve, 10)))
          active--
          return studioImage()
        }),
      ),
    ),
  )
})
