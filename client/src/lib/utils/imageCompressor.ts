/**
 * Compresses an image file (JPEG, PNG, WebP) to stay within target dimensions and size
 * without losing document readability. If the file is not an image (e.g. PDF),
 * it returns the original file untouched.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.82,
  maxSizeBytes = 4 * 1024 * 1024,
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    return file;
  }

  // If already under 1 MB and reasonable size, skip compression
  if (file.size <= 1024 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);

      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          // If compressed blob is smaller or file was over limit, use compressed file
          if (blob.size < file.size || file.size > maxSizeBytes) {
            const extension = file.type === "image/png" ? ".png" : ".jpg";
            const newName = file.name.replace(/\.[^/.]+$/, "") + extension;
            const compressed = new File([blob], newName, {
              type: blob.type || file.type,
              lastModified: Date.now(),
            });
            resolve(compressed);
          } else {
            resolve(file);
          }
        },
        file.type === "image/png" ? "image/png" : "image/jpeg",
        quality,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });
}
