import { readFile, writeFile } from 'node:fs/promises';
import pngToIco from 'png-to-ico';

const source = new URL('../resources/icon.png', import.meta.url);
const target = new URL('../resources/icon.ico', import.meta.url);
const png = await readFile(source);
await writeFile(target, await pngToIco(png));
console.log('Đã tạo resources/icon.ico');
