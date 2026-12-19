export const cvLimit = 12000;

export async function readCv(file: File): Promise<string> {
  if (file.size > 5 * 1024 * 1024) throw new Error('size');
  if (/\.txt$/i.test(file.name))
    return (await file.text()).trim().slice(0, cvLimit);
  if (!/\.pdf$/i.test(file.name)) throw new Error('type');

  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  const { default: workerUrl } =
    await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: false,
  });
  try {
    const document = await task.promise;
    let text = '';
    for (
      let index = 1;
      index <= Math.min(10, document.numPages) && text.length < cvLimit;
      index++
    ) {
      const page = await document.getPage(index);
      const content = await page.getTextContent();
      text +=
        content.items.map((item) => ('str' in item ? item.str : '')).join(' ') +
        '\n';
    }
    return text.trim().slice(0, cvLimit);
  } finally {
    await task.destroy();
  }
}
