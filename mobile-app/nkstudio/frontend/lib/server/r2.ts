/**
 * Cloudflare R2 helper (S3-compatible API, zero egress fees).
 *
 * Env:
 *   R2_ACCOUNT_ID          Cloudflare account ID
 *   R2_ACCESS_KEY_ID       R2 API token → Access Key ID
 *   R2_SECRET_ACCESS_KEY   R2 API token → Secret Access Key
 *   R2_BUCKET              bucket name, e.g. studio-photos
 *   R2_PUBLIC_BASE_URL     optional custom domain for public files, e.g. https://media.example.com
 *
 * Keep the bucket PRIVATE. Galleries get short-lived signed URLs, so "locked until paid"
 * downloads can't be bypassed by guessing a public link.
 */
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";

let client: S3Client | null = null;

export function r2Configured() {
  return Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);
}

function r2() {
  if (!r2Configured()) throw new Error("Cloudflare R2 is not configured (R2_* env vars missing)");
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
      // R2 doesn't support the SDK's default CRC32 checksums on presigned uploads.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return client;
}

const bucket = () => process.env.R2_BUCKET!;

/* ---------------- Keys ---------------- */

/** Safe, readable file name: "DSC 0412 (1).JPG" -> "dsc-0412-1.jpg" */
export function sanitizeFileName(name: string) {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFKD")
    .replace(/[^\w-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 80);
  const ext = dot > 0 ? name.slice(dot + 1).replace(/[^\w]/g, "").toLowerCase().slice(0, 8) : "";
  return `${base || "photo"}${ext ? "." + ext : ""}`;
}

/** studios/{studioId}/events/{eventId}/{uuid}-{name} — the prefix is how we prove ownership later. */
export function photoKey(studioId: string, eventId: string, fileName: string) {
  return `${eventPrefix(studioId, eventId)}${randomUUID()}-${sanitizeFileName(fileName)}`;
}

export function eventPrefix(studioId: string, eventId: string) {
  return `studios/${studioId}/events/${eventId}/`;
}

export function publicUrlFor(key: string) {
  const base = process.env.R2_PUBLIC_BASE_URL?.replace(/\/+$/, "");
  return base ? `${base}/${key}` : null;
}

/* ---------------- Signed URLs ---------------- */

/**
 * Presigned PUT. Content-Type and Content-Length are part of the signature, so the browser
 * must upload exactly the file it declared (no swapping in a bigger file).
 */
export function presignUpload(key: string, contentType: string, contentLength: number, expiresIn = 15 * 60) {
  return getSignedUrl(
    r2(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType, ContentLength: contentLength }),
    { expiresIn, signableHeaders: new Set(["content-type", "content-length"]) },
  );
}

/** Presigned GET for viewing (inline) or downloading (attachment with the original file name). */
export function presignDownload(key: string, opts: { fileName?: string; attachment?: boolean; expiresIn?: number } = {}) {
  const disposition = opts.attachment
    ? `attachment; filename="${(opts.fileName ?? "photo").replace(/["\\\r\n]/g, "")}"`
    : "inline";
  return getSignedUrl(r2(), new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: disposition }), {
    expiresIn: opts.expiresIn ?? 60 * 60,
  });
}

/* ---------------- Object operations ---------------- */

/** Real size/type of an uploaded object (never trust the browser's numbers). null if missing. */
export async function headObject(key: string) {
  try {
    const res = await r2().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: Number(res.ContentLength ?? 0), contentType: res.ContentType ?? "" };
  } catch (err) {
    const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || (err as Error).name === "NotFound") return null;
    throw err;
  }
}

export async function deleteObject(key: string) {
  await r2().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function deleteObjects(keys: string[]) {
  for (let i = 0; i < keys.length; i += 1000) {
    await r2().send(
      new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true } }),
    );
  }
}
