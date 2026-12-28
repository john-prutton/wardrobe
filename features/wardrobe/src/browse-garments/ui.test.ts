import { it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as Component from "effect/ui/Component"
import * as HtmlPlay from "effect/ui/html/testing/HtmlPlay"
import * as Locator from "effect/ui/testing/Locator"
import * as TestHost from "effect/ui/testing/TestHost"

import { type Garment, GarmentId } from "../Garment.ts"
import { BrowseGarments, BrowseGarmentsFailed, GarmentGridNoDeps } from "./ui.ts"

const grid = (result: Effect.Effect<ReadonlyArray<Garment>, BrowseGarmentsFailed>) =>
  GarmentGridNoDeps.pipe(Component.provide(BrowseGarments.toLayer(Effect.succeed(() => result))))

const showsText = (result: Parameters<typeof grid>[0], text: string) =>
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(grid(result), {})
    yield* play.expect(Locator.text(text)).toExist()
  }).pipe(Effect.provide(TestHost.layer()))

it.effect("shows each garment", () =>
  showsText(Effect.succeed([{ id: GarmentId.make("shirt"), name: "White shirt" }]), "White shirt"),
)
it.effect("says when the wardrobe is empty", () =>
  showsText(Effect.succeed([]), "Your wardrobe is empty."),
)
it.effect("says when loading fails", () =>
  showsText(Effect.fail(new BrowseGarmentsFailed()), "Couldn't load your clothes."),
)
