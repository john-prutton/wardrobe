import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"

import { GarmentId } from "../Garment.ts"

/** Which photo stands for the garment. The other one is kept. */
export const PhotoChoice = Schema.Literals(["original", "studio"])
export type PhotoChoice = typeof PhotoChoice.Type

export const choosePhoto = HttpApiEndpoint.put("choosePhoto", "/api/garments/:id/chosen-photo", {
  params: { id: GarmentId },
  payload: Schema.Struct({ photo: PhotoChoice }),
  success: HttpApiSchema.NoContent,
})
