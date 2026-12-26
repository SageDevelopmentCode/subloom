import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import type { Picked } from '@/lib/upload';

/** The system photo picker shows only what the person chooses, so it needs no permission. */
export async function pickPhoto(name = 'Your photo'): Promise<Picked | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const asset = result.assets?.[0];
  return asset
    ? { uri: asset.uri, name: readable(asset.fileName) ?? name, type: 'image', width: asset.width, height: asset.height }
    : null;
}

/** Throws 'denied' when camera access is off, and 'unavailable' when there is no camera. */
export async function takePhoto(name = 'Your photo'): Promise<Picked | null> {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) throw new Error('denied');
  let result: ImagePicker.ImagePickerResult;
  try {
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  } catch {
    throw new Error('unavailable');
  }
  const asset = result.assets?.[0];
  return asset ? { uri: asset.uri, name, type: 'image', width: asset.width, height: asset.height } : null;
}

export async function pickFile(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
  });
  const asset = result.assets?.[0];
  if (!asset) return null;
  const type = asset.mimeType === 'application/pdf' || /\.pdf$/i.test(asset.name) ? 'pdf' : 'image';
  return { uri: asset.uri, name: asset.name, type };
}

/** Android names a picked photo something like 19.jpg, which means nothing to anyone. */
function readable(name: string | null | undefined): string | null {
  return name && !/^\d+\.\w+$/.test(name) ? name : null;
}
