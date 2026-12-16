# FileZilla MKV playback
Upload into the site's movies or tvshows directories using FileZilla. The server
timer processes at most one completed MKV per run; it skips open files, files
modified in the last two minutes, and existing MP4 companions. It preserves
H.264/yuv420p video without re-encoding where possible, normalizes incompatible
video and audio to H.264/AAC, validates duration and codecs, and atomically
publishes the matching MP4. Originals are never deleted or overwritten.

Install convert.py at /usr/local/sbin/xerostreams-mkv-convert.py and the two
units in /etc/systemd/system on the vids2 host; verify the units, reload systemd,
and enable --now xerostreams-mkv.timer. The service assumes the site's Linux
user is vids2 and the documented directories exist. Media parsing is performed
as the site user, not root. The root supervisor is needed only to install files
beside root-owned SFTP uploads. Logs: journalctl -u xerostreams-mkv.service.

The site players resolve unsigned HTTPS MKV links on these two hosted paths
to the corresponding MP4; the original catalogue and download URLs stay intact.
Files outside these directories or signed/third-party URLs are unchanged.
Only the main video and audio tracks are included; add subtitles separately.
