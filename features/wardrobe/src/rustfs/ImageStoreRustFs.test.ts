import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"

import { ImageKey, ImageStore } from "../ImageStore.ts"
import { ImageStoreRustFs } from "./index.ts"

// Needs a running RustFS: `pnpm dev`, then `pnpm test:rustfs`.
it.live.skipIf(process.env.RUSTFS_URL === undefined)("stores and loads images", () =>
  Effect.gen(function* () {
    const images = yield* ImageStore
    const key = ImageKey.make("test/round-trip")
    const image = { contentType: "image/png", bytes: new Uint8Array([1, 2, 3]) } as const

    yield* images.put(key, image)
    const loaded = yield* images.get(key)
    assert.strictEqual(loaded.contentType, image.contentType)
    assert.deepStrictEqual([...loaded.bytes], [...image.bytes])

    const missing = yield* Effect.flip(images.get(ImageKey.make("test/missing")))
    assert.strictEqual(missing._tag, "ImageNotFound")
  }).pipe(Effect.provide(ImageStoreRustFs)),
)
