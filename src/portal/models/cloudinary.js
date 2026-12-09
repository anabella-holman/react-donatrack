/**
 * Sube una imagen a Cloudinary usando un upload preset unsigned
 * y devuelve la URL pública segura (`secure_url`).
 */
export async function uploadImageToCloudinary(file) {
  const cloudName = import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset) {
    throw new Error('Falta configurar VITE_CLOUDINARY_CLOUD_NAME y VITE_CLOUDINARY_UPLOAD_PRESET.');
  }
  if (!(file instanceof Blob) || file.size === 0) {
    throw new Error('El archivo de imagen seleccionado no es válido.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    { method: 'POST', body: formData },
  );

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.secure_url) {
    throw new Error(data?.error?.message || 'No se pudo subir la imagen a Cloudinary.');
  }

  return data.secure_url;
}
