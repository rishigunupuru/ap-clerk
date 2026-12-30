/** Gets a chosen file ready to send: checks its type and size, and shrinks big photos in the browser. */

export const MAX_BYTES = 4 * 1024 * 1024;
const MAX_PHOTO_SIDE = 2200;
const PHOTO_TYPES = ["image/jpeg", "image/png"];

export const ACCEPTED_TYPES = ["application/pdf", ...PHOTO_TYPES];

/** Returns the file to send, or throws an Error that says what is wrong with it. */
export async function prepareUpload(file: File): Promise<File> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error(`${file.name} isn't a PDF, JPG or PNG. Choose one of those.`);
  }
  if (file.size === 0) throw new Error(`${file.name} is empty. Choose another file.`);

  const ready = PHOTO_TYPES.includes(file.type) ? await shrinkPhoto(file) : file;
  if (ready.size > MAX_BYTES) {
    throw new Error(`${file.name} is ${(ready.size / 1024 / 1024).toFixed(1)} MB. The limit is 4 MB.`);
  }
  return ready;
}

/** Phone photos are often 10 MB. A copy with a 2,200 pixel side is still easy to read. */
async function shrinkPhoto(file: File): Promise<File> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} couldn't be opened as a picture. Choose another file.`);
  });
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.width, image.height));
  if (scale === 1 && file.size <= MAX_BYTES) return file;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error(`${file.name} couldn't be made smaller. Choose a smaller photo.`);
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
