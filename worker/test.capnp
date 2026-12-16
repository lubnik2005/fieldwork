using Workerd = import "/workerd/workerd.capnp";

# Test in a local workerd process without opening a network socket.
const config :Workerd.Config = (
  extensions = [(modules = [
    (name = "miniflare:shared", esModule = embed "../node_modules/miniflare/dist/src/workers/shared/index.worker.js"),
    (name = "miniflare:zod", esModule = embed "../node_modules/miniflare/dist/src/workers/shared/zod.worker.js")
  ])],
  services = [
    (name = "d1entry", worker = (
      compatibilityDate = "2025-06-01",
      modules = [(name = "entry.js", esModule = embed "../node_modules/miniflare/dist/src/workers/d1/entry.worker.js")],
      bindings = [
        (name = "MINIFLARE_NAMESPACE", text = "fieldwork-test"),
        (name = "MINIFLARE_OBJECT", durableObjectNamespace = (className = "D1DatabaseObject", serviceName = "d1db"))
      ]
    )),
    (name = "d1db", worker = (
      compatibilityDate = "2023-07-24",
      compatibilityFlags = ["nodejs_compat","experimental"],
      modules = [(name = "d1.js", esModule = embed "../node_modules/miniflare/dist/src/workers/d1/database.worker.js")],
      durableObjectNamespaces = [(className = "D1DatabaseObject", uniqueKey = "test-d1", enableSql = true)],
      durableObjectStorage = (localDisk = "state"),
      bindings = [(name = "MINIFLARE_BLOBS", service = "state")]
    )),
    (name = "main", worker = .main),
    (name = "state", disk = (path = ".wrangler/test-state", writable = true))
  ]
);
const main :Workerd.Worker = (
  modules = [
    (name = "integration.js", esModule = embed "integration.js"),
    (name = "index.js", esModule = embed "index.js")
  ],
  compatibilityDate = "2026-04-01",
  durableObjectNamespaces = [
    (className = "Workspace", uniqueKey = "test-workspaces", enableSql = true)
  ],
  durableObjectStorage = (localDisk = "state"),
  bindings = [
   (name = "DB", wrapped = (moduleName = "cloudflare-internal:d1-api", innerBindings = [(name="fetcher",service="d1entry")])),
   (name = "WORKSPACES", durableObjectNamespace = "Workspace")
  ],
);
