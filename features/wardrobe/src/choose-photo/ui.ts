import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as Schema from "effect/Schema"
import * as Command from "effect/ui/Command"
import * as Html from "effect/ui/html/Html"
import * as UiSchema from "effect/ui/UiSchema"

import { WardrobeApi } from "../contract.ts"
import { GarmentId } from "../Garment.ts"
import { GarmentsTag } from "../GarmentsTag.ts"
import { PhotoChoice } from "./contract.ts"

export const ChoosePhotoMessage = UiSchema.TaggedEnum({
  Clicked: {},
  Succeeded: {},
  Failed: {},
})

export class ChoosePhoto extends Command.Service<ChoosePhoto>()("wardrobe/ChoosePhoto", {
  args: { garmentId: GarmentId, photo: PhotoChoice },
  success: ChoosePhotoMessage,
  invalidates: () => [GarmentsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* HttpApiClient.make(WardrobeApi)
      return ({ garmentId, photo }) =>
        client.wardrobe.choosePhoto({ params: { id: garmentId }, payload: { photo } }).pipe(
          Effect.match({
            onSuccess: () => ChoosePhotoMessage.Succeeded(),
            onFailure: () => ChoosePhotoMessage.Failed(),
          }),
        )
    }),
  )
}

const labels: Record<PhotoChoice, string> = {
  original: "Use original",
  studio: "Use studio photo",
}

export const ChoosePhotoButtonNoDeps = Html.component({
  name: "ChoosePhotoButton",
  props: Schema.Struct({ garmentId: GarmentId, photo: PhotoChoice }),
  model: Schema.Struct({ failed: Schema.Boolean }),
  message: ChoosePhotoMessage,
}).make({
  init: () => ({ failed: false }),
  update: {
    Clicked: ($) => $.evolve({ failed: false }).run(ChoosePhoto.make($.props)),
    Succeeded: ($) => $.model,
    Failed: ($) => $.evolve({ failed: true }),
  },
  view: (h, model) =>
    h.span(
      h.button
        .attrs({ type: "button" })
        .attr("disabled", h.isRunning(ChoosePhoto) ? "" : undefined)
        .on("click", ChoosePhotoMessage.Clicked())
        .children(labels[h.props.photo]),
      model.failed && h.small.attr("role", "alert").children("That didn't work."),
    ),
})
