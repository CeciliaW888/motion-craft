import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";

export function decodeImages(images) {
  return images.map(({ data }) => {
    if (
      typeof data !== "string" ||
      data.length > 2800000 ||
      !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)
    )
      throw Error("Invalid attachment");
    const bytes = Buffer.from(data, "base64");
    if (
      bytes.length < 16 ||
      bytes.length > 2_000_000 ||
      bytes[0] !== 255 ||
      bytes[1] !== 216 ||
      bytes[2] !== 255 ||
      bytes.at(-2) !== 255 ||
      bytes.at(-1) !== 217
    )
      throw Error("Expected a JPEG preview up to 2 MB");
    return bytes;
  });
}
export function stageImages(buffers, saveIn) {
  if (!buffers.length) return { args: [], links: "", cleanup() {} };
  const folder = saveIn
    ? path.join(saveIn, "brief-" + randomUUID())
    : fs.mkdtempSync(path.join(os.tmpdir(), "motioncraft-images-"));
  if (saveIn) fs.mkdirSync(folder);
  const paths = buffers.map((_, i) =>
    path.join(folder, "image-" + (i + 1) + ".jpg"),
  );
  const cleanup = () => {
    if (saveIn) return;
    for (const file of paths) fs.rmSync(file, { force: true });
    fs.rmdirSync(folder);
  };
  try {
    buffers.forEach((bytes, i) =>
      fs.writeFileSync(paths[i], bytes, { flag: "wx", mode: 0o600 }),
    );
    return {
      args: paths.flatMap((p) => ["--image", p]),
      links: paths
        .map(
          (p, i) =>
            "![Image " +
            (i + 1) +
            "](" +
            path.basename(folder) +
            "/" +
            path.basename(p) +
            ")",
        )
        .join("\n"),
      cleanup,
    };
  } catch (e) {
    cleanup();
    throw e;
  }
}
