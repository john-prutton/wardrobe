import * as Config from "effect/Config"
import * as Layer from "effect/Layer"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { PgClient, PgMigrator } from "@effect/sql-pg"

import { migrations as wardrobeMigrations } from "@wardrobe/wardrobe/postgres"

/** The Postgres client, ready once every feature's migrations have run. */
export const Database = PgMigrator.layer({
  loader: PgMigrator.fromRecord({ ...wardrobeMigrations }),
}).pipe(
  Layer.provideMerge(PgClient.layerConfig({ url: Config.Redacted("DATABASE_URL") })),
  Layer.provide(NodeServices.layer),
)
