// Run in a checkout after installing @foundryvtt/foundryvtt-cli.
// Pack JSON remains reviewable; official CLI output can be used to replace generated packs.
import { compilePack } from "@foundryvtt/foundryvtt-cli";
await compilePack("modules/satoshi-fx/pack-source/macros","modules/satoshi-fx/packs/macros");
await compilePack("modules/satoshi-clearing/pack-source/adventures","modules/satoshi-clearing/packs/adventures");
