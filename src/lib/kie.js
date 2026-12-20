import { getModelById, getVideoModelById, getI2IModelById, getI2VModelById } from './models.js';
import * as cf from './api.js';
import { shrinkImage } from './shrinkImage.js';
import { getKieKey, isGuest, GUEST_MESSAGE } from './guest.js';
import { startActivity, updateActivity, findActivityByTask, logError } from './logs.js';

// All result links kie.ai reported for a finished job.
function resultUrls(data) {
    if (Array.isArray(data?.resultUrls) && data.resultUrls.length) return data.resultUrls;
    if (data?.response?.resultUrls?.length) return data.response.resultUrls;
    if (typeof data?.resultJson === 'string') {
        try { const p = JSON.parse(data.resultJson); if (p?.resultUrls?.length) return p.resultUrls; } catch { /* not JSON */ }
    }
    return data?.url ? [data.url] : [];
}

// Records a finished job in the Activity log (and a failed one in Errors too).
function logDone(id, data) {
    // Mac app: keep a copy of the result in the library (Kie.ai deletes its files after a while).
    import('./library.js').then(({ keepCopies }) => keepCopies(resultUrls(data))).catch(() => {});
    const credits = Number(data?.creditsConsumed);
    updateActivity(id, {
        status: 'success',
        results: resultUrls(data),
        credits: Number.isFinite(credits) ? credits : null,
        kieSeconds: Number.isFinite(Number(data?.costTime)) ? Math.round(Number(data.costTime) / 1000) : null,
    });
}
function logFailed(id, error, extra = {}) {
    const message = error?.message || String(error);
    if (id) updateActivity(id, { status: 'failed', error: message });
    logError({ source: 'Generation', message, detail: { ...extra, stack: error?.stack } });
}

// Plain-English error text, with kie.ai's own message kept in full.
function kieErrorText(code, msg, kind = '') {
    const said = msg || 'Unknown error';
    if (Number(code) === 402 && /image/i.test(kind) && !/video/i.test(kind)) {
        return 'Not enough Kie.ai credits for this image, so Kie.ai did not start it (nothing was charged).\n\n'
            + 'Try a lower quality or size, fewer reference images, or top up at kie.ai.\n\nKie.ai said: ' + said;
    }
    if (Number(code) === 402) {
        return 'Not enough Kie.ai credits for this generation, so Kie.ai did not start it (nothing was charged).\n\n'
            + 'Videos cost per second, and with a reference video Kie.ai also charges for the length of your uploaded video. '
            + 'For "Edit Video" the model chooses the length, so Kie.ai may want more credits available than the estimate — "Video as Reference" with a set length avoids that. '
            + 'To make it cheaper: use a shorter reference video, a shorter length, or 480p/720p, or try the Flash model. '
            + 'Or top up at kie.ai.\n\nKie.ai said: ' + said;
    }
    return `KIE Error ${code}: ${said}`;
}

const KIE_BASE = 'https://api.kie.ai';

// Ideogram 4.6 wants a size in pixels: the long side is 2048 (2K) or 4096 (4K),
// the other side follows the chosen ratio, both multiples of 32. "auto" keeps
// Ideogram's own default (for edits: the same size as your image).
export function ideogramSize(aspect, resolution) {
    const m = /^(\d+):(\d+)$/.exec(String(aspect || ''));
    if (!m) return 'auto';
    const long = String(resolution || '').toUpperCase() === '4K' ? 4096 : 2048;
    const w = Number(m[1]), h = Number(m[2]);
    const r32 = (n) => Math.max(256, Math.round(n / 32) * 32);
    return w >= h ? { width: long, height: r32(long * h / w) } : { width: r32(long * w / h), height: long };
}

// When the content-factory backend session is active (cf marker in
// localStorage), generation goes through the /api function bridge instead.
const cfPath = () => {
    if (!localStorage.getItem('cf_backend')) return null;
    return cf;
};

export class KieClient {
    constructor() {
        // Dev requests go through the vite proxy ('/api' → https://api.kie.ai)
        this.baseUrl = import.meta.env.DEV ? '' : KIE_BASE;
    }

    getKey() {
        if (isGuest()) throw new Error(GUEST_MESSAGE);
        const key = window.__KIE_KEY__ || getKieKey();
        if (!key) throw new Error('API Key missing. Please set your kie.ai key in Settings.');
        return key;
    }

    async _submitTask(model, input, params = {}) {
        const logId = startActivity({ kind: params.kind, model, input });
        let taskId = '';
        try {
            const result = await this._submitTaskInner(model, input, {
                ...params,
                onRequestId: (id) => { taskId = id; updateActivity(logId, { status: 'running', taskId: id }); if (params.onRequestId) params.onRequestId(id); },
            });
            logDone(logId, result);
            return result;
        } catch (e) {
            logFailed(logId, e, { model, taskId });
            throw e;
        }
    }

    async _submitTaskInner(model, input, params = {}) {
        const key = this.getKey();
        const body = { model, input };
        console.log('[Kie] createTask:', model);
        console.log('[Kie] Payload:', body);

        const response = await fetch(`${this.baseUrl}/api/v1/jobs/createTask`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error('[Kie] API Error Body:', errText);
            throw new Error(`API Request Failed: ${response.status} ${response.statusText} - ${errText.slice(0, 200)}`);
        }

        const json = await response.json();
        console.log('[Kie] Submit Response:', json);

        if (json.code && json.code !== 200) {
            throw new Error(kieErrorText(json.code, json.msg, params.kind));
        }

        const taskId = json.data?.taskId;
        if (!taskId) return json;

        if (params.onRequestId) params.onRequestId(taskId);
        return this.pollJobs(taskId, key, params.maxAttempts || 300, params.interval || 2000);
    }

    async pollJobs(taskId, key, maxAttempts = 60, interval = 2000) {
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            await new Promise(resolve => setTimeout(resolve, interval));
            console.log(`[Kie] Poll ${attempt}/${maxAttempts} ${taskId}`);

            try {
                const response = await fetch(`${this.baseUrl}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` }
                });

                if (!response.ok) {
                    const errText = await response.text();
                    console.warn(`[Kie] Poll error (${response.status}):`, errText);
                    if (response.status >= 500) continue;
                    throw new Error(`Poll Failed: ${response.status} - ${errText.slice(0, 100)}`);
                }

                const json = await response.json();
                if (json.code && json.code !== 200) {
                    if (attempt === maxAttempts) throw new Error(`KIE Poll Error ${json.code}: ${json.msg}`);
                    continue;
                }

                const data = json.data || {};
                const state = (data.state || '').toLowerCase();

                if (state === 'success') return data;
                if (state === 'fail' || state === 'error') {
                    throw new Error(`Generation failed: ${data.failMsg || 'Unknown error'}`);
                }
            } catch (error) {
                if (attempt === maxAttempts) throw error;
                console.warn('[Kie] Poll attempt failed, retrying...', error.message);
            }
        }
        throw new Error('Generation timed out after polling.');
    }

    async pollVeo(taskId, key, maxAttempts, interval) {
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            await new Promise(resolve => setTimeout(resolve, interval));
            console.log(`[Kie] Veo poll ${attempt}/${maxAttempts} ${taskId}`);

            try {
                const response = await fetch(`${this.baseUrl}/api/v1/veo/record-info?taskId=${encodeURIComponent(taskId)}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` }
                });

                if (!response.ok) {
                    const errText = await response.text();
                    console.warn(`[Kie] Poll error (${response.status}):`, errText);
                    if (response.status >= 500) continue;
                    throw new Error(`Poll Failed: ${response.status} - ${errText.slice(0, 100)}`);
                }

                const json = await response.json();
                const data = json.data || {};
                const flag = data.successFlag;

                if (flag === 1) {
                    const urls = data.response?.resultUrls || [];
                    return { ...data, resultUrls: urls };
                }
                if (flag === 2 || flag === 3) {
                    throw new Error(`Generation failed: ${data.errorMessage || 'Unknown error'}`);
                }
            } catch (error) {
                if (attempt === maxAttempts) throw error;
                console.warn('[Kie] Poll attempt failed, retrying...', error.message);
            }
        }
        throw new Error('Generation timed out after polling.');
    }

    async pollForResult(requestId, key, maxAttempts = 300, interval = 2000) {
        const logId = findActivityByTask(String(requestId))
            || startActivity({ kind: 'Resumed job', model: '', input: { taskId: requestId } });
        updateActivity(logId, { status: 'running', taskId: String(requestId) });
        try {
            const result = await this._pollForResultInner(requestId, key, maxAttempts, interval);
            logDone(logId, result);
            return result;
        } catch (e) {
            logFailed(logId, e, { taskId: requestId });
            throw e;
        }
    }

    async _pollForResultInner(requestId, key, maxAttempts = 300, interval = 2000) {
        if (String(requestId).startsWith('cf:')) {
            return cf.resumePoll(requestId, maxAttempts, interval);
        }
        key = key || this.getKey();
        if (requestId.startsWith('veo:')) {
            return this.pollVeo(requestId.slice('veo:'.length), key, maxAttempts, interval);
        }
        return this.pollJobs(requestId, key, maxAttempts, interval);
    }

    _extractUrl(data) {
        if (Array.isArray(data.resultUrls) && data.resultUrls.length) return data.resultUrls[0];
        if (data.response?.resultUrls?.length) return data.response.resultUrls[0];
        if (typeof data.resultJson === 'string') {
            try {
                const parsed = JSON.parse(data.resultJson);
                if (parsed?.resultUrls?.length) return parsed.resultUrls[0];
            } catch { /* not JSON */ }
        }
        return null;
    }

    _imageModel(id) {
        const modelInfo = getModelById(id) || { id, endpoint: id };
        // GPT Image 2.6 registry ids are the exact kie model names.
        if (id.startsWith('gpt-image-2-6/')) return { ...modelInfo, slug: id };
        if (modelInfo.direct) return { ...modelInfo, slug: id };
        if (id.includes('nano-banana-pro')) return { ...modelInfo, slug: 'nano-banana-pro' };
        if (id.includes('nano-banana-2')) return { ...modelInfo, slug: 'nano-banana-2' };
        if (id.includes('nano-banana')) return { ...modelInfo, slug: 'nano-banana' };
        if (id.includes('grok')) return { ...modelInfo, slug: 'grok-imagine/text-to-image' };
        return { ...modelInfo, slug: 'nano-banana-2' };
    }

    _editModel(id) {
        const modelInfo = getI2IModelById(id) || { id, endpoint: id };
        if (id.startsWith('gpt-image-2-6/')) return { ...modelInfo, slug: id, mode: 'input_urls' };
        if (modelInfo.direct) return { ...modelInfo, slug: id };
        if (id.includes('qwen')) return { ...modelInfo, slug: 'qwen/image-to-image', mode: 'single' };
        if (id.includes('gpt')) return { ...modelInfo, slug: 'gpt-image-2-image-to-image', mode: 'input_urls' };
        if (id.includes('nano-banana-pro')) return { ...modelInfo, slug: 'nano-banana-pro', mode: 'image_input' };
        if (id.includes('nano-banana-2')) return { ...modelInfo, slug: 'nano-banana-2', mode: 'image_input' };
        if (id.includes('nano-banana')) return { ...modelInfo, slug: 'nano-banana-edit', mode: 'image_input' };
        return { ...modelInfo, slug: 'nano-banana-edit', mode: 'image_input' };
    }

    // Registry models marked `direct` take their field names from the registry.
    _directImageInput(params, model) {
        const input = {};
        if (params.prompt) input.prompt = params.prompt;
        if (model.sizeMode === 'ideogram') {
            input.image_size = ideogramSize(params.aspect_ratio, params.resolution);
        } else {
            if (params.aspect_ratio) input.aspect_ratio = params.aspect_ratio;
            const resField = model.resolutionField || 'resolution';
            if (params[resField]) input[resField] = params[resField];
        }
        const images = params.images_list?.length ? params.images_list : (params.image_url ? [params.image_url] : null);
        if (images && model.images?.param) {
            const list = images.slice(0, model.images.max || images.length);
            if (model.images.single) {
                input[model.images.param] = list[0];
                if (model.images.extraParam && list.length > 1) input[model.images.extraParam] = list.slice(1);
            } else {
                input[model.images.param] = list;
            }
        }
        return input;
    }

    _imageInput(params, settings) {
        if (settings?.direct) return this._directImageInput(params, settings);
        // GPT Image 2.6 rejects 'jpg' (Economy only outputs png).
        const input = { output_format: String(params.model || '').startsWith('gpt-image-2-6/') ? 'png' : 'jpg' };
        if (params.prompt) input.prompt = params.prompt;
        if (params.aspect_ratio) input.aspect_ratio = params.aspect_ratio;
        if (params.resolution) input.resolution = String(params.resolution).toUpperCase().replace('K', 'K');
        if (typeof params.seed === 'number' && params.seed !== -1) input.seed = params.seed;

        const images = params.images_list?.length ? params.images_list : (params.image_url ? [params.image_url] : null);
        if (images) {
            if (settings.mode === 'single') input.image_url = images[0];
            else if (settings.mode === 'input_urls') input.input_urls = images;
            else input.image_input = images;
        }
        return input;
    }

    _videoModel(id, kind, hasImage) {
        const registry = kind === 'i2v' ? getI2VModelById(id) : getVideoModelById(id);
        const info = { ...registry } || { id, endpoint: id };

        if (registry?.direct) {
            // Some models use a separate kie.ai model once a start frame is given (Kling 4.5).
            const model = hasImage && registry.imageModel ? registry.imageModel : id;
            return { ...info, family: 'jobs', model, direct: true, withImage: hasImage };
        }

        if (id.includes('veo')) {
            const isFast = id.includes('fast');
            let model = 'veo3';
            if (isFast) model = 'veo3_fast';
            else if (id.includes('lite')) model = 'veo3_lite';
            return { ...info, family: 'veo', model, generationType: hasImage ? 'FIRST_AND_LAST_FRAMES_2_VIDEO' : 'TEXT_2_VIDEO' };
        }
        if (id.includes('kling')) {
            if (id.includes('2.1-standard')) return { ...info, family: 'jobs', model: 'kling/v2-1-standard' };
            return { ...info, family: 'jobs', model: 'kling/v2-1-pro' };
        }
        // Seedance 2.5 registry ids are the exact kie model names.
        if (id.startsWith('bytedance/seedance-2-5')) {
            return { ...info, family: 'jobs', model: id, videoInput: 'seedance25' };
        }
        if (id.includes('seedance')) {
            if (id.includes('v1.5')) return { ...info, family: 'jobs', model: 'bytedance/seedance-1.5-pro' };
            if (id.includes('lite')) return { ...info, family: 'jobs', model: 'bytedance/seedance-2-fast' };
            return { ...info, family: 'jobs', model: 'bytedance/seedance-2' };
        }
        if (id.includes('wan')) {
            return { ...info, family: 'jobs', model: 'wan/3-0-video', videoInput: 'first_frame' };
        }
        if (id.includes('sora') || id.includes('ovi')) {
            if (hasImage) {
                return { ...info, family: 'jobs', model: id.includes('pro') ? 'sora-2-pro-image-to-video' : 'sora-2-image-to-video' };
            }
            return { ...info, family: 'jobs', model: id.includes('pro') ? 'sora-2-pro-text-to-video' : 'sora-2-text-to-video' };
        }
        if (kind === 'i2v') return { ...info, family: 'jobs', model: 'sora-2-image-to-video' };
        return { ...info, family: 'jobs', model: 'sora-2-text-to-video' };
    }

    _videoInput(params, settings) {
        if (settings.direct) {
            const input = {};
            if (params.prompt) input.prompt = params.prompt;
            // Muse only uses a start image the prompt names (@Image1).
            if (settings.museFrame && params.image_url) input.prompt = this._musePrompt(params.prompt || '', 1, false, true);
            if (params.aspect_ratio && !(settings.withImage && settings.imageDropsAspect)) input[settings.aspectField || 'aspect_ratio'] = params.aspect_ratio;
            if (params.resolution) input.resolution = params.resolution;
            if (params.duration) input.duration = Number(params.duration);
            if (params.image_url && settings.images?.param) {
                input[settings.images.param] = settings.images.single ? params.image_url : [params.image_url];
            }
            if (params.last_frame_url && settings.lastFrame) input.last_frame_url = params.last_frame_url;
            return input;
        }
        const input = {};
        if (params.prompt) input.prompt = params.prompt;
        if (params.aspect_ratio) input.aspect_ratio = params.aspect_ratio;
        if (params.resolution) input.resolution = params.resolution;
        if (params.duration) input.duration = params.duration;

        const imageUrl = params.image_url;
        if (imageUrl) {
            if (settings.videoInput === 'seedance25') {
                // Animate the uploaded image as the opening frame.
                input.first_frame_url = imageUrl;
                if (params.last_frame_url) input.last_frame_url = params.last_frame_url;
            } else if (settings.videoInput === 'first_frame') {
                input.first_frame_url = imageUrl;
                if (input.resolution) input.resolution = String(input.resolution).toUpperCase();
            } else {
                input.image_urls = [imageUrl];
            }
        }
        return input;
    }

    /**
     * Generates an image (Text-to-Image or Image-to-Image)
     */
    async generateImage(params) {
        const bridge = cfPath();
        if (bridge) return bridge.generateImage(params);
        const modelInfo = this._imageModel(params.model);
        const settings = modelInfo.direct ? modelInfo : { mode: params.image_url ? 'image_input' : null };
        const input = this._imageInput(params, settings);

        const result = await this._submitTask(modelInfo.slug, input, { kind: params.image_url ? 'Image edit' : 'Image', onRequestId: params.onRequestId });
        const imageUrl = this._extractUrl(result) || result.url || result.output?.url;
        console.log('[Kie] Image URL:', imageUrl);
        return { ...result, url: imageUrl };
    }

    /**
     * Generates an image using an Image-to-Image model.
     */
    async generateI2I(params) {
        const bridge = cfPath();
        if (bridge) return bridge.generateI2I(params);
        const settings = this._editModel(params.model);
        const input = this._imageInput(params, settings);

        const result = await this._submitTask(settings.slug, input, { kind: 'Image edit', onRequestId: params.onRequestId });
        const imageUrl = this._extractUrl(result) || result.url || result.output?.url;
        console.log('[Kie] I2I Result URL:', imageUrl);
        return { ...result, url: imageUrl };
    }

    /**
     * Generates a video (Text-to-Video or Image-to-Video)
     */
    async generateVideo(params) {
        const bridge = cfPath();
        if (bridge) return bridge.generateVideo(params);
        const settings = this._videoModel(params.model, 't2v', !!params.image_url);
        return this._runVideo(settings, params);
    }

    /**
     * Generates a video using an Image-to-Video model.
     */
    async generateI2V(params) {
        const bridge = cfPath();
        if (bridge) return bridge.generateI2V(params);
        const settings = this._videoModel(params.model, 'i2v', !!params.image_url);
        return this._runVideo(settings, params);
    }

    async _runVideo(settings, params) {
        if (settings.family === 'veo') {
            const logId = startActivity({ kind: params.kind || (params.image_url ? 'Image to video' : 'Text to video'), model: settings.model, input: { ...params, onRequestId: undefined } });
            let taskId = '';
            try {
                const result = await this._runVeo(settings, {
                    ...params,
                    onRequestId: (id) => { taskId = id; updateActivity(logId, { status: 'running', taskId: id }); if (params.onRequestId) params.onRequestId(id); },
                });
                logDone(logId, result);
                return result;
            } catch (e) {
                logFailed(logId, e, { model: settings.model, taskId });
                throw e;
            }
        }

        const input = this._videoInput(params, settings);
        const result = await this._submitTask(settings.model, input, { kind: params.kind || (params.image_url ? 'Image to video' : 'Text to video'), onRequestId: params.onRequestId, maxAttempts: 900 });
        const videoUrl = this._extractUrl(result) || result.url || result.output?.url;
        console.log('[Kie] Video URL:', videoUrl);
        return { ...result, url: videoUrl };
    }

    async _runVeo(settings, params) {
        {
            const key = this.getKey();
            const body = {
                prompt: params.prompt,
                model: settings.model,
                generationType: settings.generationType,
                aspect_ratio: params.aspect_ratio || '16:9',
                resolution: params.resolution || '720p',
                enableFallback: false
            };
            if (params.image_url) body.imageUrls = [params.image_url];

            console.log('[Kie] Veo generate:', settings.model);
            console.log('[Kie] Veo Payload:', body);

            const response = await fetch(`${this.baseUrl}/api/v1/veo/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
                body: JSON.stringify(body)
            });

            if (!response.ok) {
                const errText = await response.text();
                console.error('[Kie] Veo API Error:', errText);
                throw new Error(`API Request Failed: ${response.status} ${response.statusText} - ${errText.slice(0, 200)}`);
            }

            const json = await response.json();
            if (json.code && json.code !== 200) throw new Error(kieErrorText(json.code, json.msg, 'Video'));

            const taskId = json.data?.taskId;
            if (!taskId) return json;

            if (params.onRequestId) params.onRequestId(`veo:${taskId}`);

            const result = await this.pollVeo(taskId, key, 900, 2000);
            const videoUrl = this._extractUrl(result) || result.url || result.output?.url;
            console.log('[Kie] Veo Result URL:', videoUrl);
            return { ...result, url: videoUrl };
        }
    }

    /**
     * Kling only uses uploaded assets that the prompt mentions (@image_1, @video_1).
     */
    _klingPrompt(prompt, imageCount, hasVideo) {
        const tags = [];
        if (hasVideo && !prompt.includes('@video_1')) tags.push('@video_1');
        for (let i = 1; i <= imageCount; i++) if (!prompt.includes(`@image_${i}`)) tags.push(`@image_${i}`);
        return tags.length ? `Using ${tags.join(', ')} as reference: ${prompt}` : prompt;
    }

    /**
     * Muse only uses uploaded media the prompt names (@Image1, @Video1). Adds the
     * names the prompt leaves out; with asFirstFrame the single image opens the video.
     */
    _musePrompt(prompt, imageCount, hasVideo, asFirstFrame = false) {
        const text = String(prompt || '').trim();
        if (asFirstFrame) return text.includes('@Image1') ? text : `Use @Image1 as the first frame. ${text}`.trim();
        const tags = [];
        if (hasVideo && !text.includes('@Video1')) tags.push('@Video1');
        for (let i = 1; i <= imageCount; i++) if (!new RegExp(`@Image${i}(?!\\d)`).test(text)) tags.push(`@Image${i}`);
        return tags.length ? `Using ${tags.join(', ')} as reference: ${text}` : text;
    }

    /**
     * Text plus any number of reference images (up to the model's limit).
     */
    async generateRefVideo(params) {
        const m = getVideoModelById(params.model);
        if (!m?.refs) throw new Error(`${m?.name || params.model} does not take reference images.`);
        const images = (params.image_urls || []).slice(0, m.refs.max);
        const prompt = (params.prompt || '').trim();
        const input = {};
        if (m.refs.kling) {
            if (!prompt) throw new Error('Kling needs a description of the video you want.');
            input.prompt = this._klingPrompt(prompt, images.length, false);
        } else if (m.refs.muse) {
            if (!prompt) throw new Error('Muse needs a description of the video you want.');
            input.prompt = this._musePrompt(prompt, images.length, false);
        } else {
            if (prompt) input.prompt = prompt;
            input[m.refs.taskField] = 'reference';
        }
        input[m.refs.param] = images;
        if (params.aspect_ratio) input[m.aspectField || 'aspect_ratio'] = params.aspect_ratio;
        if (params.resolution) input.resolution = params.resolution;
        if (params.duration) input.duration = Number(params.duration);
        const result = await this._submitTask(m.refs.kieModel || m.id, input, { kind: 'Video (references)', onRequestId: params.onRequestId, maxAttempts: 900 });
        const videoUrl = this._extractUrl(result) || result.url || result.output?.url;
        return { ...result, url: videoUrl };
    }

    /**
     * Processes a video through a Video-to-Video model.
     */
    async processV2V(params) {
        const m = getVideoModelById(params.model);
        if (!m?.v2v) throw new Error(`Unknown video-to-video model: ${params.model}`);
        if (!params.video_url) throw new Error('Please upload a video first.');
        const prompt = (params.prompt || '').trim();
        const input = {};
        if (m.task === 'kling') {
            if (!prompt) throw new Error('Kling needs a description of the video you want.');
            input.video_urls = [params.video_url];
        } else if (m.muse) {
            if (!prompt) throw new Error(m.task === 'extend' ? 'Describe what happens next in the new shot.' : 'Muse needs a description of the video you want.');
            if (m.task === 'extend') input.previous_video = params.video_url;
            else input.reference_videos = [params.video_url];
        } else {
            if (prompt) input.prompt = prompt;
            input.reference_video_urls = [params.video_url];
            input[m.taskField || 'reference_task_type'] = m.task;
        }
        const images = (params.image_urls || []).slice(0, m.imageMax || 0);
        if (images.length) input[m.imageParam] = images;
        if (m.task === 'kling') input.prompt = this._klingPrompt(prompt, images.length, true);
        // Continuing: the clip is "the previous video", never @Video1.
        if (m.muse) {
            const text = m.task === 'extend' ? prompt.replace(/@Video1(?!\d)/g, 'the previous video') : prompt;
            input.prompt = this._musePrompt(text, images.length, m.task !== 'extend');
        }
        if (params.resolution) input.resolution = params.resolution;
        if (params.aspect_ratio) input[m.aspectField || 'aspect_ratio'] = params.aspect_ratio;
        if (params.duration && m.durations?.length) input.duration = Number(params.duration);
        if (m.fixedInput) Object.assign(input, m.fixedInput);
        const result = await this._submitTask(m.kieModel, input, { kind: 'Video to video', onRequestId: params.onRequestId, maxAttempts: 900 });
        const videoUrl = this._extractUrl(result) || result.url || result.output?.url;
        return { ...result, url: videoUrl };
    }

    /**
     * Processes lipsync / speech-to-video generation.
     */
    async processLipSync(params) {
        const bridge = cfPath();
        if (bridge) return bridge.processLipSync(params);
        const key = this.getKey();
        void key;

        let slug;
        let input = {};

        if (params.video_url && params.audio_url) {
            // Driver: volcengine video-to-video lip sync (video + audio -> video)
            slug = 'volcengine/video-to-video-lip-sync';
            input = {
                mode: 'basic',
                video_url: params.video_url,
                audio_url: params.audio_url
            };
        } else if (params.image_url && params.audio_url) {
            // Driver: omnihuman 1.5 (portrait image + audio -> talking video)
            slug = 'omnihuman-1-5';
            input = {
                image_url: params.image_url,
                audio_url: params.audio_url,
                output_resolution: '1080'
            };
            if (params.prompt) input.prompt = params.prompt;
            if (params.seed !== undefined && params.seed !== -1) input.seed = params.seed;
        } else {
            throw new Error('LipSync requires both a source (image or video) and an audio file.');
        }

        const result = await this._submitTask(slug, input, { kind: 'Lip sync', onRequestId: params.onRequestId, maxAttempts: 900 });
        const videoUrl = this._extractUrl(result) || result.url || result.output?.url;
        console.log('[Kie] LipSync Result URL:', videoUrl);
        return { ...result, url: videoUrl };
    }

    /**
     * Uploads a file to KIE and returns the hosted URL.
     * Note: uploaded files expire after 24 hours.
     */
    /**
     * Uploads a file to kie.ai and returns its URL. Photos are shrunk first so
     * the upload is quick. onProgress(0..1) reports how much has been sent.
     */
    async uploadFile(file, opts = {}) {
        try {
            return await this._uploadFileInner(file, opts);
        } catch (e) {
            logError({ source: 'Upload', message: e?.message || String(e), detail: { file: file?.name, sizeMB: file?.size ? +(file.size / 1e6).toFixed(2) : null, type: file?.type } });
            throw e;
        }
    }

    async _uploadFileInner(file, { onProgress } = {}) {
        const bridge = cfPath();
        if (bridge) return bridge.uploadFile(file);
        const key = this.getKey();
        // kie.ai's file upload API lives on its own host (see docs.kie.ai/file-upload-api).
        const url = 'https://kieai.redpandaai.co/api/file-stream-upload';

        const toSend = await shrinkImage(file);
        if (toSend !== file) console.log(`[Kie] Shrunk ${file.name}: ${(file.size / 1e6).toFixed(1)} MB -> ${(toSend.size / 1e6).toFixed(1)} MB`);

        // A unique name for every upload: Kie.ai stores files by name, so two
        // uploads called "image.jpg" would otherwise share (and overwrite) one link.
        const dot = toSend.name.lastIndexOf('.');
        const base = (dot > 0 ? toSend.name.slice(0, dot) : toSend.name).replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60) || 'upload';
        const ext = dot > 0 ? toSend.name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
        const uniqueName = `${base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const formData = new FormData();
        formData.append('file', toSend, uniqueName);
        formData.append('uploadPath', 'open-higgsfield');
        formData.append('fileName', uniqueName);

        // XMLHttpRequest (not fetch) so the page can show upload progress.
        const started = performance.now();
        const { status, text } = await new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', url);
            xhr.setRequestHeader('Authorization', `Bearer ${key}`);
            xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
            xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
            xhr.onerror = () => reject(new Error('File upload failed: network error'));
            xhr.ontimeout = () => reject(new Error('File upload failed: timed out'));
            xhr.send(formData);
        });

        if (status < 200 || status >= 300) {
            throw new Error(`File upload failed: ${status} - ${String(text).slice(0, 200)}`);
        }
        let json;
        try { json = JSON.parse(text); } catch { throw new Error('File upload failed: unexpected reply'); }

        if (json.code && json.code !== 200) {
            throw new Error(`File upload failed: ${json.code} ${json.msg}`);
        }

        const fileUrl = json.data?.fileUrl || json.data?.downloadUrl || json.data?.url || json.url;
        if (!fileUrl) throw new Error('No URL returned from file upload');
        // A slow upload is noted in the Logs (size, time, speed) so it's clear
        // whether the time went on this connection or Kie.ai's upload server.
        const secs = (performance.now() - started) / 1000;
        const mb = toSend.size / 1e6;
        console.log(`[Kie] Uploaded ${mb.toFixed(2)} MB in ${secs.toFixed(1)}s`);
        if (secs > 10) {
            logError({ level: 'warning', source: 'Upload', message: `Uploading ${toSend.name} (${mb.toFixed(1)} MB) took ${Math.round(secs)} seconds (${(mb / secs).toFixed(2)} MB/s).`,
                detail: { file: toSend.name, sizeMB: +mb.toFixed(2), originalMB: +(file.size / 1e6).toFixed(2), seconds: +secs.toFixed(1), host: 'kieai.redpandaai.co' } });
        }
        return fileUrl;
    }

    getDimensionsFromAR(ar) {
        switch (ar) {
            case '1:1': return [1024, 1024];
            case '16:9': return [1280, 720];
            case '9:16': return [720, 1280];
            case '4:3': return [1152, 864];
            case '3:2': return [1216, 832];
            case '21:9': return [1536, 640];
            default: return [1024, 1024];
        }
    }
}

export const kie = new KieClient();
