import * as Schema from "effect/Schema"

export const GarmentId = Schema.String.pipe(Schema.brand("GarmentId"))
export type GarmentId = typeof GarmentId.Type

export const Garment = Schema.Struct({
  id: GarmentId,
  name: Schema.NonEmptyString,
})
export type Garment = typeof Garment.Type
