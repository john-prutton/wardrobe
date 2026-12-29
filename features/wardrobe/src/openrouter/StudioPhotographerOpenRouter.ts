import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Base64 from "effect/encoding/Base64"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"
import * as Semaphore from "effect/Semaphore"

import { OpenRouterClient } from "@effect/ai-openrouter"

import sharp from "sharp"

import { PhotoContentType } from "../Photo.ts"
import { StudioPhotoFailed, StudioPhotographer } from "../StudioPhotographer.ts"
import { studioPrompt, studioPromptVersion } from "./studioPrompt.ts"

/** Turns the photo upright and shrinks it. Re-encoding also drops metadata such as GPS location. */
const prepare = (bytes: Uint8Array) =>
  Effect.tryPromise({
    try: () =>
      sharp(bytes)
        .rotate()
        .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 92 })
        .toBuffer(),
    catch: (cause) => new StudioPhotoFailed({ message: "The photo couldn't be read.", cause }),
  })

/** OpenRouter's own explanation when there is one, such as "Insufficient credits". */
const describe = (error: unknown): string => {
  if (Predicate.hasProperty(error, "cause") && Predicate.hasProperty(error.cause, "error")) {
    const reason = error.cause.error
    if (Predicate.hasProperty(reason, "message")) return String(reason.message)
  }
  return error instanceof Error && error.message !== "" ? error.message : String(error)
}

/**
 * Takes studio photos with an image model on OpenRouter. It uses the Images
 * API rather than LanguageModel, which not every image model supports.
 */
export const StudioPhotographerOpenRouter = (options: {
  readonly model: string
  /** Affects the price. Not every model accepts it. */
  readonly resolution?: "1K" | "2K" | "4K"
}) =>
  Layer.effect(
    StudioPhotographer,
    Effect.gen(function* () {
      const { client } = yield* OpenRouterClient.OpenRouterClient
      // OpenRouter turns away parallel requests when the balance is low.
      const oneAtATime = yield* Semaphore.make(1)

      const request = Effect.fnUntraced(function* (photo: Uint8Array) {
        const response = yield* client
          .createImages({
            payload: {
              model: options.model,
              prompt: studioPrompt,
              input_references: [
                {
                  type: "image_url",
                  image_url: { url: `data:image/jpeg;base64,${Base64.encode(photo)}` },
                },
              ],
              aspect_ratio: "3:4",
              ...(options.resolution !== undefined && { resolution: options.resolution }),
            },
          })
          .pipe(Effect.timeout("4 minutes"))

        const image = response.data[0]
        if (image === undefined) {
          return yield* new StudioPhotoFailed({ message: "No image came back." })
        }
        return {
          contentType: yield* Schema.decodeUnknownEffect(PhotoContentType)(image.media_type),
          bytes: yield* Effect.fromResult(Base64.decode(image.b64_json)),
        }
      })

      return StudioPhotographer.of({
        shoot: Effect.fn("StudioPhotographer.shoot")(function* (snapshot) {
          const photo = yield* prepare(snapshot.bytes)
          const image = yield* oneAtATime.withPermit(request(photo)).pipe(
            Effect.mapError((error) =>
              error._tag === "StudioPhotoFailed"
                ? error
                : new StudioPhotoFailed({
                    message: `OpenRouter request failed: ${describe(error)}`,
                    cause: error,
                  }),
            ),
          )
          return {
            image,
            madeWith: { model: options.model, promptVersion: studioPromptVersion },
          }
        }),
      })
    }),
  ).pipe(
    Layer.provide(OpenRouterClient.layerConfig({ apiKey: Config.Redacted("OPENROUTER_API_KEY") })),
  )
