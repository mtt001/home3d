"""Transfer the R3 sample to the production rig's stitched rings.

Run with Python + NumPy, passing the offline R3 tailoring.gz and output path.
Only dimensionless contour ratios leave the fitter. No portrait, source mesh,
absolute lengths, joint positions, motion data or hidden surfaces are exported.
"""
import gzip
import json
from pathlib import Path
import struct
import sys
import zlib
import numpy as np


def contour(points, directions):
    # A robust radial envelope around the local section centre. The arm
    # samples aren't evenly spaced, unlike the sewn rings of the trousers.
    center = (points.max(0) + points.min(0)) / 2
    support = np.max((points-center) @ directions.T, axis=0)
    return support / np.mean(support)


def cut(source):
    with gzip.open(source) as f:
        body, cloth = json.load(f)['meshes']
    arm = np.array(body['p']).reshape(-1, 3)[np.unique(body['tri'][:body['draw']])]
    pants = np.array(cloth['p']).reshape(-1, 3)
    angles = np.arange(18)*np.pi/9
    data = []
    for side in (0, 1):
        forearm = arm[(arm[:, 0] < 0) == (side == 0)]
        # Use the long axis for cross-sections. Preserve the live cuff
        # and wrist connections rather than importing two open boundaries.
        q = forearm - forearm.mean(0)
        axis = np.linalg.svd(q, full_matrices=False)[2][0]
        axis *= np.sign(axis[1])
        projection = q @ axis
        u = (projection.max()-projection)/np.ptp(projection)
        plane = (q-projection[:, None]*axis)[:, [0, 2]]
        dirs = np.stack([np.cos(angles), np.sin(angles)], axis=1)
        for f in (.42, .52, .61, .70, .79):
            near = plane[np.argsort(abs(u-f))[:36]]
            radius = contour(near, dirs)
            data.extend(np.clip(radius, .80, 1.20))
        # Transfer the simulated drape in local leg coordinates; leave
        # the saddle and the shoe turn-up to the live continuous mesh.
        at = 167+side*312
        rings = pants[at:at+312].reshape(13, 24, 3)[:, :, [0, 2]]
        for row in rings[:11]:
            data.extend(np.clip(contour(row, -dirs), .76, 1.24))
    return np.rint((np.array(data)-1)*500).astype('i1').tobytes()


if __name__ == '__main__':
    payload = cut(sys.argv[1])
    assert len(payload) == 576
    Path(sys.argv[2]).write_bytes(b'RHC1'+struct.pack('<I', zlib.crc32(payload))+payload)
