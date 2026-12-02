# Satoshi Modules

Мастерская Сатоши — independent Foundry VTT map modules.

- [Satoshi FX](modules/satoshi-fx/README.md): common shader engine and GM director, installed once. Open with F7 or the compendium macro. No map-specific tools on the scene toolbar.
- [Satoshi Clearing](modules/satoshi-clearing/README.md): adventure compendium and map-specific content/provider. Requires Satoshi FX 0.2.0.

Each content module declares the common engine as a required dependency, with its stable install manifest and minimum compatible version. The `install` branch contains stable manifests and versioned ZIP packages. The source branch stores editable pack JSON. Private map/audio/video media stay outside the public repository. Existing module IDs and the separate Satoshi Live bridge are preserved.

Install Clearing: https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/install/satoshi-clearing/module.json

Install FX: https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/install/satoshi-fx/module.json
