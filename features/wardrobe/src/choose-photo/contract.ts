import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"

import { PhotoId } from "../Garment.ts"

/** Which version of a photo is shown. The other one is kept. */
export const PhotoChoice = Schema.Literals(["original", "studio"])
export type PhotoChoice = typeof PhotoChoice.Type

export const choosePhoto = HttpApiEndpoint.put("choosePhoto", "/api/photos/:id/chosen-photo", {
  params: { id: PhotoId },
  payload: Schema.Struct({ photo: PhotoChoice }),
  success: HttpApiSchema.NoContent,
})
