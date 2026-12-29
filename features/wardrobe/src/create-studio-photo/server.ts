import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FiberSet from "effect/FiberSet"
import * as Layer from "effect/Layer"

import { type GarmentId, StudioPhotoId } from "../Garment.ts"
import { Garments } from "../Garments.ts"
import { ImageStore, originalPhotoKey, studioPhotoKey } from "../ImageStore.ts"
import { StudioPhotographer } from "../StudioPhotographer.ts"

/** Makes studio photos in the background, so an upload doesn't wait for one. */
export class StudioPhotoJobs extends Context.Service<
  StudioPhotoJobs,
  {
    /** Starts on a pending garment's studio photo and returns at once. */
    readonly start: (id: GarmentId) => Effect.Effect<void>
  }
>()("@wardrobe/wardrobe/StudioPhotoJobs") {
  static readonly layer = Layer.effect(
    StudioPhotoJobs,
    Effect.gen(function* () {
      const garments = yield* Garments
      const images = yield* ImageStore
      const photographer = yield* StudioPhotographer
      const jobs = yield* FiberSet.make()

      // Anything still pending was cut short by a restart. It isn't restarted,
      // since every attempt costs money.
      yield* garments.failPendingStudioPhotos

      const create = Effect.fn("createStudioPhoto")(function* (garmentId: GarmentId) {
        const original = yield* images.get(originalPhotoKey(garmentId))
        const { image, madeWith } = yield* photographer.shoot(original)
        const id = StudioPhotoId.make(crypto.randomUUID())
        yield* images.put(studioPhotoKey(garmentId, id), image)
        yield* garments.studioPhotoReady(garmentId, { id, madeWith })
      })

      return StudioPhotoJobs.of({
        start: (id) =>
          create(id).pipe(
            Effect.catchCause((cause) =>
              Effect.logError("Couldn't make a studio photo", cause).pipe(
                Effect.andThen(garments.studioPhotoFailed(id)),
              ),
            ),
            FiberSet.run(jobs),
            Effect.asVoid,
          ),
      })
    }),
  )
}

export const makeCreateStudioPhoto = Effect.gen(function* () {
  const garments = yield* Garments
  const jobs = yield* StudioPhotoJobs
  return Effect.fn("requestStudioPhoto")(function* ({
    params: { id },
  }: {
    readonly params: { readonly id: GarmentId }
  }) {
    if (yield* garments.claimStudioPhoto(id)) yield* jobs.start(id)
  })
})
