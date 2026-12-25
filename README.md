# ClearCut

ClearCut removes the background from a photo, in the browser. Scissors cut round the subject, the scrap falls away, and new paper slides in underneath. There are no accounts, no image-processing server and no stored photos.

## What is included

- JPG, PNG and WebP photos up to 10 MB: choose, drop or paste one anywhere
- Background removal on the visitor's own device, with [MODNet](https://huggingface.co/Xenova/modnet) through Transformers.js in a web worker
- A sample picture that can be cut by hand: drag the scissors, or tap them
- Papers: clear, solid colours, gradients, the blurred photo or a photo of your own
- Size, place, light and shadow controls, and a touch-up brush with undo
- PNG and JPG downloads, at the photo's own size (up to 16 megapixels) or smaller
- An optional standard display banner, off unless it is configured

MODNet was trained on portraits. People cut well; pets and products are hit and miss.

## Where things are

| Path | What it does |
| --- | --- |
| `src/components/Studio.tsx` | The tool: its state, the words on the left and the downloads |
| `src/components/Stage.tsx` | The mat, the scissors, moving the cutout and the touch-up brush |
| `src/components/Drawer.tsx` | The paper and the controls |
| `src/lib/removal.ts`, `removal.worker.ts` | Finding the subject |
| `src/lib/outline.ts` | The line the scissors follow |
| `src/lib/compose.ts` | Drawing the picture, on screen and for downloads |

The fonts in `public/fonts` are under the SIL Open Font License.

## Run locally

1. Run `npm ci`.
2. Run `npm run dev`.
3. Choose an image. The first processing attempt downloads the model to the browser; later attempts use the browser cache.

`npm run build` performs the TypeScript check and production build.

## Deploy to Vercel

Import this repository as a Vercel project. No secret environment variables are required for background removal.

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_AD_PROVIDER` | Optional | Set to `admanager` only after you have an approved display placement |
| `VITE_AD_BANNER_SLOT` | Optional | Full Google Ad Manager banner path |

`VITE_` values are public browser configuration. Never place any private key in one.

## Production URL

The default public URL is `https://clearcut.timefusionsidk.com`. When a custom domain is connected, set `SITE_URL` and `VITE_SITE_URL` in Vercel to its HTTPS origin (without a trailing slash). The prebuild script regenerates canonical, Open Graph, robots, and sitemap URLs safely.

## Launch checklist

- Test the model download and processing path on a current Android phone, iPhone and desktop browser.
- Configure an approved standard display placement only if you want advertising.
- Update the date in the privacy policy whenever it changes.
- Test a JPG, PNG and WebP on desktop and mobile; test an image near 10 MB.
- Explain to users that model download time and local performance depend on their browser and device.
