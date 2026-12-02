# Satoshi FX / Мастерская Сатоши

Version 0.2.0 alpha · Foundry 13.351 target.

Shared procedural effect engine and GM-only director. Existing module ID is preserved. Map modules register a provider with the shared director; no additional scene toolbar controls. Open with F7 (configurable) or the macro in the **Мастерская Сатоши / Пульт мастера** compendium. The director has Maps, Effects, Sounds, Events and Setup tabs; providers supply content and callbacks for each tab. Existing FX API is preserved under `game.modules.get("satoshi-fx").api`; director API is `api.director`.

The director does not change or activate a scene merely by opening. Map-specific runtimes and data remain in their corresponding map modules. Compile packs with the official Foundry CLI before packaging. In-world acceptance testing is required.
