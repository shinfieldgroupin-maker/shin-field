export interface GpsResult {
  lat: number;
  lng: number;
  accuracy: number;
  capturedAt: string;
}

export function captureOneTimeGps(): Promise<GpsResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS is not supported on this device/browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          capturedAt: new Date().toISOString(),
        });
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable GPS to attach coordinates.'
            : err.code === err.TIMEOUT
            ? 'GPS request timed out. Please try again outdoors.'
            : 'Unable to fetch GPS location.';
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  });
}

export interface CompressedPhoto {
  dataUrl: string;
  mimeType: 'image/jpeg';
  sizeBytes: number;
  capturedAt: string;
}

export async function compressMeterPhoto(file: File): Promise<CompressedPhoto> {
  const maxDimension = 920;
  const targetMaxChars = 360000; // safely below 450,000 rule limit

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image file.'));
    image.src = dataUrl;
  });

  let width = img.width;
  let height = img.height;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas compression unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.72;
  let output = canvas.toDataURL('image/jpeg', quality);
  while (output.length > targetMaxChars && quality > 0.35) {
    quality -= 0.1;
    output = canvas.toDataURL('image/jpeg', quality);
  }

  if (output.length > 445000) {
    throw new Error('Image is too large even after compression. Please pick a smaller photo.');
  }

  return {
    dataUrl: output,
    mimeType: 'image/jpeg',
    sizeBytes: output.length,
    capturedAt: new Date().toISOString(),
  };
}

export async function urlToCompressedPhoto(url: string): Promise<CompressedPhoto | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const file = new File([blob], 'sample.jpg', { type: blob.type || 'image/jpeg' });
    return await compressMeterPhoto(file);
  } catch {
    return null;
  }
}
