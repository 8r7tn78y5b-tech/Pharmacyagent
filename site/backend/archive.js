const zlib = require("node:zlib");
const path = require("node:path");
const { unzipEntries } = require("./spreadsheet");

function parseOctal(buffer) {
  const value = buffer.toString("ascii").replace(/\0.*$/, "").trim();
  return value ? Number.parseInt(value, 8) || 0 : 0;
}

function untarEntries(buffer) {
  const entries = new Map();
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const nameRaw = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const prefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const name = (prefix ? `${prefix}/${nameRaw}` : nameRaw).replaceAll("\\", "/").replace(/^\.\//, "");
    const size = parseOctal(header.subarray(124, 136));
    const type = String.fromCharCode(header[156] || 48);
    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    if (dataEnd > buffer.length) throw new Error("TAR 文件内容越界");
    if (name && ["0", "\0", "7"].includes(type)) {
      entries.set(name, Buffer.from(buffer.subarray(dataStart, dataEnd)));
    }
    offset = dataStart + Math.ceil(size / 512) * 512;
  }
  return entries;
}

function unpackArchive(buffer, filename) {
  const lower = String(filename || "").toLowerCase();
  if (lower.endsWith(".zip") || lower.endsWith(".xlsx")) return unzipEntries(buffer);
  if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) {
    return untarEntries(zlib.gunzipSync(buffer, { maxOutputLength: 500 * 1024 * 1024 }));
  }
  if (lower.endsWith(".tar")) return untarEntries(buffer);
  return new Map([[path.basename(filename || "result.txt"), buffer]]);
}

function buildZip(entries) {
  const names = Object.keys(entries);
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const name of names) {
    const nameBuffer = Buffer.from(name.replaceAll("\\", "/"), "utf8");
    const content = Buffer.isBuffer(entries[name])
      ? entries[name]
      : Buffer.from(String(entries[name] ?? ""), "utf8");
    const compressed = zlib.deflateRawSync(content, { level: 6 });
    const crc = zlib.crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuffer, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

module.exports = {
  untarEntries,
  unpackArchive,
  buildZip,
};
