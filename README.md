# Satoshi Modules

Independent Foundry VTT modules from Satoshi Workshop.

## Modules

- [`satoshi-fx`](modules/satoshi-fx/README.md) — shared procedural environmental effects engine.
- [`satoshi-clearing`](modules/satoshi-clearing/README.md) — Three Trails Clearing, a living map requiring Satoshi FX.

Each module has its own manifest, sources and version. Original map assets are kept separate from code. The Satoshi Live developer bridge is maintained in its own repository.


## Mandatory dependency for Satoshi maps

Every Satoshi map module must declare Satoshi FX as a **required** dependency in its own `module.json`, with the minimum engine version it has been built for and the stable manifest URL. Do not use `recommends` for the engine and do not bundle a duplicate engine inside a map.

```json
{
  "relationships": {
    "requires": [
      {
        "id": "satoshi-fx",
        "type": "module",
        "manifest": "https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/install/satoshi-fx/module.json",
        "compatibility": { "minimum": "0.1.0" }
      }
    ]
  }
}
```

The version above is the current baseline; raise it when a map uses a newer engine API. Preserve any other required relationships. Before publishing a map, check that its downloadable ZIP contains the same manifest as the external install manifest and that the required engine manifest and ZIP are accessible. Foundry prompts for required dependencies on installation and activation. Existing compatible engine installations are reused.

The `install` branch hosts stable manifests and versioned code archives. Install Clearing using:

https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/install/satoshi-clearing/module.json

Keep private media outside the public repository.
