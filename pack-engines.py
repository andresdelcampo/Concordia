"""Extract four signed 8-bit PCM effects from a local eXoDOS Armada ZIP."""
from pathlib import Path
from struct import unpack_from
from sys import argv
from zipfile import ZipFile

with ZipFile(argv[1]) as archive:
    disc = archive.read("WingComm/cd/original.iso")

# Locate DATA.TRE through its ISO 9660 directory record.
entry = disc.index(b"DATA.TRE;1") - 33
sector, = unpack_from("<I", disc, entry + 2)
size, = unpack_from("<I", disc, entry + 10)
tre = memoryview(disc)[sector * 2048:sector * 2048 + size]
count, = unpack_from("<I", tre)
effects = {}
for i in range(count):
    name, offset, length = unpack_from("<x65sII", tre, 8 + 74 * i)
    name = name.split(b"\0")[0].split(b"\\")[-1]
    if name not in (b"SOUND10.DAD", b"SOUND11.DAD", b"SOUND12.DAD", b"SOUND13.DAD"):
        continue
    data = tre[offset:offset + length]
    if unpack_from("<IHH", data) != (length - 32, 11111, 1):
        raise ValueError(f"Unexpected DAD header for {name}")
    effects[name] = data

if len(effects) != 4:
    raise ValueError("Incomplete Armada engine bank")
Path(__file__).with_name("Engines.bin").write_bytes(b"".join(effects[k] for k in sorted(effects)))
