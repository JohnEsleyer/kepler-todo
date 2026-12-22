#!/usr/bin/env bash
# Kepler Todo desktop installer for Linux.
#
# Builds the app from source (unless --no-build is given) and installs:
#   - the binary              -> <prefix>/bin/kepler-todo
#   - PNG icons (all sizes)   -> <prefix>/share/icons/hicolor/<size>x<size>/apps/kepler-todo.png
#   - application menu entry  -> <prefix>/share/applications/kepler-todo.desktop
#
# Default prefix is ~/.local (no root required), so the app appears in your
# desktop launcher and can be started from a terminal as `kepler-todo` when
# ~/.local/bin is on your PATH.

set -euo pipefail

APP_ID="kepler-todo"
APP_NAME="Kepler Todo"
APP_COMMENT="Simple, colorful multi-project task manager"
ICON_SIZES=(16 24 32 48 64 128 256 512)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PREFIX="${PREFIX:-$HOME/.local}"
SYSTEM_INSTALL=0
UNINSTALL=0
PURGE=0
NO_BUILD=0
SUDO=""

usage() {
  cat <<EOF
Usage: ./install.sh [options]

Build and install ${APP_NAME} for the current user (or system-wide).

Options:
  --prefix DIR    Install under DIR (default: \$HOME/.local)
  --system        Install system-wide under /usr/local (uses sudo if needed)
  --no-build      Use the existing bin/${APP_ID} instead of rebuilding
  --uninstall     Remove the app, launcher entry, and icons
  --purge         With --uninstall, also delete local app data
  -h, --help      Show this help

Examples:
  ./install.sh                  # build + install for current user
  ./install.sh --system         # build + install in /usr/local
  ./install.sh --no-build       # install prebuilt bin/${APP_ID}
  ./install.sh --uninstall      # remove app, keep your tasks
EOF
}

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mwarning:\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --prefix)
      [[ $# -ge 2 ]] || die "--prefix requires a directory"
      PREFIX="$2"
      shift 2
      ;;
    --prefix=*)
      PREFIX="${1#*=}"
      shift
      ;;
    --system)
      SYSTEM_INSTALL=1
      shift
      ;;
    --no-build)
      NO_BUILD=1
      shift
      ;;
    --uninstall)
      UNINSTALL=1
      shift
      ;;
    --purge)
      PURGE=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "Unknown option: $1 (run ./install.sh --help)"
      ;;
  esac
done

if [[ "$SYSTEM_INSTALL" -eq 1 ]]; then
  PREFIX="/usr/local"
fi

# Normalise prefix to an absolute path without a trailing slash.
case "$PREFIX" in
  /*) ;;
  *) PREFIX="$(pwd)/$PREFIX" ;;
esac
PREFIX="${PREFIX%/}"
[[ -n "$PREFIX" ]] || die "Refusing to install into /"

if [[ "$SYSTEM_INSTALL" -eq 1 && "$(id -u)" -ne 0 ]]; then
  command -v sudo >/dev/null 2>&1 || die "--system needs root; sudo was not found"
  SUDO="sudo"
fi

BIN_DEST="$PREFIX/bin/$APP_ID"
DESKTOP_DIR="$PREFIX/share/applications"
DESKTOP_FILE="$DESKTOP_DIR/$APP_ID.desktop"
ICON_ROOT="$PREFIX/share/icons/hicolor"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/KeplerTodo"

run_priv() {
  if [[ -n "$SUDO" ]]; then
    "$SUDO" "$@"
  else
    "$@"
  fi
}

refresh_caches() {
  if command -v update-desktop-database >/dev/null 2>&1; then
    run_priv update-desktop-database "$DESKTOP_DIR" >/dev/null 2>&1 || true
  fi
  if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    run_priv gtk-update-icon-cache -q -t -f "$ICON_ROOT" >/dev/null 2>&1 || true
  fi
  if command -v kbuildsycoca6 >/dev/null 2>&1; then
    kbuildsycoca6 >/dev/null 2>&1 || true
  elif command -v kbuildsycoca5 >/dev/null 2>&1; then
    kbuildsycoca5 >/dev/null 2>&1 || true
  fi
}

uninstall_app() {
  log "Removing $APP_NAME from $PREFIX"
  run_priv rm -f "$BIN_DEST" "$DESKTOP_FILE"
  for size in "${ICON_SIZES[@]}"; do
    run_priv rm -f "$ICON_ROOT/${size}x${size}/apps/$APP_ID.png"
  done
  if [[ "$PURGE" -eq 1 ]]; then
    log "Purging local app data ($CONFIG_DIR)"
    rm -rf "$CONFIG_DIR"
  else
    log "Kept local data in $CONFIG_DIR (use --purge to remove it)"
  fi
  refresh_caches
  log "$APP_NAME uninstalled"
}

if [[ "$UNINSTALL" -eq 1 ]]; then
  uninstall_app
  exit 0
fi

# ------------------------------------------------------------------ Build
BIN_SRC="$ROOT_DIR/bin/$APP_ID"

if [[ "$NO_BUILD" -eq 0 ]]; then
  command -v go >/dev/null 2>&1 || die "Go is required to build. Install Go or pass --no-build with an existing bin/$APP_ID."
  command -v npm >/dev/null 2>&1 || die "Node.js/npm is required to build. Install Node.js or pass --no-build with an existing bin/$APP_ID."
  [[ -f "$ROOT_DIR/go.mod" ]] || die "Run this script from the Kepler Todo source directory."
  [[ -f "$ROOT_DIR/assets/icon.png" ]] || die "Missing assets/icon.png. Run: python3 scripts/generate_icons.py"

  log "Building frontend (React + Vite)"
  if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
    if [[ -f "$ROOT_DIR/frontend/package-lock.json" ]]; then
      (cd "$ROOT_DIR/frontend" && npm ci --no-audit --no-fund)
    else
      (cd "$ROOT_DIR/frontend" && npm install --no-audit --no-fund)
    fi
  fi
  (cd "$ROOT_DIR/frontend" && npm run build)
  touch "$ROOT_DIR/frontend/dist/.gitkeep"

  log "Building desktop binary"
  mkdir -p "$ROOT_DIR/bin"
  (cd "$ROOT_DIR" && go build -trimpath -ldflags="-s -w" -o "$BIN_SRC" .)
else
  [[ -x "$BIN_SRC" ]] || die "--no-build: $BIN_SRC not found or not executable. Build it first with: task build"
fi

[[ -f "$ROOT_DIR/assets/icon.png" ]] || die "Missing assets/icon.png"
for size in "${ICON_SIZES[@]}"; do
  [[ -f "$ROOT_DIR/assets/icons/$APP_ID-$size.png" ]] || die "Missing assets/icons/$APP_ID-$size.png"
done

# ---------------------------------------------------------------- Install
log "Installing $APP_NAME into $PREFIX"

run_priv install -d "$PREFIX/bin" "$DESKTOP_DIR"
run_priv install -m 755 "$BIN_SRC" "$BIN_DEST"

for size in "${ICON_SIZES[@]}"; do
  icon_dir="$ICON_ROOT/${size}x${size}/apps"
  run_priv install -d "$icon_dir"
  run_priv install -m 644 "$ROOT_DIR/assets/icons/$APP_ID-$size.png" "$icon_dir/$APP_ID.png"
done

# Desktop Entry Specification: https://specifications.freedesktop.org/desktop-entry-spec/latest/
tmp_desktop="$(mktemp)"
trap 'rm -f "$tmp_desktop"' EXIT
cat >"$tmp_desktop" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=$APP_NAME
GenericName=Task Manager
Comment=$APP_COMMENT
Exec="$BIN_DEST"
TryExec=$BIN_DEST
Icon=$APP_ID
Terminal=false
Categories=Office;ProjectManagement;
Keywords=todo;task;tasks;project;projects;productivity;kepler;
StartupNotify=true
StartupWMClass=$APP_ID
EOF
run_priv install -m 644 "$tmp_desktop" "$DESKTOP_FILE"
refresh_caches

log "Installed:"
printf '    binary:  %s\n' "$BIN_DEST"
printf '    launcher: %s\n' "$DESKTOP_FILE"
printf '    icons:   %s/<size>x<size>/apps/%s.png\n' "$ICON_ROOT" "$APP_ID"

case ":$PATH:" in
  *":$PREFIX/bin:"*) ;;
  *)
    warn "$PREFIX/bin is not on your PATH."
    warn "Add it with:  export PATH=\"$PREFIX/bin:\$PATH\""
    ;;
esac

log "Done. Launch \"$APP_NAME\" from your app menu or by running: $BIN_DEST"
