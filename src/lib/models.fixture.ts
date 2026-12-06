// Test helper: builds GLB files by hand for the model checks.

/** A GLB with only a JSON chunk, which is all the checks read. */
export function glb(json: unknown): Buffer {
  let text = JSON.stringify(json)
  while (text.length % 4) text += ' '
  const body = Buffer.from(text)
  const head = Buffer.alloc(20)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(20 + body.length, 8)
  head.writeUInt32LE(body.length, 12)
  head.writeUInt32LE(0x4e4f534a, 16)
  return Buffer.concat([head, body])
}
