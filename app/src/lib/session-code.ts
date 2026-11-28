// Mosque QR codes encode khutbah://live/<CODE> (or an https link ending the
// same way); a bare code is accepted too.
export function parseSessionCode(data: string): string | null {
  const match = data.trim().match(/(?:live\/)?([A-Za-z0-9]{4,12})\/?$/);
  return match ? match[1].toUpperCase() : null;
}
