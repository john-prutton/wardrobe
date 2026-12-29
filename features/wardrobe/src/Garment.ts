import * as Schema from "effect/Schema"

export const GarmentId = Schema.String.pipe(Schema.brand("GarmentId"))
export type GarmentId = typeof GarmentId.Type

export const StudioPhotoId = Schema.String.pipe(Schema.brand("StudioPhotoId"))
export type StudioPhotoId = typeof StudioPhotoId.Type

/** How far along a garment's studio photo is. `None` means nobody asked for one. */
export const StudioPhotoState = Schema.Union([
  Schema.TaggedStruct("None", {}),
  Schema.TaggedStruct("Pending", {}),
  Schema.TaggedStruct("Ready", { id: StudioPhotoId }),
  Schema.TaggedStruct("Failed", {}),
])
export type StudioPhotoState = typeof StudioPhotoState.Type

export const Garment = Schema.Struct({
  id: GarmentId,
  name: Schema.NonEmptyString,
  studioPhoto: StudioPhotoState,
})
export type Garment = typeof Garment.Type
