"""Build the self-contained file:// proof from local sources."""
from base64 import b64encode
from pathlib import Path

here = Path(__file__).resolve().parent
template = (here / "probe.template.html").read_text()
for filename, marker in (
    ("stored-zip.js", "/* ZIP SOURCE */"),
    ("probe.js", "/* PROBE SOURCE */"),
):
    template = template.replace(marker, (here / filename).read_text())

for extension in ("png", "webp"):
    sample = b64encode((here / f"sample.{extension}").read_bytes()).decode("ascii")
    template = template.replace(f"__{extension.upper()}__", sample)

(here / "probe.html").write_text(template)
