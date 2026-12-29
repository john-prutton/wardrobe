import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import * as Component from "effect/ui/Component"
import * as HtmlLocator from "effect/ui/html/testing/HtmlLocator"
import * as HtmlPlay from "effect/ui/html/testing/HtmlPlay"
import * as Locator from "effect/ui/testing/Locator"
import * as TestHost from "effect/ui/testing/TestHost"

import { GarmentUploaderNoDeps, nameFromFile, UploadGarment, UploadGarmentMessage } from "./ui.ts"

const dropZone = HtmlLocator.role("region", { name: "Add clothes" })
const png = (name: string) => new File(["x"], name, { type: "image/png" })

it("names a garment after its file", () => {
  assert.strictEqual(nameFromFile("blue shirt.v2.jpg"), "blue shirt.v2")
  assert.strictEqual(nameFromFile(".png"), "Untitled")
})

// Uploads succeed, except for coat.png.
const Uploader = GarmentUploaderNoDeps.pipe(
  Component.provide(
    UploadGarment.toLayer(
      Effect.succeed(({ uploadId, photo }) =>
        Effect.sleep("1 second").pipe(
          Effect.as(
            photo.name === "coat.png"
              ? UploadGarmentMessage.FailedUpload({ uploadId })
              : UploadGarmentMessage.SucceededUpload({ uploadId }),
          ),
        ),
      ),
    ),
  ),
)

it.effect("uploads every dropped photo and keeps the ones that failed on screen", () =>
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(Uploader, {})
    yield* play.drop(dropZone, { files: [png("shirt.png"), png("coat.png")] })
    yield* play.expect(Locator.text("Uploading shirt.png…")).toExist()
    yield* play.expect(Locator.text("Uploading coat.png…")).toExist()

    yield* TestClock.adjust("1 second")
    yield* play.expect(Locator.text("Uploading shirt.png…")).toBeAbsent()
    yield* play.expect(Locator.text("Couldn't upload coat.png.")).toExist()
  }).pipe(Effect.provide(TestHost.layer())),
)

it.effect("explains why a file was turned away", () =>
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(Uploader, {})
    yield* play.drop(dropZone, {
      files: [new File(["x"], "notes.txt", { type: "text/plain" })],
    })
    yield* play.expect(Locator.text("Photos need to be JPEG, PNG or WebP.")).toExist()
  }).pipe(Effect.provide(TestHost.layer())),
)
