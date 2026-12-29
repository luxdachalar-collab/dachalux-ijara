#!/bin/bash
# Uygoq.app ni yig'adi (Apple Silicon va Intel uchun bitta). Ishlatish: yig.sh <papka>
set -euo pipefail
cd "$(dirname "$0")"
A="${1:?papka kerak}/Uygoq.app"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
for x in arm64 x86_64; do swiftc -O -target "$x-apple-macos11" main.swift -o "$T/$x"; done
rm -rf "$A"
mkdir -p "$A/Contents/MacOS"
lipo -create "$T/arm64" "$T/x86_64" -output "$A/Contents/MacOS/Uygoq"
cat > "$A/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>uz.dachalux.uygoq</string>
  <key>CFBundleName</key><string>Uyg'oq</string>
  <key>CFBundleExecutable</key><string>Uygoq</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>2.1</string>
  <key>CFBundleVersion</key><string>3</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>LSUIElement</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P
codesign --force -s - "$A"
