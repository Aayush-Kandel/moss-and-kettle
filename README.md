# Moss & Kettle — Moonlit Forest Apothecary

A portrait cozy indie idle game for Android and the web (`com.mossandkettle.game`). Tend botanical brewing stations across a four-tier illustrated World-Tree, recruit and dress woodland critters, balance the four-stage Harmonic Flow pipeline, serve visiting Night Travelers, and ascend through Sky-Lantern Releases and Seasonal Biome Cycles.

## Tech Stack

- **Game UI & Core Loop:** React 19, TypeScript, Vite 8
- **Live 2D Diorama:** PixiJS 8 (`World-Tree` backdrop + offscreen Ligne Claire / gouache Canvas painters shared as journal miniatures)
- **Audio & Saves:** Procedural Web Audio API soundscape (kalimba notes & rain ambience), atomic dual-slot saves with FNV-checksummed `MK1:` export/import codes
- **Android Packaging:** Capacitor 9 (`compileSdk 36` / `targetSdk 36`), Google Play Billing (`9.1.0`), Play Games Services v2 (`21.0.0`), optional rewarded AdMob (`@capacitor-community/admob`) + UMP consent, monotonic clock plugin (`MossClockPlugin`)

## Quick Start

```powershell
npm install
npm run dev          # Local Vite dev server
npm test             # Run Vitest simulation/save unit tests
npm run build:web    # Typecheck (tsc --noEmit) + Vite production build
```

## Android Build & Release

Configure your production Play Console / AdMob IDs in `src/config/storeConfig.ts` and `android/app/src/main/res/values/strings.xml`, then follow [docs/PLAY_STORE_LAUNCH.md](docs/PLAY_STORE_LAUNCH.md).

```powershell
.\scripts\android-release.ps1 -InitKeystore   # First-time upload keystore creation
.\scripts\android-release.ps1 -BuildDebug     # Sync + build debug APK
.\scripts\android-release.ps1 -BuildAab       # Sync + build release AAB
```
