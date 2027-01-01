# Third-party assets

The game loads these files from the repository; it does not fetch models, textures, or Three.js code from a CDN.

| Repository path | Source | License | Size | Use |
| --- | --- | --- | ---: | --- |
| `assets/metal_office_desk.glb` | [Metal Office Desk](https://polyhaven.com/a/metal_office_desk), Poly Haven | [CC0](https://polyhaven.com/license) | 5,240,252 bytes | Desk model with three embedded texture images: surface color, small-scale surface detail, and metallic/roughness finish. This GLB does not contain a separate ambient-occlusion (contact-shading) texture. |
| `assets/pav_studio_03_1k.hdr` | [PAV Studio 03](https://polyhaven.com/a/pav_studio_03), Poly Haven | [CC0](https://polyhaven.com/license) | 1,537,010 bytes | Panoramic Radiance HDR lighting image used for environment lighting and reflections; prepared at runtime for surface reflections. |
| `vendor/three.module.min.js` | [Three.js r170](https://github.com/mrdoob/three.js/tree/r170) | [MIT](https://github.com/mrdoob/three.js/blob/r170/LICENSE) | 691,648 bytes | Three.js core library. |
| `vendor/three/examples/jsm/` (13 modules) | [Three.js r170 add-ons](https://github.com/mrdoob/three.js/tree/r170/examples/jsm) | [MIT](https://github.com/mrdoob/three.js/blob/r170/LICENSE) | 188,503 bytes | Local model/HDR loaders, mirror-like floor reflections, and glow effects applied after rendering. The MIT license text is included at `vendor/three/LICENSE`. |

Poly Haven's license page states that its 3D models and HDRIs are CC0 assets and may be redistributed. The GLB is the version actually bundled here; although the source page also lists an ambient-occlusion map, that map is not embedded in this GLB.
