import { open } from "node:fs/promises";
// Convert the pinned Heretic checkpoint to WebLLM's Qwen3 q4 layout.
// Only the tokenizer, configuration and tensor layout come from MLC.
import { createHash } from "node:crypto";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";

const commit = "c3d06ae7c45a3af564174fbde6aa64d039235419";
const sha = "99dcdfbff0c0155f4716aac5942b1314a075a4e91a9fdb356c26ae4278047af8";
const root = "public/mind/c3d06ae7-v1/resolve";
const base = "https://huggingface.co/";
const checkpoint = "p-e-w/Qwen3-0.6B-heretic";
const layouts = {
  f16: "8c14ce481d4c692769976ad52afea453a102df19",
  f32: "9b4f0b05b08c692ea86fe151ea878406ad22f428",
};
const marker = root + "/READY";
if (existsSync(marker) && readFileSync(marker, "utf8") === sha) process.exit(0);

async function download(url) {
  const result = await fetch(url);
  if (!result.ok) throw new Error(url + " returned " + result.status);
  return result;
}

// Each part has its own timeout so a stalled connection can't hang the build.
// The complete checkpoint is still verified against the pinned SHA-256 below.
async function fetchCheckpoint(url, path) {
  const size = 1192135096;
  const chunk = 32 * 1024 * 1024;
  let next = 0,
    completed = 0;
  const file = await open(path, "w");
  async function worker() {
    while (next < size) {
      const start = next;
      next += chunk;
      const end = Math.min(size, start + chunk) - 1;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const result = await fetch(url, {
            headers: { Range: "bytes=" + start + "-" + end },
            signal: AbortSignal.timeout(120000),
          });
          if (
            result.status !== 206 ||
            result.headers.get("content-range") !==
              "bytes " + start + "-" + end + "/" + size
          ) {
            await result.body?.cancel();
            throw new Error("Unexpected range response " + result.status);
          }
          const bytes = new Uint8Array(await result.arrayBuffer());
          if (bytes.length !== end - start + 1)
            throw new Error("Incomplete model download");
          const written = await file.write(bytes, 0, bytes.length, start);
          if (written.bytesWritten !== bytes.length)
            throw new Error("Incomplete model write");
          completed += bytes.length;
          console.log(
            "Checkpoint download " + Math.floor((100 * completed) / size) + "%",
          );
          break;
        } catch (error) {
          if (attempt === 3) throw error;
          console.warn(
            "Retrying model part " + (start / chunk + 1),
            error.message,
          );
          await Bun.sleep(2000 * attempt);
        }
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: 4 }, worker));
  } finally {
    await file.close();
  }
}

const cache = "node_modules/.cache/heretic-" + commit + ".safetensors";
const downloadSource = !process.argv[2] && !existsSync(cache);
const source = process.argv[2] ?? (downloadSource ? cache + ".part" : cache);
if (downloadSource) {
  console.log("Fetching Qwen3 0.6B Heretic for browser conversion (1.19 GB)");
  mkdirSync("node_modules/.cache", { recursive: true });
  await fetchCheckpoint(
    base + checkpoint + "/resolve/" + commit + "/model.safetensors",
    source,
  );
}
const hash = createHash("sha256");
for await (const part of createReadStream(source)) hash.update(part);
if (hash.digest("hex") !== sha)
  throw new Error("Unexpected Heretic checkpoint. Check " + source);
console.log("Packing Qwen3 0.6B Heretic for WebGPU");

if (downloadSource) renameSync(source, cache);
const bytes = readFileSync(downloadSource ? cache : source);
const start = 8 + Number(bytes.readBigUInt64LE(0));
const tensors = JSON.parse(bytes.toString("utf8", 8, start));
function weights(name) {
  const {
    dtype,
    data_offsets: [from, to],
  } = tensors[name];
  if (dtype !== "BF16") throw new Error("Expected BF16 for " + name);
  return new Uint16Array(
    bytes.buffer,
    bytes.byteOffset + start + from,
    (to - from) / 2,
  );
}

// MLC fuses the attention and MLP projections in this order.
function projections(name) {
  const prefix = name.slice(0, -".q_weight".length);
  if (prefix.endsWith(".c_attn"))
    return ["q", "k", "v"].map((p) =>
      weights(prefix.replace(/c_attn$/, p + "_proj.weight")),
    );
  if (prefix.endsWith(".gate_up_proj"))
    return ["gate", "up"].map((p) =>
      weights(prefix.replace(/gate_up_proj$/, p + "_proj.weight")),
    );
  return [weights(prefix + ".weight")];
}

const lookup = new Float32Array(65536);
const bits = new Uint32Array(lookup.buffer);
for (let i = 0; i < bits.length; i++) bits[i] = i << 16;

// Each group of 32 weights shares one scale. Store eight unsigned nibbles
// per uint32, with zero represented by 7. Both GPU variants use the same ints.
function quantize(values, packed, scales, offset) {
  for (let i = 0; i < values.length; i += 32) {
    let peak = 0;
    for (let j = i; j < i + 32; j++) peak = Math.max(peak, values[j] & 32767);
    const scale = lookup[peak] / 7;
    scales[(offset + i) / 32] = scale;
    const inverse = scale ? 1 / scale : 0;
    for (let j = i; j < i + 32; j += 8) {
      let word = 0;
      for (let k = 0; k < 8; k++)
        word |= Math.round(lookup[values[j + k]] * inverse + 7) << (4 * k);
      packed[(offset + j) / 8] = word;
    }
  }
}

const layout = (type) =>
  base +
  "mlc-ai/Qwen3-0.6B-q4" +
  type +
  "_1-MLC/resolve/" +
  layouts[type] +
  "/";
const template = await (
  await download(layout("f16") + "tensor-cache.json")
).json();
const files = [];
const floats = new Map();
mkdirSync(root, { recursive: true });
for (const shard of template.records) {
  const ints = shard.records.filter((r) => r.dtype === "uint32");
  const total = ints.reduce((n, r) => n + r.nbytes, 0);
  if (!total) continue;
  const data = new Uint32Array(total / 4);
  let offset = 0;
  for (const meta of ints) {
    meta.byteOffset = offset;
    const target = data.subarray(offset / 4, (offset + meta.nbytes) / 4);
    const scales = new Float32Array(meta.nbytes / 16);
    let count = 0;
    for (const tensor of projections(meta.name)) {
      quantize(tensor, target, scales, count);
      count += tensor.length;
    }
    if (count !== meta.nbytes * 2)
      throw new Error("Shape mismatch for " + meta.name);
    floats.set(meta.name.replace(/\.q_weight$/, ".q_scale"), scales);
    offset += meta.nbytes;
  }
  writeFileSync(root + "/" + shard.dataPath, new Uint8Array(data.buffer));
  files.push({
    dataPath: "../" + shard.dataPath,
    format: "raw-shard",
    nbytes: total,
    records: ints,
  });
}

for (const type of Object.keys(layouts)) {
  const dir = root + "/" + type + "/";
  mkdirSync(dir, { recursive: true });
  const url = layout(type);
  const metadata = await (await download(url + "tensor-cache.json")).json();
  const records = metadata.records
    .flatMap((r) => r.records)
    .filter((r) => r.dtype !== "uint32");
  const nbytes = records.reduce((n, r) => n + r.nbytes, 0);
  const data = new Float32Array(nbytes / 2);
  let offset = 0;
  for (const r of records) {
    r.byteOffset = offset;
    const values = r.name.endsWith(".q_scale")
      ? floats.get(r.name)
      : Float32Array.from(weights(r.name), (v) => lookup[v]);
    if (!values || values.length * 2 !== r.nbytes)
      throw new Error("Shape mismatch for " + r.name);
    data.set(values, offset / 2);
    offset += r.nbytes;
  }
  const raw = new Uint32Array(data.buffer);
  const encoded =
    type === "f16"
      ? new Float16Array(data)
      : Uint16Array.from(raw, (v) => (v + 0x7fff + ((v >>> 16) & 1)) >>> 16);
  writeFileSync(dir + "scales.bin", new Uint8Array(encoded.buffer));
  metadata.records = [
    ...files,
    { dataPath: "scales.bin", format: "raw-shard", nbytes, records },
  ];
  writeFileSync(dir + "tensor-cache.json", JSON.stringify(metadata));
  for (const file of ["mlc-chat-config.json", "tokenizer.json"]) {
    await Bun.write(dir + file, await download(url + file));
  }
}
await Bun.write(
  root + "/LICENSE.txt",
  await download("https://www.apache.org/licenses/LICENSE-2.0.txt"),
);
writeFileSync(
  root + "/NOTICE.txt",
  "Qwen3-0.6B by the Qwen team, modified by p-e-w (Heretic) and quantized here to 4-bit MLC format.\n" +
    base +
    checkpoint +
    "/tree/" +
    commit +
    "\n" +
    layout("f16") +
    "\n" +
    layout("f32") +
    "\n",
);
writeFileSync(marker, sha);
