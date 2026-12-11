import { useSyncExternalStore } from 'react';

/** Profile photo, stored on this device only (resized JPEG data URL). */
const KEY = 'profile_photo';
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const emit = () => listeners.forEach((l) => l());

export const useProfilePhoto = () =>
  useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, read, () => null);

export function clearProfilePhoto() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } emit(); }

/** Center-crops to a square and downsizes to 320px. Throws if the file is not a decodable image. */
export async function setProfilePhoto(file: File): Promise<void> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height), out = 320;
  const c = document.createElement('canvas'); c.width = c.height = out;
  const ctx = c.getContext('2d'); if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
  bmp.close?.();
  localStorage.setItem(KEY, c.toDataURL('image/jpeg', 0.86));
  emit();
}
