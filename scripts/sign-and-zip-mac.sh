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
