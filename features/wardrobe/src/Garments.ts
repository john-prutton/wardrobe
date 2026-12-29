import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { Garment, GarmentId, StudioPhoto, StudioPhotoId } from "./Garment.ts"
import type { MadeWith } from "./StudioPhotographer.ts"

/**
 * The garments in the wardrobe. Slices depend on this service and never learn
 * how garments are stored; storage is a Layer chosen by the app.
 */
export class Garments extends Context.Service<
  Garments,
  {
    /** Every garment, newest first. */
    readonly list: Effect.Effect<ReadonlyArray<Garment>>
    readonly add: (garment: Garment) => Effect.Effect<void>
    readonly studioPhotoReady: (
      id: GarmentId,
      photo: { readonly id: StudioPhotoId; readonly madeWith: MadeWith },
    ) => Effect.Effect<void>
    readonly studioPhotoFailed: (id: GarmentId) => Effect.Effect<void>
    /**
     * Marks a garment's studio photo as pending. False when it already was, or
     * there's no such garment, so two requests never pay for the same photo.
     */
    readonly claimStudioPhoto: (id: GarmentId) => Effect.Effect<boolean>
    /** Shows the studio photo for a garment, or goes back to the original. */
    readonly useStudioPhoto: (id: GarmentId, inUse: boolean) => Effect.Effect<void>
    /** Marks every pending studio photo as failed, for when the work was cut short. */
    readonly failPendingStudioPhotos: Effect.Effect<void>
  }
>()("@wardrobe/wardrobe/Garments") {
  static readonly layerMemory = Layer.sync(Garments, () => {
    let garments: ReadonlyArray<Garment> = []
    const change = (
      matches: (garment: Garment) => boolean,
      studioPhoto: Partial<StudioPhoto>,
    ): Effect.Effect<boolean> =>
      Effect.sync(() => {
        const found = garments.some(matches)
        garments = garments.map((garment) =>
          matches(garment)
            ? { ...garment, studioPhoto: { ...garment.studioPhoto, ...studioPhoto } }
            : garment,
        )
        return found
      })
    const has = (id: GarmentId) => (garment: Garment) => garment.id === id
    const isPending = (garment: Garment) => garment.studioPhoto.status === "Pending"
    return Garments.of({
      list: Effect.sync(() => garments),
      add: (garment) => Effect.sync(() => void (garments = [garment, ...garments])),
      studioPhotoReady: (id, photo) =>
        Effect.asVoid(change(has(id), { status: "Ready", id: photo.id, inUse: true })),
      studioPhotoFailed: (id) => Effect.asVoid(change(has(id), { status: "Failed" })),
      claimStudioPhoto: (id) =>
        change((garment) => has(id)(garment) && !isPending(garment), { status: "Pending" }),
      useStudioPhoto: (id, inUse) => Effect.asVoid(change(has(id), { inUse })),
      failPendingStudioPhotos: Effect.asVoid(change(isPending, { status: "Failed" })),
    })
  })
}
