// The preview and saved photo share the same portrait crop.
export const CAMERA_PREVIEW_ASPECT_RATIO = 3 / 4;

export function cameraCoverCrop(width: number, height: number) {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        throw new RangeError("Camera dimensions must be positive");
    }
    const cropWidth = Math.min(width, height * CAMERA_PREVIEW_ASPECT_RATIO);
    const cropHeight = Math.min(height, width / CAMERA_PREVIEW_ASPECT_RATIO);
    return {
        x: (width - cropWidth) / 2,
        y: (height - cropHeight) / 2,
        width: cropWidth,
        height: cropHeight,
    };
}
