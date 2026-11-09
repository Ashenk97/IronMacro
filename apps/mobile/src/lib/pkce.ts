type DigestAlgorithm = string | { name: string };

export interface PkceTarget {
  getRandomValues?: (array: ArrayBufferView) => ArrayBufferView;
  subtle?: {
    digest?: (algorithm: DigestAlgorithm, data: ArrayBuffer | ArrayBufferView) => Promise<ArrayBuffer>;
  };
}

export interface PkceSource {
  randomBytes: (byteLength: number) => Uint8Array;
  sha256: (data: ArrayBuffer | ArrayBufferView) => Promise<ArrayBuffer>;
}

/**
 * Supabase builds the S256 challenge with WebCrypto. Hermes has getRandomValues
 * and no subtle.digest, so the missing pieces are filled from expo-crypto.
 * An implementation that is already present is left in place.
 */
export function installPkceCrypto(target: PkceTarget, source: PkceSource): boolean {
  try {
    if (typeof target.getRandomValues !== "function") {
      target.getRandomValues = (array) => {
        fillRandom(array, source.randomBytes);
        return array;
      };
    }
    if (typeof target.subtle?.digest === "function") return true;
    const digest = async (algorithm: DigestAlgorithm, data: ArrayBuffer | ArrayBufferView) => {
      const name = typeof algorithm === "string" ? algorithm : algorithm.name;
      if (name.toUpperCase() !== "SHA-256") throw new Error(`Unsupported digest ${name}`);
      return source.sha256(data);
    };
    if (target.subtle) target.subtle.digest = digest;
    else target.subtle = { digest };
    return typeof target.subtle.digest === "function";
  } catch {
    return false;
  }
}

function fillRandom(array: ArrayBufferView, randomBytes: (byteLength: number) => Uint8Array): void {
  const view = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  let offset = 0;
  while (offset < view.length) {
    const length = Math.min(1024, view.length - offset);
    view.set(randomBytes(length).subarray(0, length), offset);
    offset += length;
  }
}
