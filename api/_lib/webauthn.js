import crypto from 'node:crypto';

export function base64UrlToBuffer(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

export function bufferToBase64Url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Minimal deterministic CBOR decoder for WebAuthn attestationObject & COSE keys
export function decodeCbor(buf, offset = 0) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  let pos = offset;

  function readLen(ai) {
    if (ai < 24) return ai;
    if (ai === 24) { const v = b.readUInt8(pos); pos += 1; return v; }
    if (ai === 25) { const v = b.readUInt16BE(pos); pos += 2; return v; }
    if (ai === 26) { const v = b.readUInt32BE(pos); pos += 4; return v; }
    throw new Error('Unsupported CBOR length');
  }

  function readItem() {
    const initial = b.readUInt8(pos);
    pos += 1;
    const major = initial >> 5;
    const ai = initial & 0x1f;
    if (major === 0) return readLen(ai);
    if (major === 1) return -1 - readLen(ai);
    if (major === 2) {
      const len = readLen(ai);
      const out = b.subarray(pos, pos + len);
      pos += len;
      return out;
    }
    if (major === 3) {
      const len = readLen(ai);
      const out = b.subarray(pos, pos + len).toString('utf8');
      pos += len;
      return out;
    }
    if (major === 4) {
      const len = readLen(ai);
      const arr = [];
      for (let i = 0; i < len; i += 1) arr.push(readItem());
      return arr;
    }
    if (major === 5) {
      const len = readLen(ai);
      const obj = new Map();
      for (let i = 0; i < len; i += 1) {
        const k = readItem();
        const v = readItem();
        obj.set(k, v);
      }
      return obj;
    }
    if (major === 7) {
      if (ai === 20) return false;
      if (ai === 21) return true;
      if (ai === 22) return null;
      return undefined;
    }
    throw new Error('Unsupported CBOR type: ' + major);
  }

  return { value: readItem(), bytesRead: pos - offset };
}

export function coseKeyToSpkiPem(coseMap) {
  const kty = coseMap.get(1);
  const alg = coseMap.get(3);

  // EC2 P-256 (ES256 = -7)
  if (kty === 2 && alg === -7) {
    const x = Buffer.from(coseMap.get(-2));
    const y = Buffer.from(coseMap.get(-3));
    if (x.length !== 32 || y.length !== 32) throw new Error('Invalid EC2 coordinates');
    const uncompressedPoint = Buffer.concat([Buffer.from([0x04]), x, y]);
    // ASN.1 SPKI header for EC P-256 (prime256v1)
    const spkiPrefix = Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200', 'hex');
    const der = Buffer.concat([spkiPrefix, uncompressedPoint]);
    const pem = `-----BEGIN PUBLIC KEY-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END PUBLIC KEY-----`;
    return { pem, alg: -7 };
  }

  // RSA (RS256 = -257)
  if (kty === 3 && alg === -257) {
    const n = Buffer.from(coseMap.get(-1));
    const e = Buffer.from(coseMap.get(-2));
    const keyObj = crypto.createPublicKey({
      key: {
        kty: 'RSA',
        n: bufferToBase64Url(n),
        e: bufferToBase64Url(e),
      },
      format: 'jwk',
    });
    return { pem: keyObj.export({ type: 'spki', format: 'pem' }).toString(), alg: -257 };
  }

  throw new Error(`خوارزمية مفتاح غير مدعومة (alg=${alg})`);
}

export function parseAttestationAuthData(authData) {
  const buf = Buffer.from(authData);
  const rpIdHash = buf.subarray(0, 32);
  const flags = buf.readUInt8(32);
  const signCount = buf.readUInt32BE(33);
  const hasAttested = (flags & 0x40) !== 0;
  if (!hasAttested) throw new Error('Missing attested credential data');
  const credIdLen = buf.readUInt16BE(53);
  const credentialId = buf.subarray(55, 55 + credIdLen);
  const coseBytes = buf.subarray(55 + credIdLen);
  const { value: coseMap } = decodeCbor(coseBytes, 0);
  const { pem, alg } = coseKeyToSpkiPem(coseMap);
  return {
    rpIdHash,
    flags,
    signCount,
    credentialIdB64Url: bufferToBase64Url(credentialId),
    publicKeySpkiPem: pem,
    alg,
  };
}

export function getExpectedRpId(req) {
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
  return hostHeader.split(':')[0].toLowerCase();
}

export function getAllowedOrigins(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const allowed = new Set();
  if (host) {
    const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
    allowed.add(`https://${host}`);
    if (isLocal) allowed.add(`http://${host}`);
  }
  if (process.env.VERCEL_URL) {
    allowed.add(`https://${String(process.env.VERCEL_URL).trim().toLowerCase()}`);
  }
  if (process.env.SITE_URL) {
    allowed.add(String(process.env.SITE_URL).trim().replace(/\/+$/, '').toLowerCase());
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const o of String(process.env.ALLOWED_ORIGINS).split(',')) {
      const clean = o.trim().replace(/\/+$/, '').toLowerCase();
      if (clean) allowed.add(clean);
    }
  }
  return allowed;
}

export function isAllowedOrigin(origin, req) {
  if (!origin || typeof origin !== 'string') return false;
  const norm = origin.trim().replace(/\/+$/, '').toLowerCase();
  return getAllowedOrigins(req).has(norm);
}

export function getExpectedOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  return `${proto}://${host}`;
}

export function verifyAssertionSignature({ publicKeySpkiPem, alg, authDataBuf, clientDataJsonBuf, signatureBuf }) {
  const clientDataHash = crypto.createHash('sha256').update(clientDataJsonBuf).digest();
  const signedData = Buffer.concat([authDataBuf, clientDataHash]);
  if (alg === -7 || alg === -257) {
    return crypto.verify('sha256', signedData, publicKeySpkiPem, signatureBuf);
  }
  return false;
}
