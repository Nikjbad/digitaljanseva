import fs from 'fs/promises';
import path from 'path';
import ImageKit from 'imagekit';
import { env } from '../config/env.js';
import { decryptBuffer, encryptBuffer, sha256 } from '../utils/crypto.js';

class StorageService {
  constructor() {
    this.localBasePath = path.resolve(process.cwd(), env.localStoragePath);
    this.imagekit = null;
    if (
      env.storageDriver === 'imagekit' &&
      env.imagekitPublicKey &&
      env.imagekitPrivateKey &&
      env.imagekitUrlEndpoint
    ) {
      this.imagekit = new ImageKit({
        publicKey: env.imagekitPublicKey,
        privateKey: env.imagekitPrivateKey,
        urlEndpoint: env.imagekitUrlEndpoint,
      });
    }
  }

  get activeDriver() {
    return this.imagekit ? 'imagekit' : 'local';
  }

  /**
   * Uploads a document privately.
   * - If ImageKit keys are set in .env: uploads as `isPrivateFile: true` to ImageKit (never publicly accessible).
   * - Otherwise: encrypts with AES-256-GCM and stores on private local disk.
   */
  async putPrivateObject({ fileName, buffer, folder, encryptLocal = true }) {
    const checksumSha256 = sha256(buffer);

    if (this.imagekit) {
      const targetFolder = folder ? `${env.imagekitFolder}/${folder}` : env.imagekitFolder;
      const uploaded = await this.imagekit.upload({
        file: buffer,
        fileName,
        folder: targetFolder,
        useUniqueFileName: true,
        isPrivateFile: true,
      });
      return {
        storageDriver: 'imagekit',
        storageKey: uploaded.filePath,
        imagekitFileId: uploaded.fileId,
        checksumSha256,
        isEncrypted: false,
        encryptionIv: null,
        encryptionAuthTag: null,
      };
    }

    let payload = buffer;
    let encryptionIv = null;
    let encryptionAuthTag = null;
    if (encryptLocal) {
      const enc = encryptBuffer(buffer);
      payload = enc.encrypted;
      encryptionIv = enc.iv;
      encryptionAuthTag = enc.authTag;
    }

    const storageKey = `${folder ? `${folder}/` : ''}${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const fullPath = this.resolveLocalPath(storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, payload);

    return {
      storageDriver: 'local',
      storageKey,
      imagekitFileId: null,
      checksumSha256,
      isEncrypted: encryptLocal,
      encryptionIv,
      encryptionAuthTag,
    };
  }

  getImageKitSignedUrl(storageKey, expiresInSeconds = env.signedUrlExpiresSeconds) {
    if (!this.imagekit) return null;
    return this.imagekit.url({
      path: storageKey,
      signed: true,
      expireSeconds: expiresInSeconds,
    });
  }

  async getLocalDecryptedBuffer({ storageKey, isEncrypted, encryptionIv, encryptionAuthTag }) {
    const fullPath = this.resolveLocalPath(storageKey);
    const raw = await fs.readFile(fullPath);
    if (isEncrypted && encryptionIv && encryptionAuthTag) {
      return decryptBuffer(raw, encryptionIv, encryptionAuthTag);
    }
    return raw;
  }

  async deletePrivateObject(doc) {
    try {
      if (doc.storageDriver === 'imagekit' && this.imagekit && doc.imagekitFileId) {
        await this.imagekit.deleteFile(doc.imagekitFileId);
        return;
      }
      if (doc.storageDriver === 'local') {
        const fullPath = this.resolveLocalPath(doc.storageKey);
        await fs.unlink(fullPath);
      }
    } catch (err) {
      console.warn('[Storage] Delete warning:', err?.message);
    }
  }

  resolveLocalPath(storageKey) {
    const safeKey = String(storageKey || '').replace(/\.\./g, '').replace(/^\/+/, '');
    const resolved = path.resolve(this.localBasePath, safeKey);
    if (!resolved.startsWith(this.localBasePath)) {
      throw new Error('Invalid storage key');
    }
    return resolved;
  }
}

export const storageService = new StorageService();
