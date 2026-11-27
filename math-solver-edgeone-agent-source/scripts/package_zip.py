from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
out = root / "math-solver-edgeone-agent-dist.zip"
if not (dist / "index.html").is_file():
    raise SystemExit("Run npm run build first.")

with ZipFile(out, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for file in sorted(dist.rglob("*")):
        if file.is_file():
            # ZIP paths must use forward slashes for EdgeOne's uploader.
            archive.write(file, file.relative_to(dist).as_posix())
print(out)
