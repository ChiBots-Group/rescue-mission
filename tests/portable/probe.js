const result = document.getElementById('result');
const download = document.getElementById('download');
const preview = document.getElementById('preview');
const context = preview.getContext('2d', { willReadFrequently: true });
let original = null;
let busy = false;

function report(message) {
  result.textContent += message + '\n';
}

function imageType(bytes) {
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.every((byte, index) => bytes[index] === byte)) return 'image/png';
  const decoder = new TextDecoder();
  if (decoder.decode(bytes.subarray(0, 4)) === 'RIFF'
      && decoder.decode(bytes.subarray(8, 12)) === 'WEBP') return 'image/webp';
  throw Error('Choose a PNG or WebP image.');
}

async function display(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  if (image.naturalWidth > 2048 || image.naturalHeight > 2048) {
    throw Error('Experiment preview limit is 2048 pixels per side.');
  }
  preview.width = image.naturalWidth;
  preview.height = image.naturalHeight;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, 1, 1).data.join(',');
}

async function readImage(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: imageType(bytes) }));
  try {
    return await display(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function receive(input, maxBytes, process) {
  if (busy || !input.files.length) return;
  busy = true;
  download.disabled = true;
  try {
    const file = input.files[0];
    if (file.size > maxBytes) throw Error('Selected file exceeds the experiment limit.');
    await process(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    report('FAIL: ' + error.message);
  } finally {
    input.value = '';
    busy = false;
    download.disabled = !original;
  }
}

const artwork = document.getElementById('artwork');
const archive = document.getElementById('archive');
artwork.addEventListener('change', () => receive(artwork, maxImageBytes, async bytes => {
  original = null;
  const pixel = await readImage(bytes);
  original = { bytes, pixel };
  report('Selected image pixel: ' + pixel);
}));
archive.addEventListener('change', () => receive(archive, maxImageBytes + zipOverhead, async bytes => {
  const imported = readArtworkZip(bytes);
  const pixel = await readImage(imported);
  if (original) {
    const matches = imported.length === original.bytes.length
      && imported.every((byte, index) => byte === original.bytes[index])
      && pixel === original.pixel;
    if (!matches) throw Error('ZIP image differs from the selected source.');
    report('PASS: ZIP bytes and canvas pixel match the selected image.');
  } else {
    report('Opened ZIP in a fresh session. Canvas pixel: ' + pixel);
  }
}));
download.addEventListener('click', () => {
  const bytes = writeArtworkZip(original.bytes);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'chibots-artwork-probe.zip';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  report('Download requested. Select the downloaded ZIP to verify it.');
});

async function checkBuiltIns() {
  artwork.disabled = archive.disabled = true;
  for (const sample of samples) {
    try {
      const pixel = await display('data:' + sample.type + ';base64,' + sample.base64);
      const [red, green, blue, alpha] = pixel.split(',').map(Number);
      if (red < 240 || green > 15 || blue > 15 || alpha !== 255) {
        throw Error('Expected an opaque red pixel. Read ' + pixel);
      }
      report('PASS: embedded ' + sample.type + ' pixel ' + pixel);
    } catch (error) {
      report('FAIL: embedded ' + sample.type + ': ' + error.message);
    }
  }
  artwork.disabled = archive.disabled = false;
}
checkBuiltIns();
