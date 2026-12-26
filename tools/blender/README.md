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

## Round 4 preview regeneration

From the worktree root, with the local three.js module configured as above and each command under the focused lock:

```sh
export HOME3D_THREE_MODULE=/Users/mengtatsai/3D建模/_lead/three160/node_modules/three/build/three.module.js
node tools/blender/production_preview.mjs /tmp/sculpt.json /tmp/poses.json "$PWD/tools/blender/sim.mjs"
~/.venvs/freenove-client/bin/python tools/blender/sheet.py /tmp/poses.json ../previews/HOME3D-BLENDERHAND-20261226-eight-pairs.png
python3 tools/blender/turntable.py /tmp/poses.json /Users/mengtatsai/3D建模/_lead/three160/node_modules/three ../previews/HOME3D-BLENDERHAND-20261226-five-pose.html
```

The left preview transfers the right skin matrices onto mirrored left bind vertices, using mapped skin weights. The sheet fits the union of both projected hands to a shared scale. Contact poses are isolated and do not show props.

## Diagnostic mug

Set `DIAGNOSTIC_MUG=1` for production_preview.mjs to replace the right coffee thumb with the reflected left thumb in preview data only. This is an illustrative opposition pose, not production animation. Cup and ball outlines are screen-space guides. The unmodified production sample is retained in the checks folder as actual-production-sheet.png and actual-production.json. The production right thumb falls below the wrist in that coffee frame. The WebGL viewer uses indexed smooth normals. Runtime rig code is unchanged.

For the published matched diagnostic previews use
`DIAGNOSTIC_MUG=1 node tools/blender/production_preview.mjs unused /tmp/poses.json "$PWD/tools/blender/sim.mjs"`.
Without this environment variable the output retains actual unmirrored production hands.
