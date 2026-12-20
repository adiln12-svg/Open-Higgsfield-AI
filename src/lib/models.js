// Auto-generated from data/models.json
export const t2iModels = [
  {
    "id": "gpt-image-2-6/flare-text-to-image",
    "label": "GPT Image 2.6 Flare",
    "kind": "image",
    "api": "jobs",
    "blurb": "Newest GPT Image (Flare). Text-to-image.",
    "aspects": [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "16:9",
      "9:16",
      "2:1",
      "1:2",
      "21:9",
      "9:21",
      "3:1",
      "1:3"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": "1K"
  },
  {
    "id": "gpt-image-2-6/sunburst-text-to-image",
    "label": "GPT Image 2.6 Sunburst",
    "kind": "image",
    "api": "jobs",
    "blurb": "Newest GPT Image (Sunburst). Text-to-image.",
    "aspects": [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "16:9",
      "9:16",
      "2:1",
      "1:2",
      "21:9",
      "9:21",
      "3:1",
      "1:3"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": "1K"
  },
  {
    "id": "gpt-image-2-6/economy-text-to-image",
    "label": "GPT Image 2.6 Economy",
    "kind": "image",
    "api": "jobs",
    "blurb": "Newest GPT Image (Economy). Text-to-image.",
    "aspects": [
      "auto",
      "1:1",
      "16:9",
      "9:16",
      "3:2",
      "2:3",
      "21:9",
      "4:3"
    ]
  },
  {
    "id": "gpt-image-2-text-to-image",
    "label": "GPT Image 2",
    "kind": "image",
    "api": "jobs",
    "blurb": "Strong prompt adherence and legible text.",
    "aspects": [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "16:9",
      "9:16",
      "2:1",
      "1:2",
      "3:1",
      "1:3",
      "21:9",
      "9:21"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": null
  },
  {
    "id": "google/nano-banana",
    "label": "Nano Banana",
    "kind": "image",
    "api": "jobs",
    "blurb": "Text-to-image only.",
    "aspects": [
      "1:1",
      "9:16",
      "16:9",
      "3:4",
      "4:3",
      "3:2",
      "2:3",
      "5:4",
      "4:5",
      "21:9",
      "auto"
    ]
  },
  {
    "id": "ideogram/v3-text-to-image",
    "label": "Ideogram v3",
    "kind": "image",
    "api": "jobs",
    "blurb": "The only image model with a real style parameter.",
    "styleEnum": [
      "AUTO",
      "GENERAL",
      "REALISTIC",
      "DESIGN"
    ]
  }
];
export const i2iModels = [
  {
    "id": "gpt-image-2-6/flare-image-to-image",
    "label": "GPT Image 2.6 Flare Edit",
    "kind": "image",
    "api": "jobs",
    "blurb": "Newest GPT Image (Flare). Edit with up to 16 reference images.",
    "images": {
      "param": "input_urls",
      "max": 16,
      "required": true
    },
    "aspects": [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "16:9",
      "9:16",
      "2:1",
      "1:2",
      "21:9",
      "9:21",
      "3:1",
      "1:3"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": "1K"
  },
  {
    "id": "gpt-image-2-6/sunburst-image-to-image",
    "label": "GPT Image 2.6 Sunburst Edit",
    "kind": "image",
    "api": "jobs",
    "blurb": "Newest GPT Image (Sunburst). Edit with up to 16 reference images.",
    "images": {
      "param": "input_urls",
      "max": 16,
      "required": true
    },
    "aspects": [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "16:9",
      "9:16",
      "2:1",
      "1:2",
      "21:9",
      "9:21",
      "3:1",
      "1:3"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": "1K"
  },
  {
    "id": "gpt-image-2-6/economy-image-to-image",
    "label": "GPT Image 2.6 Economy Edit",
    "kind": "image",
    "api": "jobs",
    "blurb": "Newest GPT Image (Economy). Edit with up to 16 reference images.",
    "images": {
      "param": "input_urls",
      "max": 16,
      "required": false
    },
    "aspects": [
      "auto",
      "1:1",
      "16:9",
      "9:16",
      "3:2",
      "2:3",
      "21:9",
      "4:3"
    ]
  },
  {
    "id": "nano-banana-pro",
    "label": "Nano Banana Pro",
    "kind": "image",
    "api": "jobs",
    "blurb": "Highest-fidelity Nano Banana. Edits or text-to-image.",
    "images": {
      "param": "image_input",
      "max": 14,
      "required": false
    },
    "aspects": [
      "1:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
      "auto"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": "1K"
  },
  {
    "id": "nano-banana-2",
    "label": "Nano Banana 2",
    "kind": "image",
    "api": "jobs",
    "blurb": "Best all-round. Text-to-image, or supply references to edit.",
    "images": {
      "param": "image_input",
      "max": 14,
      "required": false
    },
    "aspects": [
      "1:1",
      "1:4",
      "1:8",
      "2:3",
      "3:2",
      "3:4",
      "4:1",
      "4:3",
      "4:5",
      "5:4",
      "8:1",
      "9:16",
      "16:9",
      "21:9",
      "auto"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": "1K"
  },
  {
    "id": "nano-banana-2-lite",
    "label": "Nano Banana 2 Lite",
    "kind": "image",
    "api": "jobs",
    "blurb": "Cheaper, faster Nano Banana 2.",
    "images": {
      "param": "image_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "1:1",
      "1:4",
      "1:8",
      "2:3",
      "3:2",
      "3:4",
      "4:1",
      "4:3",
      "4:5",
      "5:4",
      "8:1",
      "9:16",
      "16:9",
      "21:9",
      "auto"
    ]
  },
  {
    "id": "gpt-image-2-image-to-image",
    "label": "GPT Image 2 — Edit",
    "kind": "image",
    "api": "jobs",
    "blurb": "Edits an uploaded photo. Legible text.",
    "images": {
      "param": "input_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "16:9",
      "9:16",
      "2:1",
      "1:2",
      "3:1",
      "1:3",
      "21:9",
      "9:21"
    ],
    "resolutions": [
      "1K",
      "2K",
      "4K"
    ],
    "resolutionDefault": null
  },
  {
    "id": "google/nano-banana-edit",
    "label": "Nano Banana Edit",
    "kind": "image",
    "api": "jobs",
    "blurb": "Cheapest edit model.",
    "images": {
      "param": "image_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "1:1",
      "9:16",
      "16:9",
      "3:4",
      "4:3",
      "3:2",
      "2:3",
      "5:4",
      "4:5",
      "21:9",
      "auto"
    ]
  }
];
export const t2vModels = [
  {
    "id": "bytedance/seedance-2-5",
    "label": "Seedance 2.5",
    "kind": "video",
    "api": "jobs",
    "blurb": "Newest Seedance. Text or reference images to video, up to 4K.",
    "images": {
      "param": "reference_image_urls",
      "max": 30,
      "required": false
    },
    "aspects": [
      "1:1",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "21:9",
      "adaptive"
    ],
    "resolutions": [
      "480p",
      "720p",
      "1080p",
      "4k"
    ],
    "resolutionDefault": "720p",
    "hasDuration": true,
    "durations": [5, 8, 10, 12, 15, 20, 25, 30],
    "durationDefault": 5
  },
  {
    "id": "bytedance/seedance-2-5-flash",
    "label": "Seedance 2.5 Flash",
    "kind": "video",
    "api": "jobs",
    "blurb": "Faster, cheaper Seedance 2.5. Up to 720p.",
    "images": {
      "param": "reference_image_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "1:1",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "21:9",
      "adaptive"
    ],
    "resolutions": [
      "480p",
      "720p"
    ],
    "resolutionDefault": "720p",
    "hasDuration": true,
    "durations": [5, 8, 10, 12, 15, 20, 25, 30],
    "durationDefault": 5
  },
  {
    "id": "bytedance/seedance-2",
    "label": "Seedance 2.0",
    "kind": "video",
    "api": "jobs",
    "blurb": "Flagship video. Billed per second.",
    "images": {
      "param": "reference_image_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "1:1",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "21:9",
      "adaptive"
    ],
    "resolutions": [
      "480p",
      "720p",
      "1080p",
      "4k"
    ],
    "resolutionDefault": "720p",
    "hasDuration": true
  },
  {
    "id": "bytedance/seedance-2-fast",
    "label": "Seedance 2.0 Fast",
    "kind": "video",
    "api": "jobs",
    "blurb": "Faster Seedance 2 tier.",
    "images": {
      "param": "reference_image_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "1:1",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "21:9",
      "adaptive"
    ],
    "resolutions": [
      "480p",
      "720p"
    ],
    "resolutionDefault": "720p",
    "hasDuration": true
  },
  {
    "id": "bytedance/seedance-1.5-pro",
    "label": "Seedance 1.5 Pro",
    "kind": "video",
    "api": "jobs",
    "blurb": "Cinematic, with audio.",
    "images": {
      "param": "input_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "1:1",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "21:9"
    ],
    "resolutions": [
      "480p",
      "720p",
      "1080p"
    ],
    "resolutionDefault": "720p",
    "hasDuration": true
  },
  {
    "id": "kling-3.0/video",
    "label": "Kling 3.0",
    "kind": "video",
    "api": "jobs",
    "blurb": "First/last frame control.",
    "images": {
      "param": "image_urls",
      "max": 10,
      "required": false
    },
    "aspects": [
      "16:9",
      "9:16",
      "1:1"
    ],
    "hasDuration": true
  },
  {
    "id": "kling/v3-turbo-text-to-video",
    "label": "Kling 3 Turbo",
    "kind": "video",
    "api": "jobs",
    "blurb": "Faster Kling tier.",
    "aspects": [
      "1:1",
      "9:16",
      "16:9"
    ],
    "resolutions": [
      "720p",
      "1080p"
    ],
    "resolutionDefault": "720p",
    "hasDuration": true
  },
  {
    "id": "wan/2-5-text-to-video",
    "label": "Wan 2.5",
    "kind": "video",
    "api": "jobs",
    "blurb": "Open-source video.",
    "aspects": [
      "16:9",
      "9:16",
      "1:1"
    ],
    "resolutions": [
      "720p",
      "1080p"
    ],
    "resolutionDefault": null,
    "hasDuration": true
  },
  {
    "id": "happyhorse-1-1/text-to-video",
    "label": "HappyHorse 1.1",
    "kind": "video",
    "api": "jobs",
    "blurb": "The only video model that supports 4:5.",
    "aspects": [
      "16:9",
      "9:16",
      "1:1",
      "4:3",
      "3:4",
      "4:5",
      "5:4",
      "9:21",
      "21:9"
    ],
    "resolutions": [
      "720p",
      "1080p"
    ],
    "resolutionDefault": "1080p",
    "hasDuration": true
  },
  {
    "id": "happyhorse-1-1/reference-to-video",
    "label": "HappyHorse 1.1 — Reference",
    "kind": "video",
    "api": "jobs",
    "blurb": "Reference-driven. Supports 4:5.",
    "aspects": [
      "16:9",
      "9:16",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "1:1",
      "9:21",
      "21:9"
    ],
    "resolutions": [
      "720p",
      "1080p"
    ],
    "resolutionDefault": "1080p",
    "hasDuration": true
  }
];
// --- Newer kie.ai models (Dec 2026) ----------------------------------------
// `direct: true` means the id is the exact kie model name and src/lib/kie.js
// builds the request straight from these fields (images.param, resolutionField,
// images.single for a single first-frame URL). Field values come from the
// OpenAPI specs on docs.kie.ai/market.
const VIDEO_ASPECTS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
// Ideogram takes a pixel size, not a ratio; src/lib/kie.js turns ratio + 2K/4K into one.
const IDEOGRAM_ASPECTS = ['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16', '21:9'];
const newImageModels = [
  { id: 'seedream/5-5-text-to-image', label: 'Seedream 5.5', kind: 'image', api: 'jobs', direct: true,
    blurb: 'ByteDance Seedream 5.5. Text-to-image up to 3K.',
    aspects: ['1:1', '4:3', '3:4', '16:9', '9:16', '2:3', '3:2', '21:9'],
    resolutionField: 'size', resolutions: ['1K', '1.5K', '2K', '3K'], resolutionDefault: '2K' },
  { id: 'nano-banana-3', label: 'Nano Banana 3', kind: 'image', api: 'jobs', direct: true,
    blurb: 'Google Nano Banana 3. Text-to-image up to 8K.',
    aspects: ['auto', '1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9', '1:4', '4:1', '1:8', '8:1'],
    resolutions: ['1K', '2K', '4K', '8K'], resolutionDefault: '1K' },
  { id: 'ideogram/v4-6-dev-text-to-image', label: 'Ideogram 4.6', kind: 'image', api: 'jobs', direct: true,
    blurb: 'Ideogram 4.6 Dev. Great with words and lettering in images. 2K or 4K.',
    sizeMode: 'ideogram', aspects: IDEOGRAM_ASPECTS, resolutions: ['2K', '4K'], resolutionDefault: '2K' },
  { id: 'kling-4-0/image', label: 'Kling Image 4.0', kind: 'image', api: 'jobs', direct: true,
    blurb: 'Kling Image 4.0. Text-to-image, 2K to 8K.',
    aspects: ['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
    resolutions: ['2k', '4k', '8k'], resolutionDefault: '2k' },
];
const newEditModels = [
  { id: 'seedream/5-5-image-to-image', label: 'Seedream 5.5 Edit', kind: 'image', api: 'jobs', direct: true,
    blurb: 'Seedream 5.5 editing with up to 10 reference images.',
    images: { param: 'image_urls', max: 10, required: true },
    aspects: ['auto', '1:1', '4:3', '3:4', '16:9', '9:16', '2:3', '3:2', '21:9'],
    resolutionField: 'size', resolutions: ['1K', '1.5K', '2K', '3K'], resolutionDefault: '2K' },
  { id: 'nano-banana-3', label: 'Nano Banana 3 Edit', kind: 'image', api: 'jobs', direct: true,
    blurb: 'Nano Banana 3 editing with up to 14 reference images.',
    images: { param: 'image_input', max: 14, required: false },
    aspects: ['auto', '1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'],
    resolutions: ['1K', '2K', '4K', '8K'], resolutionDefault: '1K' },
  { id: 'ideogram/v4-6-dev-edit', label: 'Ideogram 4.6 Edit', kind: 'image', api: 'jobs', direct: true,
    blurb: 'Ideogram 4.6 Dev editing: your image plus up to 4 reference images.',
    // First image is the one edited (image_url); any others are references.
    images: { param: 'image_url', single: true, extraParam: 'reference_image_urls', max: 5, required: true },
    sizeMode: 'ideogram', aspects: ['auto', ...IDEOGRAM_ASPECTS], resolutions: ['2K', '4K'], resolutionDefault: '2K' },
  { id: 'kling-4-0/image', label: 'Kling Image 4.0 Edit', kind: 'image', api: 'jobs', direct: true,
    blurb: 'Kling Image 4.0 with up to 10 reference images.',
    images: { param: 'image_urls', max: 10, required: false },
    aspects: ['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
    resolutions: ['2k', '4k', '8k'], resolutionDefault: '2k' },
];
const newVideoModels = [
  { id: 'kling-4.5-preview/text-to-video', label: 'Kling 4.5 Preview', kind: 'video', api: 'jobs', direct: true,
    blurb: 'Newest Kling (preview). 3–45s at 480p or 1080p, with sound. Text, or start and end frames.',
    // With a start frame the request goes to Kling 4.5's image-to-video model, which has no aspect ratio.
    imageModel: 'kling-4.5-preview/image-to-video', imageDropsAspect: true,
    images: { param: 'first_frame_url', max: 1, required: false, single: true },
    aspects: ['auto', ...VIDEO_ASPECTS], resolutions: ['480p', '1080p'], resolutionDefault: '1080p',
    durations: [3, 5, 8, 10, 15, 20, 30, 45], durationDefault: 5, hasDuration: true },
  { id: 'happywan/video', label: 'HappyWan', kind: 'video', api: 'jobs', direct: true,
    blurb: 'HappyWan video, up to 45s at 1080p, with audio. Text or start image.',
    images: { param: 'first_frame_url', max: 1, required: false, single: true },
    aspects: ['adaptive', ...VIDEO_ASPECTS], resolutions: ['480P', '720P', '1080P'], resolutionDefault: '1080P',
    durations: [5, 10, 15, 20, 30, 45], hasDuration: true },
  { id: 'happywan/video-prime', label: 'HappyWan Prime', kind: 'video', api: 'jobs', direct: true,
    blurb: 'Higher-quality HappyWan, up to 45s at 1080p, with audio.',
    images: { param: 'first_frame_url', max: 1, required: false, single: true },
    aspects: ['adaptive', ...VIDEO_ASPECTS], resolutions: ['480P', '720P', '1080P'], resolutionDefault: '1080P',
    durations: [5, 10, 15, 20, 30, 45], hasDuration: true },
  { id: 'kling-4.0/keyframe-to-video', label: 'Kling 4.0', kind: 'video', api: 'jobs', direct: true,
    blurb: 'Kling 4.0, up to 30s and 4K. Text, or a start image.',
    images: { param: 'first_frame_url', max: 1, required: false, single: true },
    aspects: VIDEO_ASPECTS, resolutions: ['720p', '1080p', '4k'], resolutionDefault: '720p',
    durations: [5, 10, 15, 20, 30], hasDuration: true },
  { id: 'kling-4.0/flash-keyframe-to-video', label: 'Kling 4.0 Flash', kind: 'video', api: 'jobs', direct: true,
    blurb: 'Faster, cheaper Kling 4.0. Up to 20s at 720p.',
    images: { param: 'first_frame_url', max: 1, required: false, single: true },
    aspects: VIDEO_ASPECTS, resolutions: ['720p'], resolutionDefault: '720p',
    durations: [5, 10, 15, 20], hasDuration: true },
  // Muse Video 2.0: 720p with sound. A start image goes in reference_images and
  // the prompt has to name it (@Image1), so src/lib/kie.js adds that wording.
  { id: 'muse/video-2-0', label: 'Muse Video 2.0', kind: 'video', api: 'jobs', direct: true,
    blurb: 'Muse Video 2.0, 4–30s at 720p, with sound. Text, a start image, or references.',
    aspectField: 'ratio', museFrame: true,
    images: { param: 'reference_images', max: 1, required: false },
    aspects: [...VIDEO_ASPECTS, 'auto'], resolutions: ['720p'], resolutionDefault: '720p',
    durations: [4, 5, 8, 10, 15, 20, 25, 30], durationDefault: 10, hasDuration: true },
];
// After the GPT Image 2.6 entries (3 each) and Seedance 2.5 (2), so those stay the defaults.
t2iModels.splice(3, 0, ...newImageModels);
i2iModels.splice(3, 0, ...newEditModels);
t2vModels.splice(2, 0, ...newVideoModels);

// Image-to-video: every registry video model that accepts image input
// (the kie registry has no separate i2v list; Seedance/Kling/HappyHorse
// take reference images via their `images` param).
export const i2vModels = t2vModels.filter(m => m.images);
// Video-to-video: no kie model accepts a source video yet.
// Video-to-video: upload a video, then describe what to do with it.
// Ids are unique to this list; kieModel is the name sent to kie.ai.
const V2V_ASPECTS = ['adaptive', '16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
const KLING_V2V_ASPECTS = ['auto', '16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
const hw = (id, name, kieModel, task, extra = {}) => ({
  id, name, kieModel, task, v2v: true, direct: true,
  description: extra.description,
  resolutions: ['480P', '720P', '1080P'], resolutionDefault: '720P',
  aspects: task === 'reference' ? V2V_ASPECTS : ['adaptive'],
  durations: task === 'edit' ? [] : [5, 10, 15, 20, 30],
  ...extra,
});
const sd = (id, name, kieModel, task, flash, description) => ({
  id, name, kieModel, task, description, v2v: true, direct: true,
  taskField: 'omni_reference_task_type',
  // An edit keeps the uploaded video's length: kie needs duration -1 for it.
  fixedInput: task === 'edit' ? { duration: -1 } : undefined,
  resolutions: flash ? ['480p', '720p'] : ['480p', '720p', '1080p', '4k'], resolutionDefault: '720p',
  aspects: task === 'reference' ? V2V_ASPECTS : ['adaptive'],
  durations: task === 'edit' ? [] : [5, 8, 10, 12, 15, 20, 25, 30],
});
export const v2vModels = [
  sd('v2v/seedance-2-5-edit', 'Seedance 2.5 · Edit Video', 'bytedance/seedance-2-5', 'edit', false,
    'Change things in your video (clip 4–30s, keeps its length)'),
  sd('v2v/seedance-2-5-extend', 'Seedance 2.5 · Extend Video', 'bytedance/seedance-2-5', 'extend', false,
    'Continue your video for longer'),
  sd('v2v/seedance-2-5-reference', 'Seedance 2.5 · Video as Reference', 'bytedance/seedance-2-5', 'reference', false,
    'New video using yours as a reference'),
  sd('v2v/seedance-2-5-flash-edit', 'Seedance 2.5 Flash · Edit Video', 'bytedance/seedance-2-5-flash', 'edit', true,
    'Faster, cheaper edit (up to 720p)'),
  sd('v2v/seedance-2-5-flash-extend', 'Seedance 2.5 Flash · Extend Video', 'bytedance/seedance-2-5-flash', 'extend', true,
    'Faster, cheaper extend (up to 720p)'),
  sd('v2v/seedance-2-5-flash-reference', 'Seedance 2.5 Flash · Video as Reference', 'bytedance/seedance-2-5-flash', 'reference', true,
    'Faster, cheaper reference video (up to 720p)'),
  hw('v2v/happywan-edit', 'HappyWan · Edit Video', 'happywan/video', 'edit',
    { description: 'Change things in your video (keeps its length)' }),
  hw('v2v/happywan-prime-edit', 'HappyWan Prime · Edit Video', 'happywan/video-prime', 'edit',
    { description: 'Higher quality edit of your video' }),
  hw('v2v/happywan-prime-reference', 'HappyWan Prime · Video as Reference', 'happywan/video-prime', 'reference',
    { description: 'Higher quality new video using yours as a reference' }),
  hw('v2v/happywan-extend', 'HappyWan · Extend Video', 'happywan/video', 'extend',
    { description: 'Continue your video for longer' }),
  hw('v2v/happywan-reference', 'HappyWan · Video as Reference', 'happywan/video', 'reference',
    { description: 'New video using yours as a reference' }),
  { id: 'v2v/kling-4-reference', name: 'Kling 4.0 · Video as Reference', kieModel: 'kling-4.0/reference-to-video',
    task: 'kling', v2v: true, direct: true, promptRequired: true,
    description: 'New video using yours as a reference (clip 2–30s)',
    resolutions: ['720p', '1080p', '4k'], resolutionDefault: '720p',
    aspects: KLING_V2V_ASPECTS, durations: [5, 10, 15, 20, 30] },
  { id: 'v2v/kling-4-flash-reference', name: 'Kling 4.0 Flash · Video as Reference', kieModel: 'kling-4.0/flash-reference-to-video',
    task: 'kling', v2v: true, direct: true, promptRequired: true,
    description: 'Faster, cheaper reference video (clip 2–30s)',
    resolutions: ['720p'], resolutionDefault: '720p',
    aspects: KLING_V2V_ASPECTS, durations: [5, 10, 15, 20] },
  // Muse Video 2.0: your clip as a reference (@Video1), or continued with a new shot.
  { id: 'v2v/muse-reference', name: 'Muse Video 2.0 · Video as Reference', kieModel: 'muse/video-2-0',
    task: 'reference', muse: true, v2v: true, direct: true, aspectField: 'ratio',
    description: 'New video using yours as a reference (clips up to 30s), with sound',
    resolutions: ['720p'], resolutionDefault: '720p',
    aspects: [...V2V_ASPECTS.filter(a => a !== 'adaptive'), 'auto'], durations: [4, 5, 8, 10, 15, 20, 25, 30], durationDefault: 10 },
  { id: 'v2v/muse-extend', name: 'Muse Video 2.0 · Continue Video', kieModel: 'muse/video-2-0',
    task: 'extend', muse: true, v2v: true, direct: true, aspectField: 'ratio', promptRequired: true,
    description: 'A new shot that carries on from your video (describe what happens next)',
    resolutions: ['720p'], resolutionDefault: '720p',
    aspects: [...V2V_ASPECTS.filter(a => a !== 'adaptive'), 'auto'], durations: [4, 5, 8, 10, 15, 20, 25, 30], durationDefault: 10 },
];
export const lipsyncModels = [
  {
    "id": "wan/2-2-a14b-speech-to-video-turbo",
    "label": "Wan 2.2 Speech-to-Video Turbo",
    "kind": "talk",
    "api": "jobs",
    "blurb": "Only lip-sync model with a real motion knob (guidance_scale) and a negative prompt.",
    "portrait": "image_url",
    "audio": "audio_url",
    "resolutionField": "resolution",
    "resolutions": [
      "480p",
      "580p",
      "720p"
    ],
    "resolutionDefault": "480p",
    "guidance": [
      1.5,
      7
    ],
    "fields": []
  },
  {
    "id": "kling/ai-avatar-pro",
    "label": "Kling AI Avatar — Pro",
    "kind": "talk",
    "api": "jobs",
    "blurb": "Highest realism and facial detail. Audio up to 5 minutes.",
    "portrait": "image_url",
    "audio": "audio_url",
    "promptRequired": true,
    "fields": [],
    "audioMaxSeconds": 300
  },
  {
    "id": "omnihuman-1-5",
    "label": "OmniHuman 1.5",
    "kind": "talk",
    "api": "jobs",
    "blurb": "ByteDance. Natural upper-body motion. Audio under 60 seconds.",
    "portrait": "image_url",
    "audio": "audio_url",
    "fields": [
      {
        "name": "output_resolution",
        "label": "Resolution",
        "type": "select",
        "options": [
          "720",
          "1080"
        ],
        "default": "1080"
      }
    ],
    "resolutionField": "output_resolution",
    "resolutions": [
      "720",
      "1080"
    ],
    "resolutionDefault": "1080",
    "audioMaxSeconds": 60
  },
  {
    "id": "kling/ai-avatar-standard",
    "label": "Kling AI Avatar — Standard",
    "kind": "talk",
    "api": "jobs",
    "blurb": "Cheaper Kling tier. Stable lip-sync, less facial detail.",
    "portrait": "image_url",
    "audio": "audio_url",
    "promptRequired": true,
    "fields": [],
    "audioMaxSeconds": 300
  },
  {
    "id": "infinitalk/from-audio",
    "label": "InfiniteTalk",
    "kind": "talk",
    "api": "jobs",
    "blurb": "Open-source. Long-form talking video from one portrait.",
    "portrait": "image_url",
    "audio": "audio_url",
    "fields": [
      {
        "name": "resolution",
        "label": "Resolution",
        "type": "select",
        "options": [
          "480p",
          "720p"
        ],
        "default": "480p"
      }
    ],
    "resolutionField": "resolution",
    "resolutions": [
      "480p",
      "720p"
    ],
    "resolutionDefault": "480p"
  }
];

export function getModelById(id) { return [t2iModels, i2iModels].flat().find(m => m.id === id); }
export function getVideoModelById(id) { return [t2vModels, i2vModels, v2vModels].flat().find(m => m.id === id); }
export function getI2IModelById(id) { return i2iModels.find(m => m.id === id); }
export function getI2VModelById(id) { return i2vModels.find(m => m.id === id); }
export function getLipSyncModelById(id) { return lipsyncModels.find(m => m.id === id); }

// Lip-sync models split by input type, used by LipSyncStudio's mode toggle.
// The kie registry in data/models.json has no `category` field: talk models
// take either a portrait image (`portrait` param) or a video (`video` param).
// Currently every talk model is portrait-based, so the video list is empty.
export const imageLipSyncModels = lipsyncModels.filter(m => m.portrait);
export const videoLipSyncModels = lipsyncModels.filter(m => m.video);

export function getAspectRatiosForModel(modelId) {
  const m = getModelById(modelId);
  return m?.aspects || ['1:1'];
}
export function getResolutionsForModel(modelId) {
  const m = getModelById(modelId);
  return m?.resolutions || [];
}
export function getQualityFieldForModel(modelId) {
  // Registry models list their sizes under `resolutions`; kie expects them as `resolution`.
  const m = getModelById(modelId);
  return m?.resolutionField || (m?.resolutions ? 'resolution' : 'quality');
}

export function getAspectRatiosForI2IModel(modelId) {
  const m = i2iModels.find(x => x.id === modelId);
  return m?.aspects || ['1:1'];
}
export function getResolutionsForI2IModel(modelId) {
  const m = i2iModels.find(x => x.id === modelId);
  return m?.resolutions || [];
}
export function getQualityFieldForI2IModel(modelId) {
  // Registry models list their sizes under `resolutions`; kie expects them as `resolution`.
  const m = i2iModels.find(x => x.id === modelId);
  return m?.resolutionField || (m?.resolutions ? 'resolution' : 'quality');
}
export function getMaxImagesForI2IModel(modelId) {
  const m = i2iModels.find(x => x.id === modelId);
  return m?.images?.max || 1;
}

export function getAspectRatiosForVideoModel(modelId) {
  const m = getVideoModelById(modelId);
  return m?.aspects || ['16:9'];
}
export function getDurationsForModel(modelId) {
  const m = getVideoModelById(modelId);
  return m?.durations || [];
}
export function getResolutionsForVideoModel(modelId) {
  const m = getVideoModelById(modelId);
  return m?.resolutions || [];
}

export function getAspectRatiosForI2VModel(modelId) {
  const m = i2vModels.find(x => x.id === modelId);
  return m?.aspects || ['16:9'];
}
export function getDurationsForI2VModel(modelId) {
  const m = i2vModels.find(x => x.id === modelId);
  return m?.durations || [];
}
export function getResolutionsForI2VModel(modelId) {
  const m = i2vModels.find(x => x.id === modelId);
  return m?.resolutions || [];
}

export function getModesForModel(modelId) {
  const m = getVideoModelById(modelId);
  return m?.modes || [];
}

export function getResolutionsForLipSyncModel(modelId) {
  const m = getLipSyncModelById(modelId);
  return m?.resolutions || [];
}

// --- Studio compatibility -------------------------------------------------
// The registry entries use the kie schema (`label`, `blurb`), while the
// studios were written against `name` / `description`. Normalize once here
// so every list the studios consume carries both spellings.
for (const list of [t2iModels, i2iModels, t2vModels, i2vModels, v2vModels, lipsyncModels]) {
  for (const m of list) {
    if (!m.name) m.name = m.label || m.id;
    if (!m.description) m.description = m.blurb || '';
  }
}

// ── Only the models chosen for this site (older ones were wired to the wrong
// kie.ai models, or no longer exist there) ─────────────────────────────────
const KEEP_IMAGE = new Set([
  'gpt-image-2-6/flare-text-to-image', 'gpt-image-2-6/sunburst-text-to-image', 'gpt-image-2-6/economy-text-to-image',
  'gpt-image-2-6/flare-image-to-image', 'gpt-image-2-6/sunburst-image-to-image', 'gpt-image-2-6/economy-image-to-image',
  'seedream/5-5-text-to-image', 'seedream/5-5-image-to-image', 'nano-banana-3', 'kling-4-0/image',
  'ideogram/v4-6-dev-text-to-image', 'ideogram/v4-6-dev-edit',
]);
const KEEP_VIDEO = new Set([
  'bytedance/seedance-2-5', 'bytedance/seedance-2-5-flash', 'happywan/video', 'happywan/video-prime',
  'kling-4.0/keyframe-to-video', 'kling-4.0/flash-keyframe-to-video', 'kling-4.5-preview/text-to-video',
  'muse/video-2-0',
]);
const keepOnly = (list, keep) => { const k = list.filter(m => keep.has(m.id)); list.splice(0, list.length, ...k); };
keepOnly(t2iModels, KEEP_IMAGE);
keepOnly(i2iModels, KEEP_IMAGE);
keepOnly(t2vModels, KEEP_VIDEO);
keepOnly(i2vModels, KEEP_VIDEO);

// ── Reference images and start/end frames (kie.ai limits per model) ─────────
// refs: how many reference images a model takes and how they are sent.
// lastFrame: the model also accepts an end frame (last_frame_url).
const REF_SETTINGS = {
  'bytedance/seedance-2-5': { refs: { max: 30, param: 'reference_image_urls', taskField: 'omni_reference_task_type' }, lastFrame: true },
  'bytedance/seedance-2-5-flash': { refs: { max: 10, param: 'reference_image_urls', taskField: 'omni_reference_task_type' }, lastFrame: true },
  'happywan/video': { refs: { max: 50, param: 'reference_image_urls', taskField: 'reference_task_type' }, lastFrame: true },
  'happywan/video-prime': { refs: { max: 50, param: 'reference_image_urls', taskField: 'reference_task_type' }, lastFrame: true },
  'kling-4.0/keyframe-to-video': { refs: { max: 10, param: 'image_urls', kieModel: 'kling-4.0/reference-to-video', kling: true }, lastFrame: true },
  'kling-4.0/flash-keyframe-to-video': { refs: { max: 10, param: 'image_urls', kieModel: 'kling-4.0/flash-reference-to-video', kling: true }, lastFrame: false },
  // Kling 4.5 Preview: start frame plus optional end frame; no reference images on kie.ai yet.
  'kling-4.5-preview/text-to-video': { lastFrame: true },
  // Muse: up to 20 reference images, named @Image1… in the prompt; no end frame.
  'muse/video-2-0': { refs: { max: 20, param: 'reference_images', muse: true }, lastFrame: false },
};
for (const m of [...t2vModels, ...i2vModels]) {
  if (REF_SETTINGS[m.id]) Object.assign(m, REF_SETTINGS[m.id]);
}
// Models that take reference images (the "References" tab).
export const refModels = t2vModels.filter(m => m.refs);
// Reference images a video-to-video model can take alongside the video.
for (const m of v2vModels) {
  if (m.task === 'kling') { m.imageMax = 10; m.imageParam = 'image_urls'; }
  else if (m.muse) { m.imageMax = 20; m.imageParam = 'reference_images'; }
  else if (m.kieModel.startsWith('happywan')) { m.imageMax = 50; m.imageParam = 'reference_image_urls'; }
  else { m.imageMax = m.kieModel.endsWith('flash') ? 10 : 30; m.imageParam = 'reference_image_urls'; }
}

// ── Matching text-to-image / edit models ─────────────────────────────────────
// Adding a picture in the Image studio switches to the edit version of the
// model you picked (and removing it switches back). No model picked: still none.
const PAIRS = [
  ['gpt-image-2-6/flare-text-to-image', 'gpt-image-2-6/flare-image-to-image'],
  ['gpt-image-2-6/sunburst-text-to-image', 'gpt-image-2-6/sunburst-image-to-image'],
  ['gpt-image-2-6/economy-text-to-image', 'gpt-image-2-6/economy-image-to-image'],
  ['seedream/5-5-text-to-image', 'seedream/5-5-image-to-image'],
  ['ideogram/v4-6-dev-text-to-image', 'ideogram/v4-6-dev-edit'],
  ['nano-banana-3', 'nano-banana-3'],
  ['kling-4-0/image', 'kling-4-0/image'],
];
export function editModelFor(textModelId) {
  const id = PAIRS.find(([t]) => t === textModelId)?.[1];
  return i2iModels.find(m => m.id === id) || null;
}
export function textModelFor(editModelId) {
  const id = PAIRS.find(([, e]) => e === editModelId)?.[0];
  return t2iModels.find(m => m.id === id) || null;
}
