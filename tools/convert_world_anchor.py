#!/usr/bin/env python3
"""Normalize local OSM extracts for Home3D. This tool never accesses the network."""

import argparse
import gzip
import hashlib
import io
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "world-anchor"
BOUNDS = {
    "north": ("25.083", "121.590", "25.098", "121.614"),
    "south": ("25.068", "121.590", "25.083", "121.614"),
}
TYPES = ("node", "way", "relation")
META = {"id", "version", "timestamp", "visible", "lat", "lon"}
PRIVATE_TAGS = ("addr", "contact", "phone", "email", "website", "operator",
                "description", "note", "name:etymology")


def open_xml(path):
    return gzip.open(path, "rb") if path.suffix == ".gz" else path.open("rb")


def clean(element):
    element.attrib = dict(sorted((k, v) for k, v in element.attrib.items() if k in META))
    if "version" not in element.attrib:
        raise ValueError("OSM element missing version")
    children = []
    tags = []
    for child in element:
        if child.tag == "tag":
            key = child.get("k", "")
            if any(key == p or key.startswith(p + ":") for p in PRIVATE_TAGS):
                continue
            tags.append(child)
        elif child.tag in ("nd", "member"):
            children.append(child)
        else:
            raise ValueError(f"Unexpected OSM child {child.tag}")
        child.attrib = dict(sorted(child.attrib.items()))
        child.tail = None
        child.text = None
    for child in tags:
        child.attrib = dict(sorted(child.attrib.items()))
        child.tail = None
        child.text = None
    element[:] = children + sorted(tags, key=lambda t: (t.get("k", ""), t.get("v", "")))
    element.text = element.tail = None
    return element


def tile_bytes(paths, tile):
    elements = {}
    for path in paths:
        with open_xml(path) as stream:
            for _, element in ET.iterparse(stream, events=("end",)):
                if element.tag not in TYPES:
                    continue
                key = (element.tag, int(element.attrib["id"]))
                element = clean(element)
                old = elements.get(key)
                if old is None or int(element.attrib["version"]) > int(old.attrib["version"]):
                    elements[key] = element
                elif int(element.attrib["version"]) == int(old.attrib["version"]):
                    old.tail = None
                    if ET.tostring(element) != ET.tostring(old):
                        raise ValueError(f"Conflicting equal-version element {key}")
    if not elements:
        raise ValueError("Empty OSM extract")
    minlat, minlon, maxlat, maxlon = BOUNDS[tile]
    root = ET.Element("osm", {
        "version": "0.6", "generator": "Home3D local converter",
        "copyright": "OpenStreetMap and contributors",
        "attribution": "https://www.openstreetmap.org/copyright",
        "license": "https://opendatacommons.org/licenses/odbl/1-0/",
    })
    ET.SubElement(root, "bounds", minlat=minlat, minlon=minlon, maxlat=maxlat, maxlon=maxlon)
    out = io.BytesIO()
    out.write(b'<?xml version="1.0" encoding="utf-8"?>\n')
    out.write(ET.tostring(root, encoding="utf-8", short_empty_elements=False).split(b"</osm>")[0])
    out.write(b"\n")
    for kind in TYPES:
        for key in sorted(k for k in elements if k[0] == kind):
            elements[key].tail = None
            out.write(ET.tostring(elements[key], encoding="utf-8", short_empty_elements=True))
            out.write(b"\n")
    out.write(b"</osm>\n")
    compressed = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=compressed, mtime=0, compresslevel=9) as gz:
        gz.write(out.getvalue())
    return compressed.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    build = sub.add_parser("build", help="Convert three local extracts")
    for name in ("north", "southwest", "southeast"):
        build.add_argument("--" + name, type=Path, required=True)
    build.add_argument("--out", type=Path, default=DATA)
    check = sub.add_parser("check", help="Verify committed tiles are canonical and match SHA256SUMS")
    check.add_argument("--data", type=Path, default=DATA)
    args = parser.parse_args()
    if args.command == "build":
        inputs = {"north": [args.north], "south": [args.southwest, args.southeast]}
        args.out.mkdir(parents=True, exist_ok=True)
        for tile, paths in inputs.items():
            (args.out / f"{tile}.osm.gz").write_bytes(tile_bytes(paths, tile))
    else:
        sums = {name: digest for digest, name in
                (line.split() for line in (args.data / "SHA256SUMS").read_text().splitlines())}
        for tile in BOUNDS:
            path = args.data / f"{tile}.osm.gz"
            data = path.read_bytes()
            if hashlib.sha256(data).hexdigest() != sums.get(path.name):
                raise SystemExit(f"Hash mismatch: {path.name}")
            if tile_bytes([path], tile) != data:
                raise SystemExit(f"Noncanonical tile: {path.name}")
        print("Both local tiles verified")


if __name__ == "__main__":
    main()
