# Satoshi Clearing — Поляна трёх троп

Version 0.1.1 alpha. Foundry VTT 13 (13.351 target); requires Satoshi FX 0.1.0. Code only; private map/audio/video assets are not published in this repository.

## Setup

1. Foundry Setup → Add-on Modules → Install Module: https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/install/satoshi-clearing/module.json. Install the required Satoshi FX dependency when prompted; its manifest is https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/install/satoshi-fx/module.json. Activate both modules in the desired world.
2. Open the tree button in the Tokens scene controls (GM only), or run `game.modules.get("satoshi-clearing").api.open()`.
3. Extract the privately delivered SATOSHI_CLEARING_ASSETS.zip. Click «Загрузить комплект» and select all 40 media files in the extracted folder (not the JSON provenance file). Upload uses Foundry's native FilePicker, skips existing names and writes only satoshi-assets/clearing. The directory is created automatically when the GM checks assets. Media stays outside the module folder on updates.
4. Click «Проверить файлы»; 40/40 required on first scene creation. Click «Создать / открыть». The module creates a single separate gridless scene at exactly 2544 × 1904 and views it without activating it. «Активировать для игроков» explicitly activates it.

## Controls

- Day/night, empty/unlit/lit camp, independent fire video and fox event. Fox enter → idle cycle(s) → exit; a stop request waits for the current video phase boundary. Switching to a new canvas or mood may reset the phase. Videos are silent, exact crop dimensions, feathered with a runtime alpha mask.
- Five environmental presets, independent shader/particle effects, wind direction/intensity, fog and rain, lightning and delayed thunder. Presets intentionally preserve the camp layout. No mouse. Leaves off by default.
- Six independent native Ambient Sound loops, 20 scene-scoped one-shot sounds, per-sound volume, manual and optional randomized nature/thunder events, silence. Campfire loop is spatial with distance easing; other loops cover the scene. One-shot events in this alpha are not spatial; browser autoplay and load latency can affect start timing. Custom audio can be added from Foundry FilePicker as loop or one-shot and removed from the panel without deleting source files.
- Scene flags persist GM choices and synchronize clients. Only module-owned AmbientSound documents are managed. No other scenes are modified. No socket code or dynamic evaluation. No server restart.
- Exact artwork geometry: day fire (936,752,512,512); night fire (472,288,1440,1440); fox (0,448,768,640). Map PNGs are untouched. Night fox is an approximate offline grade. Feather and phase joins need visual QA.
- Scene is initially gridless and tokenVision=false for map testing; user can configure gameplay vision/walls/grid later. Do not change scene width/height or background offset/scale.
- Assets are private. ASSET_SOURCES.json supplied with the pack tracks original filenames; individual third-party licenses must be checked before commercial publication. Do not publish raw audio files as a standalone library.

## API

```js
const clearing = game.modules.get("satoshi-clearing").api;
clearing.open();
clearing.status();
await clearing.preset("night");
await clearing.trigger("owl");
```

Runtime, browser rendering, multiplayer synchronization, upload behavior and sound balance require in-world acceptance testing. Version 0.1.1 adds install URLs and automatic creation of the private asset directory. In-world acceptance testing remains necessary. 
