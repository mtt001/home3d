"""Focused offline checks for the Home3D world anchor and OSM tiles."""

import gzip
import json
import math
from pathlib import Path
import re
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/world-anchor"


class WorldAnchorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads((ROOT / "docs/model.json").read_text())
        cls.world = json.loads((ROOT / "docs/walk3d/world.json").read_text())
        cls.tiles = {}
        for name in ("north", "south"):
            with gzip.open(DATA / (name + ".osm.gz"), "rb") as stream:
                cls.tiles[name] = ET.parse(stream).getroot()

    def test_origin_and_street_entry(self):
        origin = self.model["worldOrigin"]
        self.assertEqual(origin, self.world["origin"])
        self.assertEqual(origin, {"lon": 121.6042, "lat": 25.0738})
        outdoor = self.model["buildingCore"]["outdoor"]
        hike = (ROOT / "docs/hike.html").read_text()
        home = json.loads(re.search(r"const RT=({.*?});", hike).group(1))["home"]
        self.assertEqual(outdoor["home"], home)
        self.assertLess(outdoor["homePlan"][0], -94)
        self.assertNotEqual(outdoor["homePlan"], [0, 0])
        self.assertLess(abs(outdoor["homePlan"][1] - outdoor["gateZ"]), 1)

    def test_tile_bounds_and_metadata(self):
        expected = {
            "north": (25.083, 121.590, 25.098, 121.614),
            "south": (25.068, 121.590, 25.083, 121.614),
        }
        for name, root in self.tiles.items():
            self.assertEqual(root.get("license"), "https://opendatacommons.org/licenses/odbl/1-0/")
            bounds = root.find("bounds")
            self.assertEqual(tuple(float(bounds.get(k)) for k in
                                   ("minlat", "minlon", "maxlat", "maxlon")), expected[name])
            seen = set()
            for element in root:
                if element.tag == "bounds":
                    continue
                key = (element.tag, element.get("id"))
                self.assertNotIn(key, seen)
                seen.add(key)
                self.assertIsNotNone(element.get("version"))
                self.assertFalse({"user", "uid", "changeset"} & element.attrib.keys())
                for tag in element.findall("tag"):
                    k = tag.get("k")
                    self.assertFalse(any(k == p or k.startswith(p + ":") for p in
                                         ("addr", "contact", "phone", "email", "operator",
                                          "website", "description", "note", "name:etymology")))
            self.assertGreater(len(seen), 100)

    def test_routes_have_local_highway_geometry(self):
        origin = self.world["origin"]

        def project(lon, lat):
            return ((lon - origin["lon"]) * 111320 * math.cos(math.radians(origin["lat"])),
                    (origin["lat"] - lat) * 110540)

        nodes = {}
        refs = []
        for root in self.tiles.values():
            for node in root.findall("node"):
                nodes[node.get("id")] = project(float(node.get("lon")), float(node.get("lat")))
            for way in root.findall("way"):
                if any(tag.get("k") == "highway" for tag in way.findall("tag")):
                    refs.extend(nd.get("ref") for nd in way.findall("nd"))
        # Index highway nodes in 50 m cells to keep this focused check fast.
        cells = {}
        for ref in refs:
            if ref in nodes:
                x, z = nodes[ref]
                cells.setdefault((math.floor(x / 50), math.floor(z / 50)), []).append((x, z))

        def covered(point):
            x, z = point
            cx, cz = math.floor(x / 50), math.floor(z / 50)
            return any(math.hypot(x - a, z - b) < 30
                       for i in range(cx - 1, cx + 2) for j in range(cz - 1, cz + 2)
                       for a, b in cells.get((i, j), ()))

        home = self.model["buildingCore"]["outdoor"]["home"]
        self.assertTrue(covered(project(*home)), "street entry")
        latitudes = []
        for route in self.world["routes"]:
            for point in route["p"]:
                x, z = point
                lat = origin["lat"] - z / 110540
                lon = origin["lon"] + x / (111320 * math.cos(math.radians(origin["lat"])))
                latitudes.append(lat)
                self.assertTrue(25.068 <= lat <= 25.098 and 121.590 <= lon <= 121.614)
                self.assertTrue(covered(point), f"missing highway near {point}")
        self.assertLess(min(latitudes), 25.083)
        self.assertGreater(max(latitudes), 25.083)
        stops = dict((name, (x, z)) for name, x, z in self.world["routes"][0]["wps"])
        for name in ("金湖路326巷", "白鷺鷥山頂", "大湖公園游泳池"):
            self.assertTrue(covered(stops[name]), name)
        self.assertLess(stops["金湖路326巷"][1], 0)
        self.assertLess(stops["白鷺鷥山頂"][1], 0)


if __name__ == "__main__":
    unittest.main()
