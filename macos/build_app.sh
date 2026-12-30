#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="MT 3D Home - 內湖-金湖路4C"
OUT="${1:-/tmp/HOME3D-APP1}"
APP="$OUT/$APP_NAME.app"
ICONSET="$OUT/Home3D.iconset"
if [ -e "$APP" ]; then
  echo "Refusing to replace existing app: $APP" >&2
  exit 1
fi
mkdir -p "$OUT"
WORK="$(/usr/bin/mktemp -d "$OUT/.home3d-build.XXXXXX")"
trap '/bin/rm -rf "$WORK"' EXIT
ICONSET="$WORK/Home3D.iconset"
BUILD_APP="$WORK/$APP_NAME.app"
mkdir -p "$BUILD_APP/Contents/MacOS" "$BUILD_APP/Contents/Resources" "$ICONSET"

SOURCE_ICON="$ROOT/docs/icons/icon-1024.png"
for size in 16 32 64 128 256 512; do
  /usr/bin/sips -s format png -z "$size" "$size" "$SOURCE_ICON" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
  if [ "$size" -le 256 ]; then
    doubled=$((size * 2))
    /usr/bin/sips -s format png -z "$doubled" "$doubled" "$SOURCE_ICON" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
  fi
done
/usr/bin/iconutil -c icns "$ICONSET" -o "$BUILD_APP/Contents/Resources/AppIcon.icns"
/usr/bin/swiftc -parse-as-library -O -framework AppKit -framework WebKit "$ROOT/macos/Home3DApp.swift" "$ROOT/macos/Ambient.swift" "$ROOT/macos/AmbientPolicy.swift" "$ROOT/macos/DisplayAssertions.swift" -o "$BUILD_APP/Contents/MacOS/Home3D"
cat > "$BUILD_APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>$APP_NAME</string>
<key>CFBundleDisplayName</key><string>$APP_NAME</string>
<key>CFBundleIdentifier</key><string>tw.mtt001.home3d.desktop</string>
<key>CFBundleExecutable</key><string>Home3D</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><false/></dict>
</dict></plist>
PLIST
/usr/bin/codesign --force --deep --sign - "$BUILD_APP"
/bin/mv "$BUILD_APP" "$APP"
echo "$APP"
