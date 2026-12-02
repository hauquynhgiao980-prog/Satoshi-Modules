# Satoshi FX 0.1.0 (alpha)

Independent procedural scene FX for Foundry VTT 13 / PIXI 7. No third-party module required. This is an experimental engine, not a finished map package.

SFX v1 is declarative JSON; no eval or arbitrary executable strings. Five primitives: foliage (masked UV displacement), particles (leaf, spark, firefly, dust), fog (FBM), glow (animated additive local illumination), wander (sprite with autonomous movement). Preset: presets/clearing.json. All positions are original map pixel coordinates, plus Foundry scene padding. Scene and static background resolution must be 2544 x 1904 for the sample preset. Canopy polygons are provisional and must be visually adjusted. No background images included. No map data altered by installation.

## Smoke test (GM, after enabling module and browser refresh)
Create/open a separate test scene, set the original static map as background, width 2544, height 1904. Do not use the running adventure scene.

Browser console or script macro:
```js
const fx = game.modules.get("satoshi-fx").api;
await fx.preview("clearing", {mood:"day",wind:0.4});
await fx.setState({mood:"night",fire:true,wind:0.3,fog:0.25});
fx.status();
await fx.stopPreview();
```

Preview is local only; it does not write scene flags.
To persist for players: await fx.apply("clearing", {mood:"night",fire:true}); then await fx.setState({wind:0}); and await fx.clear() to remove.
mood controls procedural conditions, not actual scene darkness or background replacement. fire controls sparks and extra glow, not flame video or Foundry AmbientLight. No video, sound, animal actor, or automatic world changes included. Effects update in one ticker; particles have bounded pools. Motion state persists in scene flags after apply, visual random phases may differ by client. No module dependency on Nepreklonny.

## SFX v1
version: 1; resolution: [width,height]; anchors: {id:[x,y]}; effects: array. Each effect has unique id, type, optional when: day/night/burning. 
State fields: mood day/night; wind and fog 0..1; direction 0..360 degrees (+x clockwise towards +y); fire and wildlife boolean.
Foliage polygons: pixel coords, soft edge, amplitude up to 8. Uses source texture only inside mask; unsupported source backgrounds skip foliage. Particles: count <=200 per emitter, rate <=40/s, kind leaf/spark/firefly/dust; size/speed/alpha. Fog: alpha, color. Glow: anchor, radius, alpha, color. Wander: anchor, radius, size, speed, optional module PNG/WebP texture; default procedural moth.

Alpha limitations: no browser/GL test yet; foliage approximation may require manually painted mask and occlusion work. No LOD or per-client quality control yet. Use a static map; masking does not create independent moving foreground canopy geometry. Real animal locomotion needs a proper sprite sheet.
## Install from Foundry Setup

Manifest: https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/install/satoshi-fx/module.json
