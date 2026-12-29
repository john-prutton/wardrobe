import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as Schema from "effect/Schema"
import * as Command from "effect/ui/Command"
import * as Html from "effect/ui/html/Html"
import * as UiSchema from "effect/ui/UiSchema"

import { WardrobeApi } from "../contract.ts"
import { GarmentId } from "../Garment.ts"
import { GarmentsTag } from "../GarmentsTag.ts"

export const CreateStudioPhotoMessage = UiSchema.TaggedEnum({
  Clicked: {},
  Succeeded: {},
  Failed: {},
})

export class CreateStudioPhoto extends Command.Service<CreateStudioPhoto>()(
  "wardrobe/CreateStudioPhoto",
  {
    args: { garmentId: GarmentId },
    success: CreateStudioPhotoMessage,
    invalidates: () => [GarmentsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* HttpApiClient.make(WardrobeApi)
      return ({ garmentId }) =>
        client.wardrobe.createStudioPhoto({ params: { id: garmentId } }).pipe(
          Effect.match({
            onSuccess: () => CreateStudioPhotoMessage.Succeeded(),
            onFailure: () => CreateStudioPhotoMessage.Failed(),
          }),
        )
    }),
  )
}

export const CreateStudioPhotoButtonNoDeps = Html.component({
  name: "CreateStudioPhotoButton",
  props: Schema.Struct({ garmentId: GarmentId, label: Schema.String }),
  model: Schema.Struct({ failed: Schema.Boolean }),
  message: CreateStudioPhotoMessage,
}).make({
  init: () => ({ failed: false }),
  update: {
    Clicked: ($) =>
      $.evolve({ failed: false }).run(CreateStudioPhoto.make({ garmentId: $.props.garmentId })),
    Succeeded: ($) => $.model,
    Failed: ($) => $.evolve({ failed: true }),
  },
  view: (h, model) =>
    h.span(
      h.button
        .attrs({ type: "button" })
        .attr("disabled", h.isRunning(CreateStudioPhoto) ? "" : undefined)
        .on("click", CreateStudioPhotoMessage.Clicked())
        .children(h.props.label),
      model.failed && h.small.attr("role", "alert").children("That didn't work."),
    ),
})
