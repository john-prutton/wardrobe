import * as Schema from "effect/Schema"

export const GarmentId = Schema.String.pipe(Schema.brand("GarmentId"))
export type GarmentId = typeof GarmentId.Type

export const StudioPhotoId = Schema.String.pipe(Schema.brand("StudioPhotoId"))
export type StudioPhotoId = typeof StudioPhotoId.Type

export const StudioPhoto = Schema.Struct({
  /** `None` means nobody asked for one. */
  status: Schema.Literals(["None", "Pending", "Ready", "Failed"]),
  /** The latest one made. A garment keeps it while a new one is pending or has failed. */
  id: Schema.NullOr(StudioPhotoId),
  /** Whether it stands for the garment, rather than the original. */
  inUse: Schema.Boolean,
})
export type StudioPhoto = typeof StudioPhoto.Type

export const Garment = Schema.Struct({
  id: GarmentId,
  name: Schema.NonEmptyString,
  studioPhoto: StudioPhoto,
})
export type Garment = typeof Garment.Type

/** What a new garment starts with: a studio photo on its way. */
export const pendingStudioPhoto: StudioPhoto = { status: "Pending", id: null, inUse: true }
