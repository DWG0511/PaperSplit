import fs from 'node:fs';
import path from 'node:path';

// 从导出的 PDF 中提取内嵌 JPEG 切片，用于人工核对切割结果
const dir = path.resolve('test/out');
const pdfs = fs.readdirSync(dir).filter(f => f.endsWith('.pdf'));
if (!pdfs.length) { console.log('没有 PDF'); process.exit(1); }

for (const name of pdfs) {
  const buf = fs.readFileSync(path.join(dir, name));
  const base = name.replace(/\.pdf$/i, '');
  let idx = 0, count = 0, pos = 0;
  while (pos < buf.length - 1) {
    if (buf[pos] === 0xff && buf[pos + 1] === 0xd8) {
      let end = pos + 2;
      while (end < buf.length - 1) {
        if (buf[end] === 0xff && buf[end + 1] === 0xd9) break;
        end++;
      }
      if (end >= buf.length - 1) break;
      const jpg = buf.subarray(pos, end + 2);
      if (jpg.length > 10000) {
        count++;
        fs.writeFileSync(path.join(dir, `${base}_slice${count}.jpg`), jpg);
      }
      pos = end + 2;
      idx++;
    } else pos++;
  }
  console.log(`${name}: 提取 ${count} 张切片`);
}
console.log(fs.readdirSync(dir).filter(f => f.endsWith('.jpg')).join('\n'));
