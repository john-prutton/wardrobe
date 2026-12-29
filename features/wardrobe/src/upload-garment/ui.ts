import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as Schema from "effect/Schema"
import * as Command from "effect/ui/Command"
import * as Component from "effect/ui/Component"
import * as Html from "effect/ui/html/Html"
import * as FileDrop from "effect/ui/kit/FileDrop"
import * as UiSchema from "effect/ui/UiSchema"

import { WardrobeApi } from "../contract.ts"
import { GarmentsTag } from "../GarmentsTag.ts"
import { maxPhotoSize, PhotoContentType } from "../Photo.ts"

const Photo = Schema.instanceOf(File)

export const UploadGarmentMessage = UiSchema.TaggedEnum({
  PickedPhotos: { files: Schema.Array(Photo) },
  RejectedPhotos: { reason: FileDrop.FileDropRejectReason },
  SucceededUpload: { uploadId: Schema.Int },
  FailedUpload: { uploadId: Schema.Int },
})

/** A first guess at the garment's name, from "blue-shirt.jpg" to "blue-shirt". */
export const nameFromFile = (fileName: string) =>
  fileName.replace(/\.[^.]*$/, "").trim() || "Untitled"

export class UploadGarment extends Command.Service<UploadGarment>()("wardrobe/UploadGarment", {
  args: { uploadId: Schema.Int, photo: Photo },
  success: UploadGarmentMessage,
  mode: "concurrent",
  invalidates: () => [GarmentsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* HttpApiClient.make(WardrobeApi)
      return ({ uploadId, photo }) => {
        const payload = new FormData()
        payload.append("name", nameFromFile(photo.name))
        payload.append("photo", photo)
        return client.wardrobe.uploadGarment({ payload }).pipe(
          Effect.match({
            onSuccess: () => UploadGarmentMessage.SucceededUpload({ uploadId }),
            onFailure: () => UploadGarmentMessage.FailedUpload({ uploadId }),
          }),
        )
      }
    }),
  )
}

const rejections: Record<FileDrop.FileDropRejectReason, string> = {
  "too-many-files": "Add one photo at a time.",
  "invalid-type": "Photos need to be JPEG, PNG or WebP.",
  "file-too-large": "Photos can be up to 20 MB.",
}

export const GarmentUploaderNoDeps = Html.component({
  name: "GarmentUploader",
  model: Schema.Struct({
    nextId: Schema.Int,
    uploads: Schema.Array(
      Schema.Struct({ id: Schema.Int, fileName: Schema.String, failed: Schema.Boolean }),
    ),
    rejected: Schema.NullOr(FileDrop.FileDropRejectReason),
  }),
  message: UploadGarmentMessage,
}).make({
  init: () => ({ nextId: 0, uploads: [], rejected: null }),
  update: {
    PickedPhotos: ($, { files }) => {
      const added = files.map((photo, index) => ({ uploadId: $.model.nextId + index, photo }))
      return $.evolve({
        nextId: $.model.nextId + files.length,
        // Picking again clears earlier failures.
        uploads: [
          ...$.model.uploads.filter((upload) => !upload.failed),
          ...added.map(({ uploadId, photo }) => ({
            id: uploadId,
            fileName: photo.name,
            failed: false,
          })),
        ],
        rejected: null,
      }).run(...added.map((args) => UploadGarment.make(args)))
    },
    RejectedPhotos: ($, { reason }) => $.evolve({ rejected: reason }),
    SucceededUpload: ($, { uploadId }) =>
      $.evolve({ uploads: (uploads) => uploads.filter((upload) => upload.id !== uploadId) }),
    FailedUpload: ($, { uploadId }) =>
      $.evolve({
        uploads: (uploads) =>
          uploads.map((upload) => (upload.id === uploadId ? { ...upload, failed: true } : upload)),
      }),
  },
  view: (h, model) =>
    FileDrop.FileDrop(h, {
      props: { accept: PhotoContentType.literals, multiple: true, maxSize: maxPhotoSize },
      onEmit: {
        Picked: ({ files }) => UploadGarmentMessage.PickedPhotos({ files }),
        Rejected: ({ reason }) => UploadGarmentMessage.RejectedPhotos({ reason }),
      },
      view: (fileDrop) =>
        fileDrop
          .root(h.section.class("uploader").attr("aria-label", "Add clothes"))
          .children(
            h.p("Drop photos of your clothes here, or"),
            fileDrop.trigger(h.button).children("Choose photos"),
            model.rejected !== null &&
              h.p.attr("role", "alert").children(rejections[model.rejected]),
            h.ul
              .class("uploads")
              .children(
                model.uploads.map((upload) =>
                  upload.failed
                    ? h.li
                        .key(`${upload.id}`)
                        .attr("role", "alert")
                        .children(`Couldn't upload ${upload.fileName}.`)
                    : h.li.key(`${upload.id}`).children(`Uploading ${upload.fileName}…`),
                ),
              ),
          ),
    }),
})

export const GarmentUploader = GarmentUploaderNoDeps.pipe(Component.provide(UploadGarment.layer))
