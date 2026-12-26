# HOME3D Blender hand comparison

Comparison only. Runtime uses the original outfit unless `?hand=blender` is set. The generated data changes positions and normals only. Original skin indices, weights and rig remain in use.

## Reproduction

Set HOME3D_THREE_MODULE to the local three.js module. Run the following commands under the shared focused lock after checking the host.

1. `node tools/blender/extract.mjs /tmp/hand.json`
2. `blender --background --factory-startup --python tools/blender/sculpt.py -- /tmp/hand.json /tmp/sculpt`
3. Repeat with `/tmp/rest rest` for the rest input GLB. Run `python3 tools/blender/restore_bind.py /tmp/rest.glb /tmp/hand.json` and likewise for sculpt.
4. `node tools/blender/pack.mjs /tmp/hand.json /tmp/sculpt.json docs/blender_hand_data.js` before restoring bind on the sculpt GLB. Copy the restored GLB to docs/assets/blender-hand.glb.
5. `node tools/blender/production_preview.mjs /tmp/sculpt.json /tmp/poses.json ./tools/blender/sim.mjs` requires an absolute sim path.
6. Run sheet.py with the local Python containing Pillow and NumPy, then turntable.py with the local three.js package directory.

The comparison uses the real left mesh and transfers right joint orientation deltas through reflected palm space, including thumb joints. The source rig has asymmetric thumb rest axes, so the mirrored poses can differ slightly. The sheet isolates hands at the wrist and omits incomplete cuff rings. It omits contact props and surrounding body. Fist and open hand use diagnostic joint rotations. The sculpt retains source topology and blended weights. Its thumb web and knuckle transitions can look sharper in a fist. The visual benefit is modest. The offline turntable uses a CPU canvas projection for iPad compatibility.
