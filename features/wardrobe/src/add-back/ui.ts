import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as Schema from "effect/Schema"
import * as Command from "effect/ui/Command"
import * as Html from "effect/ui/html/Html"
import * as FileDrop from "effect/ui/kit/FileDrop"
import * as UiSchema from "effect/ui/UiSchema"

import { WardrobeApi } from "../contract.ts"
import { GarmentId } from "../Garment.ts"
import { GarmentsTag } from "../GarmentsTag.ts"
import { maxPhotoSize, PhotoContentType } from "../Photo.ts"
import { photoRejections } from "../photoRejections.ts"

const Photo = Schema.instanceOf(File)

export const AddBackMessage = UiSchema.TaggedEnum({
  Picked: { files: Schema.Array(Photo) },
  Rejected: { reason: FileDrop.FileDropRejectReason },
  Succeeded: {},
  Failed: {},
})

export class AddBack extends Command.Service<AddBack>()("wardrobe/AddBack", {
  args: { garmentId: GarmentId, photo: Photo },
  success: AddBackMessage,
  invalidates: () => [GarmentsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* HttpApiClient.make(WardrobeApi)
      return ({ garmentId, photo }) => {
        const payload = new FormData()
        payload.append("photo", photo)
        return client.wardrobe.addBack({ params: { id: garmentId }, payload }).pipe(
          Effect.match({
            onSuccess: () => AddBackMessage.Succeeded(),
            onFailure: () => AddBackMessage.Failed(),
          }),
        )
      }
    }),
  )
}

export const AddBackButtonNoDeps = Html.component({
  name: "AddBackButton",
  props: Schema.Struct({ garmentId: GarmentId, garmentName: Schema.String }),
  model: Schema.Struct({ problem: Schema.NullOr(Schema.String) }),
  message: AddBackMessage,
}).make({
  init: () => ({ problem: null }),
  update: {
    Picked: ($, { files }) =>
      $.evolve({ problem: null }).run(
        ...files.map((photo) => AddBack.make({ garmentId: $.props.garmentId, photo })),
      ),
    Rejected: ($, { reason }) => $.evolve({ problem: photoRejections[reason] }),
    Succeeded: ($) => $.model,
    Failed: ($) => $.evolve({ problem: "That didn't work." }),
  },
  view: (h, model) => {
    const adding = h.isRunning(AddBack)
    return FileDrop.FileDrop(h, {
      props: { accept: PhotoContentType.literals, maxSize: maxPhotoSize, disabled: adding },
      onEmit: {
        Picked: ({ files }) => AddBackMessage.Picked({ files }),
        Rejected: ({ reason }) => AddBackMessage.Rejected({ reason }),
      },
      view: (fileDrop) =>
        fileDrop
          .root(h.span.attrs({ role: "group", "aria-label": `Back of ${h.props.garmentName}` }))
          .children(
            fileDrop.trigger(h.button).children(adding ? "Adding back…" : "Add back"),
            model.problem !== null && h.small.attr("role", "alert").children(model.problem),
          ),
    })
  },
})
