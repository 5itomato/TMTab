import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from 'node:crypto'
import { unzipSync, zipSync } from 'fflate'
import { checkPackage, root } from './check-package.mjs'

function encodeVarint(value) {
  const bytes = []
  let remaining = value >>> 0
  while (remaining >= 0x80) {
    bytes.push((remaining & 0x7f) | 0x80)
    remaining >>>= 7
  }
  bytes.push(remaining)
  return Buffer.from(bytes)
}

function encodeProtoBytes(fieldNumber, payload) {
  return Buffer.concat([
    encodeVarint((fieldNumber << 3) | 2),
    encodeVarint(payload.length),
    payload,
  ])
}

function uint32LE(value) {
  const buffer = Buffer.alloc(4)
  buffer.writeUInt32LE(value >>> 0, 0)
  return buffer
}

async function loadOrCreatePrivateKey(keyPath) {
  try {
    const pem = await readFile(keyPath, 'utf8')
    return { key: createPrivateKey(pem), created: false }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' })
    await writeFile(keyPath, pem, { mode: 0o600 })
    return { key: privateKey, created: true }
  }
}

function packCrx3(zipBuffer, privateKey) {
  const publicKey = createPublicKey(privateKey)
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' })
  const crxId = createHash('sha256').update(spkiDer).digest().subarray(0, 16)
  const extensionId = [...crxId]
    .map((byte) => String.fromCharCode(97 + (byte >> 4)) + String.fromCharCode(97 + (byte & 0x0f)))
    .join('')

  const signedHeaderData = encodeProtoBytes(1, crxId)
  const signedContent = Buffer.concat([
    Buffer.from('CRX3 SignedData\0', 'ascii'),
    uint32LE(signedHeaderData.length),
    signedHeaderData,
    zipBuffer,
  ])
  const signature = sign('RSA-SHA256', signedContent, privateKey)
  if (!verify('RSA-SHA256', signedContent, publicKey, signature)) {
    throw new Error('Generated CRX3 signature failed self-verification')
  }

  const proof = Buffer.concat([encodeProtoBytes(1, spkiDer), encodeProtoBytes(2, signature)])
  const header = Buffer.concat([encodeProtoBytes(2, proof), encodeProtoBytes(10000, signedHeaderData)])
  const crx = Buffer.concat([
    Buffer.from('Cr24', 'ascii'),
    uint32LE(3),
    uint32LE(header.length),
    header,
    zipBuffer,
  ])
  return { crx, extensionId }
}

const { dist, files, version } = await checkPackage()
const entries = Object.fromEntries(
  await Promise.all(
    files.map(async (file) => [
      relative(dist, file).replaceAll('\\', '/'),
      [new Uint8Array(await readFile(file)), { level: /\.(?:png|webp|woff2)$/.test(file) ? 0 : 6 }],
    ]),
  ),
)
const archive = Buffer.from(zipSync(entries))
if (!unzipSync(archive)['manifest.json']) throw new Error('manifest.json must be at the ZIP root')

const release = resolve(root, 'release')
await mkdir(release, { recursive: true })

const zipName = `tmtab-${version}.zip`
await writeFile(resolve(release, zipName), archive)
const zipDigest = createHash('sha256').update(archive).digest('hex')
await writeFile(resolve(release, `${zipName}.sha256`), `${zipDigest}  ${zipName}\n`)

const keyPath = resolve(root, process.env.TMT_CRX_KEY || 'dist.pem')
const { key: privateKey, created: keyCreated } = await loadOrCreatePrivateKey(keyPath)
const { crx, extensionId } = packCrx3(archive, privateKey)
const crxName = `tmtab-${version}.crx`
await writeFile(resolve(release, crxName), crx)
const crxDigest = createHash('sha256').update(crx).digest('hex')
await writeFile(resolve(release, `${crxName}.sha256`), `${crxDigest}  ${crxName}\n`)

const upgradingDoc = resolve(root, 'docs/UPGRADING.md')
try {
  await access(upgradingDoc)
  await copyFile(upgradingDoc, resolve(release, `tmtab-${version}-update.md`))
} catch {
  // Minimal release branches may omit docs/UPGRADING.md.
}

if (keyCreated) {
  console.log(`Generated new CRX signing key at ${relative(root, keyPath)} (keep private, never commit).`)
}
console.log(`${zipName}: ${(archive.byteLength / 1024 / 1024).toFixed(2)} MiB\nSHA-256: ${zipDigest}`)
console.log(
  `${crxName}: ${(crx.byteLength / 1024 / 1024).toFixed(2)} MiB (CRX3, ID: ${extensionId})\nSHA-256: ${crxDigest}`,
)
