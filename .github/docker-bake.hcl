# The two production images, built together by deploy.yml so they share the `deps` stage.
# The build cache travels inside the pushed images (`type=inline`): uploading a separate cache took
# longer than the build itself. It also keeps the node_modules layer identical from one release to
# the next while package-lock.json is unchanged, so the server does not download it again.
variable "REPO" {
  default = "ghcr.io/suhanr/academy"
}
variable "SHA" {
  default = ""
}

group "default" {
  targets = ["runner", "tools"]
}

target "runner" {
  context    = "."
  target     = "runner"
  tags       = ["${REPO}:${SHA}", "${REPO}:buildcache"]
  cache-from = ["type=registry,ref=${REPO}:buildcache", "type=registry,ref=${REPO}:buildcache-tools"]
  cache-to   = ["type=inline"]
  output     = ["type=registry"]
}

target "tools" {
  inherits = ["runner"]
  target   = "tools"
  tags     = ["${REPO}:${SHA}-tools", "${REPO}:buildcache-tools"]
}
