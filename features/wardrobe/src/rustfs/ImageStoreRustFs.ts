import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as Schema from "effect/Schema"

import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"

import { ImageNotFound, ImageStore } from "../ImageStore.ts"
import { PhotoContentType } from "../Photo.ts"

class RustFsError extends Schema.TaggedError<RustFsError, { readonly brand: unique symbol }>()(
  "RustFsError",
  { message: Schema.String, cause: Schema.Defect() },
) {}

/** A refused connection to `localhost` is an AggregateError with no message, only a code. */
const describe = (cause: unknown) => {
  if (!(cause instanceof Error)) return String(cause)
  return cause.message || ("code" in cause ? String(cause.code) : cause.name)
}

const RustFsConfig = Config.all({
  url: Config.String("RUSTFS_URL"),
  accessKey: Config.Redacted("RUSTFS_ACCESS_KEY"),
  secretKey: Config.Redacted("RUSTFS_SECRET_KEY"),
  bucket: Config.String("RUSTFS_BUCKET").pipe(Config.withDefault("wardrobe")),
})

/** RustFS speaks the S3 API. The bucket is created the first time it's needed. */
export const ImageStoreRustFs = Layer.effect(
  ImageStore,
  Effect.gen(function* () {
    const { url, accessKey, secretKey, bucket } = yield* RustFsConfig

    const s3 = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new S3Client({
            endpoint: url,
            region: "us-east-1",
            forcePathStyle: true,
            credentials: {
              accessKeyId: Redacted.value(accessKey),
              secretAccessKey: Redacted.value(secretKey),
            },
          }),
      ),
      (client) => Effect.sync(() => client.destroy()),
    )

    const call = <A>(run: (signal: AbortSignal) => Promise<A>) =>
      Effect.tryPromise({
        try: run,
        catch: (cause) =>
          new RustFsError({
            message: `RustFS request to ${url} failed: ${describe(cause)}`,
            cause,
          }),
      })

    yield* call((abortSignal) =>
      s3.send(new HeadBucketCommand({ Bucket: bucket }), { abortSignal }),
    ).pipe(
      Effect.catchIf(
        (error) => error.cause instanceof NotFound,
        () =>
          call((abortSignal) =>
            s3.send(new CreateBucketCommand({ Bucket: bucket }), { abortSignal }),
          ),
      ),
    )

    return ImageStore.of({
      // Storage failures are defects, so S3 errors stay out of the service.
      put: Effect.fn("ImageStore.put")((key, image) =>
        call((abortSignal) =>
          s3.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: key,
              Body: image.bytes,
              ContentType: image.contentType,
            }),
            { abortSignal },
          ),
        ).pipe(Effect.orDie, Effect.asVoid),
      ),
      get: Effect.fn("ImageStore.get")(function* (key) {
        const { bytes, contentType } = yield* call(async (abortSignal) => {
          const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }), {
            abortSignal,
          })
          return {
            bytes: await object.Body!.transformToByteArray(),
            contentType: object.ContentType,
          }
        }).pipe(
          Effect.catch((error) =>
            error.cause instanceof NoSuchKey
              ? Effect.fail(new ImageNotFound({ key }))
              : Effect.die(error),
          ),
        )
        return {
          bytes,
          contentType: yield* Schema.decodeUnknownEffect(PhotoContentType)(contentType).pipe(
            Effect.orDie,
          ),
        }
      }),
    })
  }),
)
