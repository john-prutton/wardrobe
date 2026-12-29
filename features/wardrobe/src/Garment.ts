import * as Schema from "effect/Schema"

export const GarmentId = Schema.String.pipe(Schema.brand("GarmentId"))
export type GarmentId = typeof GarmentId.Type

export const PhotoId = Schema.String.pipe(Schema.brand("PhotoId"))
export type PhotoId = typeof PhotoId.Type

export const StudioPhotoId = Schema.String.pipe(Schema.brand("StudioPhotoId"))
export type StudioPhotoId = typeof StudioPhotoId.Type

export const StudioPhoto = Schema.Struct({
  /** `None` means nobody asked for one. */
  status: Schema.Literals(["None", "Pending", "Ready", "Failed"]),
  /** The latest one made. A photo keeps it while a new one is pending or has failed. */
  id: Schema.NullOr(StudioPhotoId),
  /** Whether it's shown, rather than the original. */
  inUse: Schema.Boolean,
})
export type StudioPhoto = typeof StudioPhoto.Type

/** One side of a garment: the original, and the studio photo made from it. */
export const GarmentPhoto = Schema.Struct({
  id: PhotoId,
  studio: StudioPhoto,
})
export type GarmentPhoto = typeof GarmentPhoto.Type

export const Garment = Schema.Struct({
  id: GarmentId,
  name: Schema.NonEmptyString,
  front: GarmentPhoto,
  back: Schema.NullOr(GarmentPhoto),
})
export type Garment = typeof Garment.Type

/** What a new photo starts with: a studio photo on its way. */
export const pendingStudioPhoto: StudioPhoto = { status: "Pending", id: null, inUse: true }
