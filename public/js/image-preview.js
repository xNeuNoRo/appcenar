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
  field.append(preview);

  let revision = 0;
  input.addEventListener('change', () => {
    const current = ++revision;
    const file = input.files?.[0];
    preview.hidden = true;
    image.removeAttribute('src');
    if (!file || file.size > 2 * 1024 * 1024) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return;

    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (current !== revision || typeof reader.result !== 'string') return;
      image.src = reader.result;
      caption.textContent = file.name + ' · Vista previa';
      preview.hidden = false;
    });
    reader.readAsDataURL(file);
  });
}
