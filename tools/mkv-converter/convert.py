#!/usr/bin/env python3
"""Convert finished MKV uploads on the configured XeroStreams media host."""
import hashlib
import json
import os
from pathlib import Path
import pwd
import shutil
import stat
import subprocess
import tempfile
import time

ROOTS = (Path('/home/vids2/public_html/movies'), Path('/home/vids2/public_html/tvshows'))
STATE = Path('/var/lib/xerostreams-mkv')
MIN_AGE = 120
RETRY_DELAY = 6 * 3600
MEDIA_USER = pwd.getpwnam('vids2')


def fingerprint(path):
    info = path.stat(follow_symlinks=False)
    if not stat.S_ISREG(info.st_mode):
        raise ValueError('Not a regular file')
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns)


def open_by_process(path):
    result = subprocess.run(['/usr/bin/lsof', '-nP', '-t', '--', str(path)],
                            capture_output=True, timeout=30)
    # Any open handle (including the other conversion job) means skip.
    return bool(result.stdout.strip()) or result.returncode not in (0, 1)


def media_command(args, **kwargs):
    # The supervisor needs permission to install output beside root-owned SFTP
    # files. Media parsing and encoding run under the unprivileged site user.
    return subprocess.run(args, user=MEDIA_USER.pw_uid, group=MEDIA_USER.pw_gid,
                          extra_groups=[], check=True, **kwargs)


def probe(path):
    result = media_command(['/usr/bin/ffprobe', '-v', 'error',
                            '-protocol_whitelist', 'file,pipe',
                            '-show_entries', 'stream=index,codec_type,codec_name,pix_fmt:format=duration,size',
                            '-of', 'json', str(path)], capture_output=True, text=True, timeout=120)
    return json.loads(result.stdout)


def convert(source):
    start = fingerprint(source)
    if source.is_symlink() or start[2] == 0 or time.time_ns() - start[3] < MIN_AGE * 10**9:
        return False
    output = source.with_suffix('.mp4')
    if os.path.lexists(output) or open_by_process(source):
        return False
    if shutil.disk_usage(source.parent).free < start[2] * 2 + 5 * 1024**3:
        raise RuntimeError('Insufficient free space')
    time.sleep(5)
    if fingerprint(source) != start or open_by_process(source):
        return False
    details = probe(source)
    video = next((s for s in details['streams'] if s['codec_type'] == 'video'), None)
    audio = next((s for s in details['streams'] if s['codec_type'] == 'audio'), None)
    if not video:
        raise ValueError('No video track')

    with tempfile.NamedTemporaryFile(prefix='.xero-convert.', suffix='.mp4',
                                     dir=source.parent, delete=False) as handle:
        temp = Path(handle.name)
        os.fchown(handle.fileno(), MEDIA_USER.pw_uid, MEDIA_USER.pw_gid)
    try:
        cmd = ['/usr/bin/ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'error',
               '-xerror', '-y', '-protocol_whitelist', 'file,pipe',
               '-i', str(source), '-map', f"0:{video['index']}"]
        if audio:
            cmd += ['-map', f"0:{audio['index']}"]
        if video['codec_name'] == 'h264' and video.get('pix_fmt') == 'yuv420p':
            cmd += ['-c:v', 'copy']
        else:
            cmd += ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast',
                    '-crf', '20', '-threads', '2']
        if audio:
            cmd += ['-c:a', 'copy'] if audio['codec_name'] == 'aac' else [
                '-c:a', 'aac', '-ac', '2', '-b:a', '192k']
        cmd += ['-map_metadata', '-1', '-movflags', '+faststart', str(temp)]
        print('Converting', source, flush=True)
        media_command(cmd, timeout=12*3600)
        if fingerprint(source) != start or open_by_process(source):
            raise RuntimeError('Source changed or reopened during conversion')
        result = probe(temp)
        assert any(s['codec_type'] == 'video' and s['codec_name'] == 'h264'
                   for s in result['streams']), 'Missing H.264'
        if audio:
            assert any(s['codec_type'] == 'audio' and s['codec_name'] == 'aac'
                       for s in result['streams']), 'Missing AAC'
        assert abs(float(details['format']['duration']) - float(result['format']['duration'])) < 3, 'Duration mismatch'
        assert int(result['format']['size']) > 0, 'Empty output'
        source_info = source.stat(follow_symlinks=False)
        os.chown(temp, source_info.st_uid, source_info.st_gid, follow_symlinks=False)
        os.chmod(temp, stat.S_IMODE(source_info.st_mode) & 0o666)
        # Atomic, no-overwrite publication; the MKV is never altered.
        os.link(temp, output, follow_symlinks=False)
        print('Validated and published', output, flush=True)
        return True
    finally:
        temp.unlink(missing_ok=True)


def candidates():
    for root in ROOTS:
        if root.resolve() != root:
            continue
        for directory, dirs, filenames in os.walk(root, followlinks=False):
            dirs[:] = [d for d in dirs if not (Path(directory) / d).is_symlink()]
            for filename in filenames:
                source = Path(directory) / filename
                if source.suffix.lower() == '.mkv' and not source.is_symlink() and not os.path.lexists(source.with_suffix('.mp4')):
                    yield source


def main():
    # systemd runs only one instance of the oneshot service. A failed file waits
    # six hours before retry, preventing corrupt uploads from blocking the queue.
    for source in candidates():
        try:
            info = fingerprint(source)
        except (OSError, ValueError):
            continue
        key = hashlib.sha256(os.fsencode(str(source)) + repr(info).encode()).hexdigest()
        failed = STATE / key
        if failed.exists() and time.time() - failed.stat().st_mtime < RETRY_DELAY:
            continue
        try:
            if convert(source):
                failed.unlink(missing_ok=True)
                return
        except Exception as error:
            failed.touch()
            print('Conversion failed:', source, str(error), flush=True)
            return
    print('No completed MKV uploads awaiting conversion', flush=True)


if __name__ == '__main__':
    main()
