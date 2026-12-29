/// <reference types="effect/ui/html/HtmlServerViteDocument" />
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import * as HtmlServerHttp from "effect/ui/html/HtmlServerHttp"

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"

import { GarmentsPostgres } from "@wardrobe/wardrobe/postgres"
import { ImageStoreRustFs } from "@wardrobe/wardrobe/rustfs"
import { WardrobeRoutes } from "@wardrobe/wardrobe/server"

import { document } from "virtual:effect/ui/document"

import { App } from "./App.ts"
import { Database } from "./Database.ts"
import { AppRoute } from "./routes.ts"

const Api = WardrobeRoutes.pipe(
  Layer.provide([GarmentsPostgres, ImageStoreRustFs]),
  Layer.provide(Database),
  Layer.provide(NodeHttpServer.layerHttpServices),
)

const Pages = HtmlServerHttp.layerHttp(App, { routes: AppRoute, document }).pipe(
  Layer.provide(FetchHttpClient.layer),
)

export default Layer.mergeAll(Api, Pages)

export const prerender = []
