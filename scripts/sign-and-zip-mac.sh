#!/usr/bin/env bash
# Ad-hoc signs the packaged Mac apps (macOS needs a signature to run apps on
# Apple Silicon) and zips them for download. Needs rcodesign
# (`cargo install apple-codesign`) when not on a Mac; on a Mac, codesign is used.
set -euo pipefail
cd "$(dirname "$0")/../release"
for arch in arm64 x64; do
  app="Vantage-darwin-$arch/Vantage.app"
  [ -d "$app" ] || continue
  if command -v codesign >/dev/null 2>&1; then
    codesign --force --deep --sign - "$app"
  else
    rcodesign sign "$app"
  fi
  label=$([ "$arch" = arm64 ] && echo "Apple-Silicon" || echo "Intel")
  rm -f "Vantage-mac-$label.zip"
  (cd "Vantage-darwin-$arch" && zip -qry "../Vantage-mac-$label.zip" Vantage.app)
  echo "release/Vantage-mac-$label.zip"
done

# latest.json tells installed copies of Vantage which version is newest and
# the fingerprint (sha256) of each zip, for the in-app "Update" button.
node -e '
const fs = require("fs"), crypto = require("crypto");
const version = require("../package.json").version;
const files = {};
for (const [arch, label] of [["arm64", "Apple-Silicon"], ["x64", "Intel"]]) {
  const name = `Vantage-mac-${label}.zip`;
  if (!fs.existsSync(name)) continue;
  const data = fs.readFileSync(name);
  files[arch] = { name, size: data.length, sha256: crypto.createHash("sha256").update(data).digest("hex") };
}
fs.writeFileSync("latest.json", JSON.stringify({ version, files }, null, 2) + "\n");
console.log("release/latest.json", version);
'
