// Liveness probe for the Dockerfile HEALTHCHECK (Dokploy rolls back when it fails).
// Public and dependency-free on purpose: it only reports that the Nitro server is serving requests.
export default defineEventHandler((): { ok: true } => {
  return { ok: true }
})
