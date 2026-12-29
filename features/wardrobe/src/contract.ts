import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"

import { addBack } from "./add-back/contract.ts"
import { browseGarments } from "./browse-garments/contract.ts"
import { choosePhoto } from "./choose-photo/contract.ts"
import { createStudioPhoto } from "./create-studio-photo/contract.ts"
import { uploadGarment } from "./upload-garment/contract.ts"
import { viewGarmentPhoto, viewStudioPhoto } from "./view-garment-photo/contract.ts"

export { Garment, GarmentId } from "./Garment.ts"

export class WardrobeApi extends HttpApi.make("wardrobe").add(
  HttpApiGroup.make("wardrobe").add(
    browseGarments,
    uploadGarment,
    addBack,
    viewGarmentPhoto,
    viewStudioPhoto,
    createStudioPhoto,
    choosePhoto,
  ),
) {}
