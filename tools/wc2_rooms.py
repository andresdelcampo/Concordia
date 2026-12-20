"""Decode the three optional ship interiors beside the private cockpit files."""
from pathlib import Path
import sys
from wc2_cockpits import read_container, read_palette, read_shape, png


def extract(source, output):
    rooms = read_container((source / 'MEDIUM.V00').read_bytes())
    palette = read_palette((source / 'WC2PAL').read_bytes())
    output.mkdir(parents=True, exist_ok=True)
    for index, name in [(8, 'briefing'), (4, 'barracks'), (15, 'observation')]:
        halves = read_container(rooms[index][1])
        if len(halves) != 2:
            raise ValueError(f'Unexpected room format for {name}')
        for side, (_, data) in enumerate(halves):
            shape = read_shape(data)
            if shape[0] != 160:
                raise ValueError(f'Unexpected width for {name}')
            (output / f'{name}-{side}.png').write_bytes(png(shape, palette))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('Usage: python tools/wc2_rooms.py GAMEDAT OUTPUT')
    extract(Path(sys.argv[1]), Path(sys.argv[2]))
