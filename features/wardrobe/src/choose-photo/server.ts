import * as Effect from "effect/Effect"

import type { PhotoId } from "../Garment.ts"
import { Garments } from "../Garments.ts"
import type { PhotoChoice } from "./contract.ts"

export const makeChoosePhoto = Effect.gen(function* () {
  const garments = yield* Garments
  return ({
    params: { id },
    payload: { photo },
  }: {
    readonly params: { readonly id: PhotoId }
    readonly payload: { readonly photo: PhotoChoice }
  }) => garments.useStudioPhoto(id, photo === "studio")
})
