"""Rebuild the bundled one-solar-mass MIST and Montreal white-dwarf samples.

Run `python scripts/stellar-models.py`. To reuse downloaded files, supply
`--mist-archive /path/to/MIST.txz --cooling-file /path/to/seq_055_thick.txt`.
Only the standard library is required. No files outside the two model inputs
are needed; only the selected 1 M_sun archive member is read.
"""
import argparse
import hashlib
import io
import json
import tarfile
import tempfile
import urllib.request
from pathlib import Path

MIST_NAME = "MIST_v1.2_feh_p0.00_afe_p0.0_vvcrit0.0_EEPS"
MIST_URL = "https://mist.science/data/tarballs_v1.2/" + MIST_NAME + ".txz"
COOLING_URL = "https://www.astro.umontreal.ca/~bergeron/CoolingModels/CoolingModels/seq_055_thick.txt"
OUTPUT = Path(__file__).resolve().parents[1] / "data" / "stellar-nodes.json"
MIST_COLUMNS = (
    "star_age star_mass log_Teff log_R log_L log_center_T log_center_Rho "
    "center_h1 center_he4 center_c12 center_o16 log_g"
).split()
WD_COLUMNS = "age tempK radiusCm luminosityErgPerS logTc logPcCgs logRhoc crystalFraction logGravityCgs".split()


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def download(url, path):
    with urllib.request.urlopen(url, timeout=120) as response, path.open("wb") as out:
        while block := response.read(1024 * 1024):
            out.write(block)
    return path


def read_mist(raw):
    lines = raw.decode("ascii").splitlines()
    header = next(line for line in lines if line.lstrip().startswith("#") and " star_age " in line)
    columns = header.lstrip("# ").split()
    selected = [columns.index(name) for name in MIST_COLUMNS]
    rows = []
    for line in lines:
        if not line.strip() or line.startswith("#"):
            continue
        values = line.split()
        row = [float(values[j]) for j in selected]
        rows.append(row)
    if len(rows) != 1710 or any(b[0] <= a[0] for a, b in zip(rows, rows[1:])):
        raise ValueError("Unexpected MIST sequence")
    # Keep the earlier bracket for modern solar age. Preserve sub-year resolution
    # at the rapid post-AGB transition and 8 significant digits for logs/abundances.
    first = max(i for i, row in enumerate(rows) if row[0] <= 4.57e9)
    compact = [[round(row[0], 4)] + [float(f"{x:.9g}") for x in row[1:]] for row in rows[first:]]
    return first + 1, compact


def read_wd(raw):
    source = raw.decode("ascii").splitlines()
    start = next(i for i, line in enumerate(source) if line.split() and line.split()[0] == "1")
    payload = [line.split() for line in source[start:] if line.strip()]
    rows = []
    for index in range(0, len(payload), 3):
        first, second = payload[index:index + 2]
        if int(first[0]) != len(rows) + 1:
            raise ValueError("Unexpected white-dwarf model index")
        _, t, log_g, radius, age, luminosity = map(float, first)
        log_t, log_p, log_rho, crystal, _ = map(float, second)
        rows.append([age, t, radius, luminosity, log_t, log_p, log_rho, crystal, log_g])
    if len(rows) != 255 or any(b[0] <= a[0] for a, b in zip(rows, rows[1:])):
        raise ValueError("Unexpected white-dwarf sequence")
    return rows


def encode(obj):
    return json.dumps(obj, separators=(",", ":"), allow_nan=False)


def generate(mist_file, cooling_file):
    with tarfile.open(mist_file, "r:xz") as archive:
        stream = archive.extractfile(f"{MIST_NAME}/00100M.track.eep")
        if stream is None:
            raise ValueError("Missing 1 solar mass track")
        mist_raw = stream.read()
    if digest(mist_raw) != "a962600501741588e17ac133d60040ca686c62a2e5f07100f9eeeec3be1bc4f3":
        raise ValueError("MIST source changed; review the EEP landmark indices")
    first_eep, mist = read_mist(mist_raw)
    wd_raw = cooling_file.read_bytes()
    # A text hash normalizes host-platform line endings for reproducibility.
    wd_text = "\n".join(wd_raw.decode("ascii").splitlines()).strip() + "\n"
    wd = read_wd(wd_raw)
    metadata = {
        "mistSource": MIST_URL, "mistMemberSHA256": digest(mist_raw),
        "coolingSource": COOLING_URL, "coolingTextSHA256": digest(wd_text.encode("ascii")),
        "firstEEP": first_eep, "mistColumns": MIST_COLUMNS, "coolingColumns": WD_COLUMNS,
    }
    with OUTPUT.open("w", encoding="utf-8", newline="\n") as out:
        out.write('{"metadata":' + encode(metadata) + ',\n"mist":[\n')
        out.write(",\n".join(map(encode, mist)))
        out.write('\n],\n"cooling":[\n')
        out.write(",\n".join(map(encode, wd)))
        out.write("\n]}\n")
    print(f"MIST EEP {first_eep}..1710 ({len(mist)} rows), Montreal models 1..{len(wd)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mist-archive", type=Path)
    parser.add_argument("--cooling-file", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        archive = args.mist_archive or download(MIST_URL, folder / "mist.txz")
        cooling = args.cooling_file or download(COOLING_URL, folder / "white-dwarf.txt")
        generate(archive, cooling)
