import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type {
  Garment,
  GarmentId,
  GarmentPhoto,
  PhotoId,
  StudioPhoto,
  StudioPhotoId,
} from "./Garment.ts"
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
    /** False when the garment already has a back, or there's no such garment. */
    readonly addBack: (id: GarmentId, back: GarmentPhoto) => Effect.Effect<boolean>
    readonly studioPhotoReady: (
      id: PhotoId,
      photo: { readonly id: StudioPhotoId; readonly madeWith: MadeWith },
    ) => Effect.Effect<void>
    readonly studioPhotoFailed: (id: PhotoId) => Effect.Effect<void>
    /**
     * Marks a photo's studio photo as pending. False when it already was, or
     * there's no such photo, so two requests never pay for the same one.
     */
    readonly claimStudioPhoto: (id: PhotoId) => Effect.Effect<boolean>
    /** Shows the studio photo, or goes back to the original. */
    readonly useStudioPhoto: (id: PhotoId, inUse: boolean) => Effect.Effect<void>
    /** Marks every pending studio photo as failed, for when the work was cut short. */
    readonly failPendingStudioPhotos: Effect.Effect<void>
  }
>()("@wardrobe/wardrobe/Garments") {
  static readonly layerMemory = Layer.sync(Garments, () => {
    let garments: ReadonlyArray<Garment> = []
    const change = (
      matches: (photo: GarmentPhoto) => boolean,
      studio: Partial<StudioPhoto>,
    ): Effect.Effect<boolean> =>
      Effect.sync(() => {
        let found = false
        const changed = (photo: GarmentPhoto): GarmentPhoto => {
          if (!matches(photo)) return photo
          found = true
          return { ...photo, studio: { ...photo.studio, ...studio } }
        }
        garments = garments.map((garment) => ({
          ...garment,
          front: changed(garment.front),
          back: garment.back && changed(garment.back),
        }))
        return found
      })
    const has = (id: PhotoId) => (photo: GarmentPhoto) => photo.id === id
    const isPending = (photo: GarmentPhoto) => photo.studio.status === "Pending"
    return Garments.of({
      list: Effect.sync(() => garments),
      add: (garment) => Effect.sync(() => void (garments = [garment, ...garments])),
      addBack: (id, back) =>
        Effect.sync(() => {
          const free = garments.some((garment) => garment.id === id && garment.back === null)
          if (free) {
            garments = garments.map((garment) =>
              garment.id === id ? { ...garment, back } : garment,
            )
          }
          return free
        }),
      studioPhotoReady: (id, photo) =>
        Effect.asVoid(change(has(id), { status: "Ready", id: photo.id, inUse: true })),
      studioPhotoFailed: (id) => Effect.asVoid(change(has(id), { status: "Failed" })),
      claimStudioPhoto: (id) =>
        change((photo) => has(id)(photo) && !isPending(photo), { status: "Pending" }),
      useStudioPhoto: (id, inUse) => Effect.asVoid(change(has(id), { inUse })),
      failPendingStudioPhotos: Effect.asVoid(change(isPending, { status: "Failed" })),
    })
  })
}
