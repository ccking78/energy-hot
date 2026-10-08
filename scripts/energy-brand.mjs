import sharp from "sharp";import{writeFile}from"node:fs/promises";
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="#176b75"/><path d="M286 65 126 284h107l-17 163 170-239H278z" fill="#eefdf6"/></svg>';
await writeFile("industry/brand/logo.svg",svg);
for(const[file,size]of[["icon.png",512],["icon-192.png",192],["apple-icon.png",180]])await sharp(Buffer.from(svg)).resize(size,size).png().toFile("industry/brand/"+file);
const png=await sharp(Buffer.from(svg)).resize(32,32).png().toBuffer();const header=Buffer.alloc(22);header.writeUInt16LE(1,2);header.writeUInt16LE(1,4);header[6]=32;header[7]=32;header.writeUInt16LE(1,10);header.writeUInt16LE(32,12);header.writeUInt32LE(png.length,14);header.writeUInt32LE(22,18);await writeFile("industry/brand/favicon.ico",Buffer.concat([header,png]));
console.log("Energy Hot brand files generated.");
