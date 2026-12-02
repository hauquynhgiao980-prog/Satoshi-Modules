# Satoshi — Поляна трёх троп

Version 0.2.0 alpha. Requires Satoshi FX >= 0.2.0. Foundry VTT 13.351 target.

1. Install/update both packages in Setup; activate both modules in the desired world.
2. In Compendiums, open **Мастерская Сатоши — Поляна / Поляна трёх троп — приключение** and import the Adventure once. It contains a 2544 × 1904 scene with a technical placeholder, not the private map artwork.
3. Press **F7** or execute the GM director macro from the FX compendium. Choose the clearing, then **Комплект**. Extract the privately delivered media archive and select all 40 media files (not the JSON provenance file). Upload uses Foundry FilePicker, skips existing names and writes only satoshi-assets/clearing.
4. Click **Проверить файлы**, then **Подключить медиа к сцене**. This changes only the selected imported clearing; it views the scene without activating it. **СМОТРЕТЬ** views it for the GM; **ВСЕМ** activates it for players. Do not reimport the Adventure over a configured scene unless intentionally resetting it.
5. Use the other tabs for map/time presets, effects, independent sound controls and events. Camp switching turns the existing fire video loop and campfire sound on/off together. Manual controls remain independent. Ignition transition and native light animation are not yet implemented; no mouse. Leaves off by default. Story visuals not yet prepared.

Private assets remain outside the module folder and are not published in the repository. No resizing of maps: 2544 × 1904; day fire crop (936,752,512,512), night fire (472,288,1440,1440), fox (0,448,768,640). Scene starts gridless and tokenVision=false. Do not change size/background scale or offsets. Imported scene flags keep selections and synchronize clients. Background sounds use native AmbientSound; one-shots are scene-scoped and non-spatial in this alpha. Verify individual third-party licenses before commercial release. Browser/runtime, pack import, video joins and audio balance need acceptance testing.
