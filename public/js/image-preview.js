/**
 * Vista previa local de los archivos de imagen, sin subirlos ni sustituir
 * las validaciones de Multer y Sharp. Data URL compatible con la CSP existente.
 */
for (const input of document.querySelectorAll('input[type="file"][accept*="image/"]')) {
  if (!(input instanceof HTMLInputElement)) continue;
  const field = input.closest('.ac-field');
  if (!field) continue;

  const preview = document.createElement('figure');
  preview.className = 'ac-image-preview';
  preview.dataset.imagePreview = '';
  preview.hidden = true;
  const image = document.createElement('img');
  image.alt = 'Vista previa de la imagen seleccionada';
  const caption = document.createElement('figcaption');
  caption.className = 'small ac-muted';
  caption.setAttribute('role', 'status');
  preview.append(image, caption);
  const feedback = document.createElement('p');
  feedback.className = 'small ac-image-feedback mb-0';
  feedback.setAttribute('role', 'status');
  field.append(preview, feedback);

  let revision = 0;
  input.addEventListener('change', () => {
    const current = ++revision;
    const file = input.files?.[0];
    preview.hidden = true;
    image.removeAttribute('src');
    feedback.textContent = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      feedback.textContent = 'La imagen supera los 2 MB. Selecciona un archivo más pequeño.';
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      feedback.textContent = 'Selecciona una imagen JPEG, PNG o WebP.';
      return;
    }

    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (current !== revision || typeof reader.result !== 'string') return;
      image.src = reader.result;
      caption.textContent = file.name + ' · Vista previa';
      preview.hidden = false;
    });
    reader.addEventListener('error', () => {
      if (current === revision) feedback.textContent = 'No se pudo generar la vista previa.';
    });
    reader.readAsDataURL(file);
  });
}
