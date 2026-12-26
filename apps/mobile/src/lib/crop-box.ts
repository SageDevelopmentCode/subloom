type Size = { width: number; height: number };

/** The middle part of a photo that a viewfinder of this shape was showing. */
export function cropBox(photo: Size, viewfinder: Size) {
  const ratio = viewfinder.width / viewfinder.height;
  const width = Math.floor(Math.min(photo.width, photo.height * ratio));
  const height = Math.floor(Math.min(photo.height, photo.width / ratio));
  return {
    originX: Math.floor((photo.width - width) / 2),
    originY: Math.floor((photo.height - height) / 2),
    width,
    height,
  };
}
