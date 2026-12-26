"""Convert the Blender tangent-space PNG to the runtime's 8x8 XY samples.
Usage: python3 tools/body_normal_samples.py /path/shirt-normal.png
The output is a JS array. Blender images have their origin at the bottom,
while the sips bitmap is top-down. Sample cell centers, quantizing XY in
8/127 units. Ignore unbaked pixels with an invalid blue channel.
"""
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    bmp = Path(tmp) / 'normal.bmp'
    subprocess.run(['sips', '-s', 'format', 'bmp', sys.argv[1], '--out', str(bmp)],
                   check=True, stdout=subprocess.DEVNULL)
    data = bmp.read_bytes()
    offset = struct.unpack_from('<I', data, 10)[0]
    width, height = struct.unpack_from('<ii', data, 18)
    assert (width, abs(height)) == (128, 128)
    samples = []
    for y in range(8):
        for x in range(8):
            row = y * 16 + 8
            if height > 0:
                row = 127 - row
            i = offset + (row * width + x * 16 + 8) * 3
            blue, green, red = data[i:i+3]
            samples.extend([round((c - 127.5) / 8) if blue > 150 else 0
                            for c in (red, green)])
    print('[' + ','.join(map(str, samples)) + ']')
