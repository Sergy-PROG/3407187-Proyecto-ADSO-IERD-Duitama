// Reduce una imagen a un cuadrado pequeño (por defecto 256x256, JPEG).
// Una foto de celular pesa varios MB; ya reducida pesa ~20-40 KB, que es lo que
// se guarda en la base de datos y viaja en cada respuesta de sesión.
const TIPOS_VALIDOS = ['image/jpeg', 'image/png', 'image/webp'];

export async function reducirImagen(archivo, { lado = 256, calidad = 0.85 } = {}) {
  if (!TIPOS_VALIDOS.includes(archivo.type)) {
    throw new Error('Usa una imagen en formato JPG, PNG o WebP');
  }

  let bitmap;
  try {
    // 'from-image' respeta la orientación de las fotos tomadas con el celular
    bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo leer la imagen. Prueba con otra en formato JPG o PNG');
  }

  // Recorte cuadrado centrado → escala a lado x lado
  const menor = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - menor) / 2;
  const sy = (bitmap.height - menor) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // las transparencias de un PNG se vuelven blancas (JPEG no las tiene)
  ctx.fillRect(0, 0, lado, lado);
  ctx.drawImage(bitmap, sx, sy, menor, menor, 0, 0, lado, lado);
  bitmap.close?.();

  return canvas.toDataURL('image/jpeg', calidad);
}
