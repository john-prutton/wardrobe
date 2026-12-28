import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as Schema from "effect/Schema"

import { Garment } from "../Garment.ts"

export const browseGarments = HttpApiEndpoint.get("browseGarments", "/api/garments", {
  success: Schema.Array(Garment),
})
