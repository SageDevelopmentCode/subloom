import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { cropBox } from '@/lib/crop-box';

/** Cuts a camera photo down to what the person saw on screen, so an ID fills the picture. */
export async function cropToViewfinder(uri: string, viewfinder: { width: number; height: number }) {
  // Rendering first turns the photo upright, so its sides match what was on screen.
  const upright = await ImageManipulator.manipulate(uri).renderAsync();
  const image = await ImageManipulator.manipulate(upright).crop(cropBox(upright, viewfinder)).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  try {
    new File(uri).delete();
    // eslint-disable-next-line no-restricted-syntax -- The file is already gone.
  } catch {
    // Already gone.
  }
  return { uri: saved.uri, width: saved.width, height: saved.height };
}
