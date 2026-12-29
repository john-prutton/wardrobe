import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"

import { PhotoId } from "../Garment.ts"

/** Starts on a new studio photo, unless one is already being made. */
export const createStudioPhoto = HttpApiEndpoint.post(
  "createStudioPhoto",
  "/api/photos/:id/studio-photos",
  { params: { id: PhotoId }, success: HttpApiSchema.NoContent },
)
