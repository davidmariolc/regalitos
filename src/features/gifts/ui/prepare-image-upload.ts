import { maxImageBytes } from "../domain/gift";

// Dejar margen para el formulario dentro del límite de petición de Vercel.
// El servidor vuelve a decodificar y validar la imagen recibida.
export async function prepareImageUpload(file: File) {
  if (file.size <= 4_000_000) {
    return file;
  }
  if (
    file.size > maxImageBytes ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  ) {
    return null;
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92)
    );
  } finally {
    image.close();
  }
}
