**Welcome to your Base44 project** 

**About**

View and Edit  your app on [Base44.com](http://Base44.com) 

This project contains everything you need to run your app locally.

**Edit the code in your local development environment**

Any change pushed to the repo will also be reflected in the Base44 Builder.

**Prerequisites:** 

1. Clone the repository using the project's Git URL 
2. Navigate to the project directory
3. Install dependencies: `npm install`
4. Create an `.env.local` file and set the right environment variables

```
VITE_BASE44_APP_ID=your_app_id
VITE_BASE44_APP_BASE_URL=your_backend_url

e.g.
VITE_BASE44_APP_ID=cbef744a8545c389ef439ea6
VITE_BASE44_APP_BASE_URL=https://my-to-do-list-81bfaad7.base44.app
```

Run the app: `npm run dev`

**Publish your changes**

Open [Base44.com](http://Base44.com) and click on Publish.

**Docs & Support**

Documentation: [https://docs.base44.com/Integrations/Using-GitHub](https://docs.base44.com/Integrations/Using-GitHub)

Support: [https://app.base44.com/support](https://app.base44.com/support)

### MKV video uploads

The admin single-video and bulk movie/episode upload forms accept `.mkv` files.
Before passing the file to the existing storage integration, the browser converts
it to a fast-start MP4 with H.264 video and AAC audio. Compatible H.264/AAC
tracks are remuxed without re-encoding; other supported codecs are transcoded.
Dolby Digital / Dolby Digital Plus and DTS audio can be decoded using lazy-loaded
software codecs when needed. The streaming player receives the MP4 URL using
the same protected media source workflow as other uploads.

Use a current desktop browser with WebCodecs support for files requiring video
transcoding, and keep the upload page open until conversion and upload finish.
The original file remains on your computer; only the primary video and audio
track are uploaded. Embedded subtitle tracks are not copied (use the separate
subtitle URL fields). Local MKV processing is capped at 512 MiB for memory safety;
the existing Base44 storage limits still apply to the converted file. Larger
files or browser-incompatible codecs should be converted externally to MP4 and
hosted on a range-request-capable video service, then added via the link tab.
Direct MKV URLs are not automatically transcoded.

Test coverage: `npm test` exercises real H.264/AAC Matroska remuxing, output
track/fast-start validation, existing uploads and conversion failure handling.
The tiny synthetic fixture was generated using FFmpeg's color and sine sources.
