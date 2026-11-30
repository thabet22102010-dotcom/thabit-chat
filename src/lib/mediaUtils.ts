import { VALIDATION_LIMITS } from '../types/chat';

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذّر قراءة الملف المحدد.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ملف الصورة غير صالح أو تالف.'));
    img.src = src;
  });
}

export async function compressImageToDataUrl(
  file: File,
  maxWidth: number,
  maxBytes: number
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (PNG, JPG, WebP, GIF).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Preserve animated GIFs directly when within byte limit
  if (file.type === 'image/gif') {
    if (rawDataUrl.length <= maxBytes) {
      return rawDataUrl;
    }
    throw new Error('حجم صورة GIF المتحركة كبير جدًا. يرجى اختيار ملف أصغر.');
  }

  if (rawDataUrl.length <= maxBytes * 0.6) {
    return rawDataUrl;
  }

  const img = await loadImageElement(rawDataUrl);
  let targetWidth = Math.min(maxWidth, img.naturalWidth || maxWidth);
  let targetHeight = Math.max(
    1,
    Math.round(((img.naturalHeight || maxWidth) / (img.naturalWidth || maxWidth)) * targetWidth)
  );

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('المتصفح لا يدعم ضغط الصور.');
  }

  const qualities = [0.85, 0.72, 0.58, 0.45, 0.34];
  for (let scaleStep = 0; scaleStep < 3; scaleStep++) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/webp', q);
      if (candidate.length <= maxBytes) {
        return candidate;
      }
      const jpegCandidate = canvas.toDataURL('image/jpeg', q);
      if (jpegCandidate.length <= maxBytes) {
        return jpegCandidate;
      }
    }

    targetWidth = Math.max(120, Math.round(targetWidth * 0.72));
    targetHeight = Math.max(120, Math.round(targetHeight * 0.72));
  }

  throw new Error('تعذّر ضغط الصورة للحجم المطلوب. يرجى اختيار صورة أصغر.');
}

function getAudioDurationViaElement(objectUrl: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';

    const cleanup = () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.src = '';
    };

    audio.onloadedmetadata = () => {
      const dur = audio.duration;
      cleanup();
      if (Number.isFinite(dur) && dur > 0) {
        resolve(dur);
      } else {
        reject(new Error('تعذّر قراءة مدة المقطع الصوتي.'));
      }
    };

    audio.onerror = () => {
      cleanup();
      reject(new Error('صيغة الملف الصوتي غير مدعومة في هذا المتصفح.'));
    };

    audio.src = objectUrl;
  });
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function downsampleAudioToCompactWavDataUrl(
  file: File,
  maxBytes: number
): Promise<{ dataUrl: string; durationSec: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('حجم الملف الصوتي كبير جدًا ولا يدعم المتصفح ضغطه.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const tempCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await tempCtx.decodeAudioData(arrayBuffer);
  } finally {
    tempCtx.close().catch(() => {});
  }

  const durationSec = decoded.duration;
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error('تعذّر قراءة مدة المقطع الصوتي.');
  }
  if (durationSec > VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC + 0.05) {
    throw new Error(
      `مدة المقطع الصوتي (${durationSec.toFixed(1)} ثانية) تتجاوز الحد الأقصى المسموح به (${VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثوانٍ فقط).`
    );
  }

  const sampleRates = [16000, 12000, 8000, 6000];
  for (const sr of sampleRates) {
    const length = Math.max(1, Math.ceil(durationSec * sr));
    const offline = new OfflineAudioContext(1, length, sr);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const wavBlob = encodeMonoWav(rendered.getChannelData(0), sr);
    const wavDataUrl = await readFileAsDataUrl(wavBlob);
    if (wavDataUrl.length <= maxBytes) {
      return { dataUrl: wavDataUrl, durationSec };
    }
  }

  throw new Error('حجم المقطع الصوتي يتجاوز الحد المسموح به للتخزين.');
}

export async function processSoundClipFile(
  file: File
): Promise<{ audioDataUrl: string; durationSec: number }> {
  if (!file.type.startsWith('audio/')) {
    throw new Error('يرجى اختيار ملف صوتي صالح (MP3, WAV, OGG, M4A).');
  }

  const objectUrl = URL.createObjectURL(file);
  let durationSec = 0;
  try {
    durationSec = await getAudioDurationViaElement(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  if (durationSec > VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC + 0.05) {
    throw new Error(
      `مرفوض: مدة المقطع الصوتي (${durationSec.toFixed(1)} ثانية) أطول من الحد الأقصى المسموح به وهو ${VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثوانٍ فقط.`
    );
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (rawDataUrl.length <= VALIDATION_LIMITS.SOUND_AUDIO_MAX_LEN) {
    return {
      audioDataUrl: rawDataUrl,
      durationSec: Math.min(VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC, Number(durationSec.toFixed(2))),
    };
  }

  const compact = await downsampleAudioToCompactWavDataUrl(
    file,
    VALIDATION_LIMITS.SOUND_AUDIO_MAX_LEN
  );
  return {
    audioDataUrl: compact.dataUrl,
    durationSec: Math.min(
      VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC,
      Number(compact.durationSec.toFixed(2))
    ),
  };
}

export function playAudioDataUrl(dataUrl: string, volumePercent = 100): HTMLAudioElement | null {
  try {
    const audio = new Audio(dataUrl);
    audio.volume = Math.max(0, Math.min(1, volumePercent / 100));
    audio.play().catch(() => {});
    return audio;
  } catch {
    return null;
  }
}

export interface PreparedChunkedMedia {
  attachmentId: string;
  name: string;
  mime: string;
  size: number;
  chunks: string[];
}

export function generateAttachmentId(prefix = 'att'): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `${prefix}_${out}`;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime || 'application/octet-stream' });
}

export function sliceBase64IntoChunks(base64: string): string[] {
  const chunkLen = VALIDATION_LIMITS.FILE_CHUNK_BASE64_LEN;
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += chunkLen) {
    chunks.push(base64.slice(i, i + chunkLen));
  }
  return chunks;
}

export async function prepareFileForChunkedUpload(file: File): Promise<PreparedChunkedMedia> {
  if (file.size <= 0) {
    throw new Error('الملف المحدد فارغ.');
  }
  if (file.size > VALIDATION_LIMITS.MAX_FILE_SIZE_BYTES) {
    const maxMb = (VALIDATION_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024)).toFixed(0);
    throw new Error(`حجم الملف يتجاوز الحد الأقصى المسموح به (${maxMb} ميجابايت).`);
  }

  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const chunks = sliceBase64IntoChunks(base64);
  if (chunks.length > VALIDATION_LIMITS.MAX_FILE_CHUNKS) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح به للرفع.');
  }

  return {
    attachmentId: generateAttachmentId('file'),
    name: file.name.trim().slice(0, 200) || 'file',
    mime: (file.type || 'application/octet-stream').slice(0, 120),
    size: file.size,
    chunks,
  };
}

export async function prepareVoiceBlobForUpload(
  blob: Blob
): Promise<PreparedChunkedMedia> {
  if (blob.size <= 0) {
    throw new Error('التسجيل الصوتي قصير جدًا أو فارغ.');
  }
  if (blob.size > VALIDATION_LIMITS.MAX_FILE_SIZE_BYTES) {
    throw new Error('حجم التسجيل الصوتي يتجاوز الحد الأقصى (5 ميجابايت).');
  }
  const buffer = await blob.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const chunks = sliceBase64IntoChunks(base64);
  if (chunks.length > VALIDATION_LIMITS.MAX_FILE_CHUNKS) {
    throw new Error('مدة أو حجم التسجيل الصوتي كبير جدًا.');
  }
  return {
    attachmentId: generateAttachmentId('vnote'),
    name: 'voice-message.webm',
    mime: (blob.type || 'audio/webm').slice(0, 120),
    size: blob.size,
    chunks,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface TextSegment {
  type: 'text' | 'url';
  value: string;
  href?: string;
}

const URL_REGEX = /((?:https?:\/\/|www\.)[^\s<>"'`]+)/gi;

export function splitTextWithUrls(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  URL_REGEX.lastIndex = 0;

  while ((match = URL_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    let rawUrl = match[0];
    // Trim trailing punctuation like .,!?)]
    let trailing = '';
    while (rawUrl.length > 1 && /[.,!?;:)\]]$/.test(rawUrl)) {
      trailing = rawUrl.slice(-1) + trailing;
      rawUrl = rawUrl.slice(0, -1);
    }
    const href = rawUrl.toLowerCase().startsWith('www.') ? `https://${rawUrl}` : rawUrl;
    if (/^https?:\/\//i.test(href)) {
      segments.push({ type: 'url', value: rawUrl, href });
    } else {
      segments.push({ type: 'text', value: rawUrl });
    }
    if (trailing) {
      segments.push({ type: 'text', value: trailing });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return segments;
}

export interface ActiveVoiceRecorder {
  stop: () => Promise<{ blob: Blob; durationSec: number }>;
  cancel: () => void;
}

export async function startVoiceNoteRecorder(options?: {
  noiseSuppression?: boolean;
  micDeviceId?: string;
}): Promise<ActiveVoiceRecorder> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('المتصفح لا يدعم تسجيل الصوت.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('المتصفح لا يدعم MediaRecorder لتسجيل الصوت.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: options?.noiseSuppression ?? true,
      autoGainControl: true,
      ...(options?.micDeviceId ? { deviceId: { ideal: options.micDeviceId } } : {}),
    },
  });

  const preferredTypes = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const recorder = supportedType
    ? new MediaRecorder(stream, { mimeType: supportedType })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let cancelled = false;

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  recorder.start(150);

  const stopTracks = () => {
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // Ignore
      }
    });
  };

  return {
    stop: () =>
      new Promise((resolve, reject) => {
        if (cancelled) {
          stopTracks();
          reject(new Error('تم إلغاء التسجيل.'));
          return;
        }
        recorder.onstop = () => {
          stopTracks();
          const elapsed = Math.max(0.4, Number(((Date.now() - startedAt) / 1000).toFixed(1)));
          const mime = recorder.mimeType || supportedType || 'audio/webm';
          const blob = new Blob(chunks, { type: mime });
          if (blob.size < 256 || elapsed < 0.3) {
            reject(new Error('استمر بالضغط على زر المايكروفون لتسجيل رسالة صوتية.'));
            return;
          }
          resolve({ blob, durationSec: elapsed });
        };
        recorder.onerror = () => {
          stopTracks();
          reject(new Error('حدث خطأ أثناء تسجيل الرسالة الصوتية.'));
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          stopTracks();
          reject(new Error('انتهى التسجيل مسبقًا.'));
        }
      }),
    cancel: () => {
      cancelled = true;
      try {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      } catch {
        // Ignore
      }
      stopTracks();
    },
  };
}
