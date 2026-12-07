import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

type UploadFolder = 'audio' | 'assets' | 'sources';
type CloudinaryResourceType = 'image' | 'video' | 'raw';

@Injectable()
export class CloudStorageService {
  private readonly logger = new Logger(CloudStorageService.name);

  constructor(private readonly config: ConfigService) {}

  private getCredentials() {
    const cloudName = String(this.config.get<string>('CLOUDINARY_CLOUD_NAME') || '').trim();
    const apiKey = String(this.config.get<string>('CLOUDINARY_API_KEY') || '').trim();
    const apiSecret = String(this.config.get<string>('CLOUDINARY_API_SECRET') || '').trim();
    return { cloudName, apiKey, apiSecret };
  }

  get isCloudinaryConfigured(): boolean {
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    return Boolean(cloudName && apiKey && apiSecret);
  }

  private detectResourceType(filename: string, mimeType?: string): CloudinaryResourceType {
    const ext = path.extname(filename).toLowerCase();
    const mime = String(mimeType || '').toLowerCase();
    if (
      mime.startsWith('audio/') ||
      mime.startsWith('video/') ||
      ['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.webm', '.flac'].includes(ext)
    ) {
      return 'video';
    }
    if (
      mime.startsWith('image/') ||
      ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg'].includes(ext)
    ) {
      return 'image';
    }
    return 'raw';
  }

  private async uploadToCloudinary(
    buf: Buffer,
    folder: UploadFolder,
    filename: string,
    mimeType?: string,
  ): Promise<string> {
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    const resourceType = this.detectResourceType(filename, mimeType);
    const timestamp = Math.floor(Date.now() / 1000);
    const cloudFolder = `supermoc/${folder}`;

    const ext = path.extname(filename);
    const base = path
      .basename(filename, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 60) || 'file';
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    // Preserve extension in public_id for raw files so CDN URLs stay intuitive
    const publicId = resourceType === 'raw' ? `${uniqueSuffix}-${base}${ext}` : `${uniqueSuffix}-${base}`;

    const paramPairs: Record<string, string> = {
      folder: cloudFolder,
      public_id: publicId,
      timestamp: String(timestamp),
    };
    const toSign =
      Object.keys(paramPairs)
        .sort()
        .map((k) => `${k}=${paramPairs[k]}`)
        .join('&') + apiSecret;
    const signature = crypto.createHash('sha1').update(toSign).digest('hex');

    const form = new FormData();
    const blob = new Blob([new Uint8Array(buf)], {
      type: mimeType || 'application/octet-stream',
    });
    form.append('file', blob, filename);
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', cloudFolder);
    form.append('public_id', publicId);
    form.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`;
    const res = await fetch(endpoint, { method: 'POST', body: form });
    const data: any = await res.json().catch(() => ({}));

    if (!res.ok || !data?.secure_url) {
      const msg = data?.error?.message || `Cloudinary upload failed (${res.status})`;
      throw new Error(msg);
    }

    return String(data.secure_url);
  }

  /** Persists a Multer disk file to Cloudinary (if configured) or keeps local /uploads URL. */
  async persistMulterFile(file: Express.Multer.File, folder: UploadFolder): Promise<string> {
    if (!this.isCloudinaryConfigured) {
      return `/uploads/${folder}/${path.basename(file.path)}`;
    }

    try {
      const buf = fs.readFileSync(file.path);
      const url = await this.uploadToCloudinary(buf, folder, file.originalname || path.basename(file.path), file.mimetype);
      try {
        fs.unlinkSync(file.path);
      } catch {}
      return url;
    } catch (err: any) {
      this.logger.warn(`Cloudinary upload failed (${err?.message}); falling back to local disk`);
      return `/uploads/${folder}/${path.basename(file.path)}`;
    }
  }

  /** Persists an in-memory buffer to Cloudinary (if configured) or writes it under local uploads/. */
  async persistBuffer(
    buf: Buffer,
    folder: UploadFolder,
    filename: string,
    mimeType?: string,
  ): Promise<string> {
    if (this.isCloudinaryConfigured) {
      try {
        return await this.uploadToCloudinary(buf, folder, filename, mimeType);
      } catch (err: any) {
        this.logger.warn(`Cloudinary buffer upload failed (${err?.message}); writing to local disk`);
      }
    }

    const targetDir = path.join(process.cwd(), 'uploads', folder);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, filename), buf);
    return `/uploads/${folder}/${filename}`;
  }
}
