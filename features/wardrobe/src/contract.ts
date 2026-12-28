import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"

import { browseGarments } from "./browse-garments/contract.ts"

export { Garment, GarmentId } from "./Garment.ts"

export class WardrobeApi extends HttpApi.make("wardrobe").add(
  HttpApiGroup.make("wardrobe").add(browseGarments),
) {}
