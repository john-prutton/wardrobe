import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"

import type { Image } from "./ImageStore.ts"

/** What made a studio photo, so older ones can be found and redone after a change. */
export const MadeWith = Schema.Struct({
  model: Schema.String,
  promptVersion: Schema.String,
})
export type MadeWith = typeof MadeWith.Type

export interface StudioPhoto {
  readonly image: Image
  readonly madeWith: MadeWith
}

/** Worth trying again: the photographer was busy, out of credit or returned nothing usable. */
export class StudioPhotoFailed extends Schema.TaggedError<
  StudioPhotoFailed,
  { readonly brand: unique symbol }
>()("StudioPhotoFailed", { message: Schema.String, cause: Schema.optional(Schema.Defect()) }) {}

/**
 * Turns a snapshot of a garment into a professional-looking photo of it.
 * Which AI model does that is a Layer chosen by the app.
 */
export class StudioPhotographer extends Context.Service<
  StudioPhotographer,
  {
    readonly shoot: (snapshot: Image) => Effect.Effect<StudioPhoto, StudioPhotoFailed>
  }
>()("@wardrobe/wardrobe/StudioPhotographer") {
  /** Hands the snapshot straight back, for tests. */
  static readonly layerFake = Layer.succeed(StudioPhotographer, {
    shoot: (snapshot) =>
      Effect.succeed({ image: snapshot, madeWith: { model: "fake", promptVersion: "fake" } }),
  })
}
