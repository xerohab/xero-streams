// Uploaded MKV containers are normalized to a browser-playable MP4. Other
// formats continue through the existing upload integration unchanged.
export const VIDEO_FILE_ACCEPT = 'video/*,.mkv,video/x-matroska,video/matroska';
export const MKV_UPLOAD_NOTE = 'MKV files are converted to MP4 with the main audio track. Add subtitles separately.';
const MAX_MKV_BYTES = 512 * 1024 * 1024;

export function isMkv(file) {
  return /\.mkv$/i.test(file?.name || '') ||
    ['video/x-matroska', 'video/matroska', 'application/x-matroska'].includes((file?.type || '').toLowerCase());
}

export async function prepareVideoFile(file, onStatus = () => {}) {
  if (!isMkv(file)) return file;
  if (!file.size) throw new Error('The MKV file is empty.');
  if (file.size > MAX_MKV_BYTES) {
    throw new Error('MKV files over 512 MiB require external conversion and hosting. Use a streamable MP4 link instead.');
  }

  onStatus('Preparing MKV…');
  const {
    Input, BlobSource, MATROSKA, Output, Mp4OutputFormat, BufferTarget,
    Conversion, QUALITY_HIGH, canEncodeAudio,
  } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: [MATROSKA] });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error('The MKV does not contain a video track.');
    const audio = await input.getPrimaryAudioTrack();
    const audioCodec = audio && await audio.getCodec();
    if (audioCodec === 'ac3' || audioCodec === 'eac3') {
      const { registerAc3Decoder } = await import('@mediabunny/ac3');
      registerAc3Decoder();
    } else if (audioCodec === 'dts') {
      const { registerDtsDecoder } = await import('@mediabunny/dts');
      registerDtsDecoder();
    }
    const audioNeedsConversion = audio && audioCodec !== 'aac';
    if (audioNeedsConversion && !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000 }))) {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
      registerAacEncoder();
    }

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      // No forced transcode: compatible H.264/AAC packets are copied without
      // quality loss. Other supported codecs are converted via WebCodecs.
      video: (await video.getCodec()) === 'avc' ? { codec: 'avc' } : { codec: 'avc', quality: QUALITY_HIGH },
      audio: audioNeedsConversion
        ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48000, quality: QUALITY_HIGH }
        : { codec: 'aac' },
      tags: {},
      showWarnings: false,
    });
    if (!conversion.isValid || !conversion.utilizedTracks.includes(video) ||
        (audio && !conversion.utilizedTracks.includes(audio))) {
      throw new Error('This MKV has a video or audio codec this browser cannot convert. Try a current desktop Chrome/Edge browser or an H.264/AAC MP4.');
    }
    conversion.onProgress = progress => onStatus(`Converting MKV… ${Math.min(99, Math.floor(progress * 100))}%`);
    await conversion.execute();
    if (!target.buffer?.byteLength) throw new Error('MKV conversion produced an empty file.');
    return new File([target.buffer], file.name.replace(/\.mkv$/i, '').concat('.mp4'), { type: 'video/mp4' });
  } finally {
    input.dispose();
  }
}

export async function uploadVideoFile(file, upload, onStatus = () => {}) {
  const prepared = await prepareVideoFile(file, onStatus);
  onStatus('Uploading video…');
  const result = await upload({ file: prepared });
  if (typeof result?.file_url !== 'string' || !result.file_url.trim()) {
    throw new Error('The upload did not return a video URL. Please retry.');
  }
  return result.file_url;
}
