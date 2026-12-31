/** Image formats accepted for faculty photos. SVG is excluded because it can contain scripts. */
export const PHOTO_TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };
