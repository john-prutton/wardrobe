import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { Garment, GarmentId, StudioPhotoId, StudioPhotoState } from "./Garment.ts"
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
    /** Marks every pending studio photo as failed, for when the work was cut short. */
    readonly failPendingStudioPhotos: Effect.Effect<void>
  }
>()("@wardrobe/wardrobe/Garments") {
  static readonly layerMemory = Layer.sync(Garments, () => {
    let garments: ReadonlyArray<Garment> = []
    const setWhere = (matches: (garment: Garment) => boolean, studioPhoto: StudioPhotoState) =>
      Effect.sync(() => {
        garments = garments.map((garment) =>
          matches(garment) ? { ...garment, studioPhoto } : garment,
        )
      })
    return Garments.of({
      list: Effect.sync(() => garments),
      add: (garment) => Effect.sync(() => void (garments = [garment, ...garments])),
      studioPhotoReady: (id, photo) =>
        setWhere((garment) => garment.id === id, { _tag: "Ready", id: photo.id }),
      studioPhotoFailed: (id) => setWhere((garment) => garment.id === id, { _tag: "Failed" }),
      failPendingStudioPhotos: setWhere((garment) => garment.studioPhoto._tag === "Pending", {
        _tag: "Failed",
      }),
    })
  })
}
