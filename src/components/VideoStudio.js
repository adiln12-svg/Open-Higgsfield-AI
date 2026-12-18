import { editorialHero } from './editorialHero.js';
import { kie } from '../lib/kie.js';
import { fetchMedia, proxiedMediaUrl } from '../lib/mediaProxy.js';
import { t2vModels, getAspectRatiosForVideoModel, getDurationsForModel, getResolutionsForVideoModel, i2vModels, getAspectRatiosForI2VModel, getDurationsForI2VModel, getResolutionsForI2VModel, v2vModels, refModels, getModesForModel } from '../lib/models.js';
import { AuthModal } from './AuthModal.js';
import { createUploadPicker } from './UploadPicker.js';
import { savePendingJob, removePendingJob, getPendingJobs } from '../lib/pendingJobs.js';
import { sortByPriceDesc, loadPricing, modelPrice } from '../lib/modelSort.js';
import { createRefChips, translateRefLabels, checkRefLabels } from '../lib/refLabels.js';
import { askForModel, takePrefill } from '../lib/chooseModel.js';
import { createMoodboardControl } from './MoodboardControl.js';
import { boardImageUrls, moodboardPrompt, thumbUrl } from '../lib/moodboards.js';
import { createCostLine, estimateVideo, videoSeconds, creditsUsed, refreshBalance } from '../lib/credits.js';
import { getKieKey } from '../lib/guest.js';

export function VideoStudio() {
    const container = document.createElement('div');

    // Button labels are looked up inside this studio (not the whole page),
    // and a missing label is skipped instead of crashing (e.g. "Image upload
    // failed: Cannot set properties of null").
    const findLabel = (id) => container.querySelector('#' + id) || document.getElementById(id);
    const setLabel = (id, text) => { const el = findLabel(id); if (el) el.textContent = text; };
    const getLabel = (id) => findLabel(id)?.textContent ?? '';
    container.className = 'w-full h-full flex flex-col items-center justify-center bg-app-bg relative p-4 md:p-6 overflow-y-auto custom-scrollbar overflow-x-hidden';

    // --- State ---
    loadPricing();
    // No model is picked for you: you choose one from the menu.
    const NO_MODEL = 'Choose a model';
    let selectedModel = null;
    let selectedModelName = NO_MODEL;
    let selectedAr = '16:9';
    let selectedDuration = 5;
    let selectedResolution = '';
    let selectedQuality = '';
    let selectedMode = '';
    let lastGenerationId = null;
    let lastGenerationModel = null;
    let dropdownOpen = null;
    let uploadedImageUrl = null;
    let imageMode = false; // false = t2v models, true = i2v models
    let v2vMode = false;   // true = video-to-video tools mode
    let uploadedVideoUrl = null;
    // Two tabs: 'refs' (text + any number of reference images + optional
    // reference video) and 'frames' (start frame + optional end frame).
    let videoTab = 'refs';
    let refImageUrls = [];
    let endFrameUrl = null;
    let uploadedVideoSeconds = null; // length of the uploaded reference video
    let uploadedVideoName = '';

    // A moodboard with pictures counts as reference images (References tab).
    let mood = null;
    const boardImageCount = () => mood?.getBoard()?.images.length || 0;
    const getCurrentModels = () => videoTab === 'frames' ? i2vModels
        : v2vMode ? v2vModels
        : (refImageUrls.length || boardImageCount()) ? refModels
        : t2vModels;
    // How many moodboard pictures fit after your own reference pictures.
    // Start & End Frame: none (the pictures there are the frames); its style notes still apply.
    const moodboardRoom = (ownCount) => {
        const n = boardImageCount();
        if (!n || videoTab !== 'refs') return 0;
        const m = getCurrentModels().find(x => x.id === selectedModel);
        if (!m) return 0;
        const max = m.imageMax || m.refs?.max || (v2vMode ? 9 : 0);
        return Math.min(n, Math.max(0, max - ownCount));
    };
    const getCurrentAspectRatios = (id) => imageMode ? getAspectRatiosForI2VModel(id) : getAspectRatiosForVideoModel(id);
    const getCurrentDurations = (id) => imageMode ? getDurationsForI2VModel(id) : getDurationsForModel(id);
    const getCurrentResolutions = (id) => imageMode ? getResolutionsForI2VModel(id) : getResolutionsForVideoModel(id);
    const getCurrentModes = (id) => getModesForModel(id);
    const getCurrentModel = () => getCurrentModels().find(m => m.id === selectedModel);
    const getQualitiesForModel = (id) => {
        const model = getCurrentModels().find(m => m.id === id);
        return model?.inputs?.quality?.enum || [];
    };

    // ==========================================
    // 1. HERO SECTION
    // ==========================================
    const hero = document.createElement('div');
    hero.className = 'flex flex-col items-center mb-10 md:mb-20 animate-fade-in-up transition-all duration-700';
    hero.innerHTML = editorialHero({ eyebrow: 'Video Studio', title: 'Direct your next <span class="serif-i">scene</span>', sub: 'From text, reference images, start &amp; end frames or your own video — Seedance 2.5, HappyWan, Kling 4.5 and Kling 4.0.' });
    container.appendChild(hero);

    // ==========================================
    // 2. PROMPT BAR
    // ==========================================
    const promptWrapper = document.createElement('div');
    promptWrapper.className = 'w-full max-w-4xl relative z-40 animate-fade-in-up studio-bar-wrap';
    promptWrapper.style.animationDelay = '0.2s';

    const bar = document.createElement('div');
    bar.className = 'w-full bg-[#111]/90 backdrop-blur-xl border border-white/10 rounded-[1.5rem] md:rounded-[2.5rem] p-3 md:p-5 flex flex-col gap-3 md:gap-5 shadow-3xl studio-bar';

    const topRow = document.createElement('div');
    topRow.className = 'flex items-start gap-5 px-2';

    // --- Image Upload Picker (Image-to-Video) ---
    // Start frame ("Start & End Frame" tab)
    const picker = createUploadPicker({
        anchorContainer: container,
        onSelect: ({ url }) => { uploadedImageUrl = url; updatePlaceholder(); },
        onClear: () => { uploadedImageUrl = null; updatePlaceholder(); }
    });
    // End frame ("Start & End Frame" tab, models that support it)
    const endPicker = createUploadPicker({
        anchorContainer: container,
        onSelect: ({ url }) => { endFrameUrl = url; updatePlaceholder(); },
        onClear: () => { endFrameUrl = null; updatePlaceholder(); }
    });
    // Reference images ("References" tab): as many as the model takes
    const refPicker = createUploadPicker({
        anchorContainer: container,
        maxImages: 50,
        onSelect: ({ url, urls }) => { refImageUrls = urls || [url]; chooseModelForState(); },
        onClear: () => { refImageUrls = []; chooseModelForState(); }
    });

    const frameSlot = (trigger, caption) => {
        const w = document.createElement('div');
        w.className = 'flex flex-col items-center shrink-0';
        const cap = document.createElement('div');
        cap.className = 'text-[9px] font-bold text-muted uppercase tracking-wider mt-0.5';
        cap.textContent = caption;
        w.appendChild(trigger);
        w.appendChild(cap);
        return w;
    };
    const startWrap = frameSlot(picker.trigger, 'Start');
    const endWrap = frameSlot(endPicker.trigger, 'End');
    const framesGroup = document.createElement('div');
    framesGroup.className = 'gap-2 shrink-0';
    framesGroup.style.display = 'none';
    framesGroup.appendChild(startWrap);
    framesGroup.appendChild(endWrap);
    const refWrap = frameSlot(refPicker.trigger, 'Images');
    topRow.appendChild(framesGroup);
    topRow.appendChild(refWrap);
    container.appendChild(picker.panel);
    container.appendChild(endPicker.panel);
    container.appendChild(refPicker.panel);

    // --- Video Upload Picker (Video-to-Video) ---
    const videoFileInput = document.createElement('input');
    videoFileInput.type = 'file';
    videoFileInput.accept = 'video/*';
    videoFileInput.className = 'hidden';

    const videoPickerBtn = document.createElement('button');
    videoPickerBtn.type = 'button';
    videoPickerBtn.title = 'Add a reference video';
    videoPickerBtn.className = 'w-10 h-10 shrink-0 rounded-xl border transition-all flex items-center justify-center relative overflow-hidden mt-1.5 bg-white/5 border-white/10 hover:bg-white/10 hover:border-primary/40 group';

    const videoIconEl = document.createElement('div');
    videoIconEl.className = 'flex items-center justify-center w-full h-full';
    videoIconEl.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-muted group-hover:text-primary transition-colors"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`;

    const videoSpinnerEl = document.createElement('div');
    videoSpinnerEl.className = 'hidden items-center justify-center w-full h-full';
    videoSpinnerEl.innerHTML = `<span class="text-primary text-[10px] font-black" data-pct>0%</span>`;
    const setVideoPct = (f) => { const el = videoSpinnerEl.querySelector('[data-pct]'); if (el) el.textContent = `${Math.min(99, Math.round(f * 100))}%`; };

    const videoReadyEl = document.createElement('div');
    videoReadyEl.className = 'hidden items-center justify-center w-full h-full';
    videoReadyEl.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-primary"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/><polyline points="7 10 10 13 15 8" stroke="#ff5a1f" stroke-width="2.5"/></svg>`;

    videoPickerBtn.appendChild(videoFileInput);
    videoPickerBtn.appendChild(videoIconEl);
    videoPickerBtn.appendChild(videoSpinnerEl);
    videoPickerBtn.appendChild(videoReadyEl);

    const showVideoIcon = () => {
        videoIconEl.classList.replace('hidden', 'flex');
        videoSpinnerEl.classList.add('hidden'); videoSpinnerEl.classList.remove('flex');
        videoReadyEl.classList.add('hidden'); videoReadyEl.classList.remove('flex');
        videoPickerBtn.classList.remove('border-primary/60');
        videoPickerBtn.classList.add('border-white/10');
        videoPickerBtn.title = 'Add a reference video';
    };

    const showVideoSpinner = () => {
        videoIconEl.classList.add('hidden'); videoIconEl.classList.remove('flex');
        videoSpinnerEl.classList.replace('hidden', 'flex');
        videoReadyEl.classList.add('hidden'); videoReadyEl.classList.remove('flex');
    };

    const showVideoReady = (filename) => {
        videoIconEl.classList.add('hidden'); videoIconEl.classList.remove('flex');
        videoSpinnerEl.classList.add('hidden'); videoSpinnerEl.classList.remove('flex');
        videoReadyEl.classList.replace('hidden', 'flex');
        videoPickerBtn.classList.remove('border-white/10');
        videoPickerBtn.classList.add('border-primary/60');
        videoPickerBtn.title = `${filename} — click to clear`;
    };

    const clearVideoUpload = () => {
        uploadedVideoUrl = null;
        v2vMode = false;
        showVideoIcon();
        chooseModelForState();
        textarea.disabled = false;
    };

    videoPickerBtn.onclick = (e) => {
        e.stopPropagation();
        if (uploadedVideoUrl) {
            clearVideoUpload();
        } else {
            videoFileInput.click();
        }
    };

    videoFileInput.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const apiKey = getKieKey();
        const cfLogged = !!localStorage.getItem('cf_backend');
        if (!apiKey && !cfLogged) {
            AuthModal(() => videoFileInput.click());
            return;
        }

        showVideoSpinner();
        setVideoPct(0);
        uploadedVideoSeconds = await videoSeconds(file);
        uploadedVideoName = file.name;
        try {
            const url = await kie.uploadFile(file, { onProgress: setVideoPct });
            uploadedVideoUrl = url;
            showVideoReady(file.name);

            if (!v2vModels.length) {
                showVideoIcon();
                alert('Video-to-video is not available yet — no v2v models are in the registry.');
                return;
            }
            v2vMode = true;
            chooseModelForState();
            textarea.disabled = false;
        } catch (err) {
            console.error('[VideoStudio] Video upload failed:', err);
            showVideoIcon();
            alert(`Video upload failed: ${err.message}`);
        }
        videoFileInput.value = '';
    };

    topRow.appendChild(videoPickerBtn);

    const textarea = document.createElement('textarea');
    textarea.placeholder = 'Describe the video you want to create';
    textarea.className = 'flex-1 bg-transparent border-none text-white text-base md:text-xl placeholder:text-muted focus:outline-none resize-none pt-2.5 leading-relaxed min-h-[40px] max-h-[150px] md:max-h-[250px] overflow-y-auto custom-scrollbar';
    textarea.rows = 1;
    textarea.oninput = () => {
        textarea.style.height = 'auto';
        const maxHeight = window.innerWidth < 768 ? 150 : 250;
        textarea.style.height = Math.min(textarea.scrollHeight, maxHeight) + 'px';
    };

    topRow.appendChild(textarea);
    bar.appendChild(topRow);

    // --- Tabs: References / Start & End Frame ---
    const tabsRow = document.createElement('div');
    tabsRow.className = 'flex flex-wrap items-center gap-2 px-2';
    const makeTab = (id, text) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        b.textContent = text;
        tabsRow.appendChild(b);
        return b;
    };
    const refsTabBtn = makeTab('v-tab-refs', 'References');
    const framesTabBtn = makeTab('v-tab-frames', 'Start & End Frame');
    const framesNote = document.createElement('span');
    framesNote.className = 'text-[10px] text-muted';
    framesNote.textContent = "A reference video can't be added here: Kie.ai doesn't allow it together with start/end frames.";
    tabsRow.appendChild(framesNote);
    bar.insertBefore(tabsRow, topRow);

    // Labels for the references, in the order they were added
    const refChips = createRefChips(() => {
        if (videoTab !== 'refs') return [];
        const items = refPicker.getSelectedEntries().map((e, i) => ({ label: `@image${i + 1}`, thumb: e.thumbnail, kind: 'image' }));
        const board = mood?.getBoard();
        const own = items.length;
        (board?.images || []).slice(0, moodboardRoom(own)).forEach((im, i) => items.push({ label: `@image${own + i + 1}`, thumb: thumbUrl(im), kind: 'image', name: `Moodboard: ${board.name}` }));
        if (v2vMode && uploadedVideoUrl) items.push({ label: '@video1', kind: 'video', name: uploadedVideoName });
        return items;
    }, textarea);
    topRow.insertAdjacentElement('afterend', refChips.el);

    const paintTabs = () => {
        const on = 'seg-tab is-on';
        const off = 'seg-tab';
        refsTabBtn.className = videoTab === 'refs' ? on : off;
        framesTabBtn.className = videoTab === 'frames' ? on : off;
        framesNote.style.display = videoTab === 'frames' ? '' : 'none';
        framesGroup.style.display = videoTab === 'frames' ? 'flex' : 'none';
        refWrap.style.display = videoTab === 'refs' ? 'flex' : 'none';
        videoPickerBtn.style.display = videoTab === 'refs' ? '' : 'none';
    };

    const updatePlaceholder = () => {
        if (videoTab === 'frames') {
            textarea.placeholder = uploadedImageUrl
                ? 'Describe the motion (optional)'
                : 'Add a start frame (and an end frame if you like), then describe the motion';
        } else if (v2vMode) {
            textarea.placeholder = uploadedVideoUrl
                ? 'Describe what to do with your video'
                : 'Upload a video using the 🎥 button, then describe what you want';
        } else if (refImageUrls.length) {
            textarea.placeholder = `${refImageUrls.length} reference image${refImageUrls.length > 1 ? 's' : ''} — describe the video you want`;
        } else {
            textarea.placeholder = 'Describe the video you want to create';
        }
    };

    // Keep the chosen model if it fits what's uploaded, otherwise pick the first that does.
    // The Kie.ai model behind a menu entry (reference-image entries can point
    // to a different endpoint than their id).
    const kieIdOf = (id) => {
        const m = [...t2vModels, ...i2vModels, ...refModels, ...v2vModels].find(x => x.id === id);
        return m ? (m.kieModel || m.refs?.kieModel || m.id) : id;
    };
    // After a video is added, stay with the model family the user picked:
    // HappyWan stays HappyWan, Kling stays Kling. "Video as Reference" is
    // preferred: it has a set length, so its price is known up front (an
    // edit lets the model choose the length).
    const v2vMatchFor = (list, id) => {
        const kieId = kieIdOf(id);
        const family = kieId.split('/')[0];
        const same = list.filter(m => m.kieModel === kieId);
        const flash = kieId.includes('flash');
        const fam = list.filter(m => (m.kieModel || '').split('/')[0] === family)
            .sort((x, y) => Number(y.kieModel.includes('flash') === flash) - Number(x.kieModel.includes('flash') === flash));
        return same.find(m => m.task === 'reference') || same[0]
            || fam.find(m => m.task === 'reference' || m.task === 'kling') || fam[0] || null;
    };
    // Stays on the model you picked (or its matching version for what you've
    // uploaded). If there's no match, nothing is picked for you.
    const chooseModelForState = () => {
        const list = getCurrentModels();
        const m = !selectedModel ? null
            : list.find(x => x.id === selectedModel)
            || (v2vMode && v2vMatchFor(list, selectedModel))
            || list.find(x => kieIdOf(x.id) === kieIdOf(selectedModel))
            || null;
        selectedModel = m ? m.id : null;
        selectedModelName = m ? m.name : NO_MODEL;
        setLabel('v-model-btn-label', selectedModelName);
        updateControlsForModel(selectedModel);
        updatePlaceholder();
    };

    const setTab = (tab) => {
        if (videoTab === tab) return;
        videoTab = tab;
        picker.reset(); endPicker.reset(); refPicker.reset();
        uploadedImageUrl = null; endFrameUrl = null; refImageUrls = [];
        if (uploadedVideoUrl || v2vMode) { uploadedVideoUrl = null; v2vMode = false; showVideoIcon(); }
        imageMode = tab === 'frames';
        textarea.disabled = false;
        paintTabs();
        chooseModelForState();
    };
    refsTabBtn.onclick = (e) => { e.stopPropagation(); setTab('refs'); };
    framesTabBtn.onclick = (e) => { e.stopPropagation(); setTab('frames'); };
    paintTabs();

    // Extend mode banner (shown when extend model is active, not editable by user)
    const extendBanner = document.createElement('div');
    extendBanner.className = 'hidden items-center gap-2 px-4 py-2 mx-2 mt-2 bg-primary/10 border border-primary/20 rounded-xl text-xs text-primary';
    extendBanner.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
        <span>Extending previous Seedance 2.0 generation — add an optional prompt to guide the continuation</span>
    `;
    bar.appendChild(extendBanner);

    // Bottom Row: Controls
    const bottomRow = document.createElement('div');
    bottomRow.className = 'flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 px-2 pt-4 border-t border-white/5';

    const controlsLeft = document.createElement('div');
    controlsLeft.className = 'flex flex-wrap items-center gap-1.5 md:gap-2.5 relative pb-1 md:pb-0';

    const createControlBtn = (icon, label, id, tooltip) => {
        const btn = document.createElement('button');
        btn.id = id;
        btn.className = 'flex items-center gap-1.5 md:gap-2.5 px-3 md:px-4 py-2 md:py-2.5 bg-white/5 hover:bg-white/10 rounded-xl md:rounded-2xl transition-all border border-white/5 group whitespace-nowrap ctl-pill';
        if (tooltip) btn.setAttribute('data-tooltip', tooltip);
        btn.innerHTML = `
            ${icon}
            <span id="${id}-label" class="text-xs font-bold text-white group-hover:text-primary transition-colors">${label}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" class="opacity-20 group-hover:opacity-100 transition-opacity"><path d="M6 9l6 6 6-6"/></svg>
        `;
        return btn;
    };

    const modelBtn = createControlBtn(`
        <div class="w-5 h-5 bg-primary rounded-md flex items-center justify-center shadow-lg shadow-primary/20">
            <span class="text-[10px] font-black text-black">V</span>
        </div>
    `, selectedModelName, 'v-model-btn', 'Select AI video model');

    const arBtn = createControlBtn(`
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="opacity-60 text-secondary"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/></svg>
    `, selectedAr, 'v-ar-btn', 'Change aspect ratio');

    const durationBtn = createControlBtn(`
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="opacity-60 text-secondary"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
    `, `${selectedDuration}s`, 'v-duration-btn', 'Set video duration');

    const resolutionBtn = createControlBtn(`
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="opacity-60 text-secondary"><path d="M6 2L3 6v15a2 2 0 002 2h14a2 2 0 002-2V6l-3-4H6z"/></svg>
    `, selectedResolution || '720p', 'v-resolution-btn', 'Set output resolution');

    const qualityBtn = createControlBtn(`
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="opacity-60 text-secondary"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
    `, selectedQuality || 'basic', 'v-quality-btn', 'Set output quality');

    const modeBtn = createControlBtn(`
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="opacity-60 text-secondary"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
    `, selectedMode || 'normal', 'v-mode-btn');

    controlsLeft.appendChild(modelBtn);
    controlsLeft.appendChild(arBtn);
    controlsLeft.appendChild(durationBtn);
    controlsLeft.appendChild(resolutionBtn);
    controlsLeft.appendChild(qualityBtn);
    // Moodboard (optional): look-and-feel reference pictures and style notes.
    mood = createMoodboardControl({ id: 'v-moodboard-btn', onChange: () => chooseModelForState() });
    controlsLeft.appendChild(mood.el);
    
    // Advanced options toggle button
    const advancedBtn = createControlBtn(`
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="opacity-60 text-secondary"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 001.82-.33 1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-1.82.33A1.65 1.65 0 0019.4 9a1.65 1.65 0 00-1.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
    `, 'Advanced', 'v-advanced-btn', 'Show advanced options');
    controlsLeft.appendChild(advancedBtn);

    // Nothing chosen yet: a model's settings appear once you pick it.
    [arBtn, durationBtn, resolutionBtn, qualityBtn, modeBtn].forEach(b => { b.style.display = 'none'; });
    modelBtn.classList.add('needs-choice');

    const generateBtn = document.createElement('button');
    generateBtn.className = 'bg-primary text-black px-6 md:px-8 py-3 md:py-3.5 rounded-xl md:rounded-[1.5rem] font-black text-sm md:text-base hover:shadow-glow hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2.5 w-full sm:w-auto shadow-lg cta-generate';
    generateBtn.setAttribute('data-tooltip', 'Generate AI video from prompt');
    generateBtn.innerHTML = `Generate<span class="cta-arrow">↗</span>`;

    bottomRow.appendChild(controlsLeft);
    bottomRow.appendChild(generateBtn);
    bar.appendChild(bottomRow);

    // Cost of this generation (updates as settings change), balance, last real cost
    const costLine = createCostLine(() => {
        const m = getCurrentModel();
        if (!m) return { unknown: 'Cost: choose a model to see it' };
        const res = getCurrentResolutions(selectedModel).length ? selectedResolution : m.resolutionDefault;
        if (v2vMode) {
            if (!uploadedVideoUrl) return { unknown: 'Cost: upload your video to see it (it depends on the video\'s length)' };
            if (!uploadedVideoSeconds) return { unknown: "Cost: couldn't read your video's length, so it shows after it finishes" };
            return estimateVideo({ kieModel: m.kieModel, resolution: res, outSeconds: selectedDuration, inSeconds: uploadedVideoSeconds, task: m.task });
        }
        return estimateVideo({ kieModel: m.id, resolution: res, outSeconds: getCurrentDurations(selectedModel).length ? selectedDuration : null });
    });
    bar.appendChild(costLine.el);
    promptWrapper.appendChild(bar);
    container.appendChild(promptWrapper);

    // ==========================================
    // 3. DROPDOWNS
    // ==========================================
    const dropdown = document.createElement('div');
    dropdown.className = 'absolute bottom-[102%] left-2 z-50 transition-all opacity-0 pointer-events-none scale-95 origin-bottom-left glass rounded-3xl p-3 translate-y-2 w-[calc(100vw-3rem)] max-w-xs shadow-4xl border border-white/10 flex flex-col';

    const updateControlsForModel = (modelId) => {
        const model = getCurrentModels().find(m => m.id === modelId);
        modelBtn.classList.toggle('needs-choice', !modelId);
        if (!modelId) {
            [arBtn, durationBtn, resolutionBtn, qualityBtn, modeBtn].forEach(b => { b.style.display = 'none'; });
            selectedQuality = ''; selectedMode = '';
            if (videoTab === 'refs') refPicker.setMaxImages(50);
            endWrap.style.display = 'none';
            if (endFrameUrl) { endFrameUrl = null; endPicker.reset(); }
            extendBanner.classList.add('hidden'); extendBanner.classList.remove('flex');
            return;
        }

        // Aspect ratio
        const availableArs = getCurrentAspectRatios(modelId);
        if (availableArs.length > 0) {
            selectedAr = availableArs[0];
            setLabel('v-ar-btn-label', selectedAr);
            arBtn.style.display = 'flex';
        } else {
            arBtn.style.display = 'none';
        }

        // Duration
        const durations = getCurrentDurations(modelId);
        if (durations.length > 0) {
            // The model's usual length if it has one (e.g. Kling 4.5 starts at 5s, not 3s).
            const def = getCurrentModels().find(m => m.id === modelId)?.durationDefault;
            selectedDuration = durations.includes(def) ? def : durations[0];
            setLabel('v-duration-btn-label', `${selectedDuration}s`);
            durationBtn.style.display = 'flex';
        } else {
            durationBtn.style.display = 'none';
        }

        // Resolution
        const resolutions = getCurrentResolutions(modelId);
        if (resolutions.length > 0) {
            const preferred = getCurrentModels().find(m => m.id === modelId)?.resolutionDefault;
            selectedResolution = resolutions.includes(preferred) ? preferred : resolutions[0];
            setLabel('v-resolution-btn-label', selectedResolution);
            resolutionBtn.style.display = 'flex';
        } else {
            resolutionBtn.style.display = 'none';
        }

        // Quality
        const qualities = getQualitiesForModel(modelId);
        if (qualities.length > 0) {
            selectedQuality = model?.inputs?.quality?.default || qualities[0];
            setLabel('v-quality-btn-label', selectedQuality);
            qualityBtn.style.display = 'flex';
        } else {
            selectedQuality = '';
            qualityBtn.style.display = 'none';
        }

        // Mode
        const modes = getCurrentModes(modelId);
        if (modes.length > 0) {
            selectedMode = model?.inputs?.mode?.default || modes[0];
            setLabel('v-mode-btn-label', selectedMode);
            modeBtn.style.display = 'flex';
        } else {
            selectedMode = '';
            modeBtn.style.display = 'none';
        }

        // Reference-image limit and end-frame slot follow the chosen model
        if (videoTab === 'refs') refPicker.setMaxImages(model?.imageMax || model?.refs?.max || 50);
        const endOk = videoTab === 'frames' && !!model?.lastFrame;
        endWrap.style.display = endOk ? 'flex' : 'none';
        if (!endOk && endFrameUrl) { endFrameUrl = null; endPicker.reset(); }

        // Extend banner (extend model only)
        if (model?.requiresRequestId) {
            extendBanner.classList.remove('hidden');
            extendBanner.classList.add('flex');
        } else {
            extendBanner.classList.add('hidden');
            extendBanner.classList.remove('flex');
        }
    };

    const showDropdown = (type, anchorBtn) => {
        dropdown.innerHTML = '';
        dropdown.classList.remove('opacity-0', 'pointer-events-none');
        dropdown.classList.add('opacity-100', 'pointer-events-auto');

        if (type === 'model') {
            dropdown.classList.add('w-[calc(100vw-3rem)]', 'max-w-xs');
            dropdown.classList.remove('max-w-[240px]', 'max-w-[200px]');
            dropdown.innerHTML = `
                <div class="flex flex-col h-full max-h-[70vh]">
                    <div class="px-2 pb-3 mb-2 border-b border-white/5 shrink-0">
                        <div class="flex items-center gap-3 bg-white/5 rounded-xl px-4 py-2.5 border border-white/5 focus-within:border-primary/50 transition-colors">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" class="text-muted"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
                            <input type="text" id="v-model-search" placeholder="Search models..." class="bg-transparent border-none text-xs text-white focus:ring-0 w-full p-0">
                        </div>
                    </div>
                    <div class="text-[10px] font-bold text-secondary uppercase tracking-widest px-3 py-2 shrink-0">Video models</div>
                    <div id="v-model-list-container" class="flex flex-col gap-1.5 overflow-y-auto custom-scrollbar pr-1 pb-2"></div>
                </div>
            `;
            const list = dropdown.querySelector('#v-model-list-container');

            const makeModelItem = (m, isV2V = false) => {
                const item = document.createElement('div');
                item.className = `flex items-center justify-between p-3.5 hover:bg-white/5 rounded-2xl cursor-pointer transition-all border border-transparent hover:border-white/5 ${selectedModel === m.id ? 'bg-white/5 border-white/5' : ''}`;
                const iconColor = isV2V ? 'bg-orange-500/10 text-orange-400' : m.id.includes('kling') ? 'bg-blue-500/10 text-blue-400' : m.id.includes('veo') ? 'bg-purple-500/10 text-purple-400' : m.id.includes('sora') ? 'bg-rose-500/10 text-rose-400' : 'bg-primary/10 text-primary';
                item.innerHTML = `
                    <div class="flex items-center gap-3.5">
                         <div class="w-10 h-10 ${iconColor} border border-white/5 rounded-xl flex items-center justify-center font-black text-sm shadow-inner uppercase">${m.name.charAt(0)}</div>
                         <div class="flex flex-col gap-0.5">
                            <span class="text-xs font-bold text-white tracking-tight">${m.name}</span>
                            ${isV2V ? '<span class="text-[9px] text-orange-400/70">Upload a video to use</span>' : ''}
                         </div>
                    </div>
                    <div class="flex items-center gap-2">
                        ${modelPrice(m) != null ? `<span class="text-[10px] font-bold text-muted">${modelPrice(m)} cr</span>` : ''}
                        ${selectedModel === m.id ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff5a1f" stroke-width="4"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                    </div>
                `;
                item.onclick = (e) => {
                    e.stopPropagation();
                    if (isV2V) {
                        // Switch to v2v mode
                        v2vMode = true;
                        selectedModel = m.id;
                        selectedModelName = m.name;
                        setLabel('v-model-btn-label', selectedModelName);
                        updateControlsForModel(selectedModel);
                        updatePlaceholder();
                        textarea.disabled = false;
                    } else {
                        // Leaving v2v mode if was in it
                        if (v2vMode) {
                            v2vMode = false;
                            uploadedVideoUrl = null;
                            showVideoIcon();
                            textarea.disabled = false;
                        }
                        selectedModel = m.id;
                        selectedModelName = m.name;
                        setLabel('v-model-btn-label', selectedModelName);
                        updateControlsForModel(selectedModel);
                        updatePlaceholder();
                    }
                    closeDropdown();
                };
                return item;
            };

            const renderModels = (filter = '') => {
                list.innerHTML = '';
                const lf = filter.toLowerCase();

                // Regular generation models (always t2v or i2v, never v2v)
                const generationModels = videoTab === 'frames' ? i2vModels : (refImageUrls.length ? refModels : t2vModels);
                const filteredMain = sortByPriceDesc(generationModels)
                    .filter(m => m.name.toLowerCase().includes(lf) || m.id.toLowerCase().includes(lf));
                filteredMain.forEach(m => list.appendChild(makeModelItem(m, false)));

                // Video Tools section
                const filteredV2V = sortByPriceDesc(v2vModels).filter(m => m.name.toLowerCase().includes(lf) || m.id.toLowerCase().includes(lf));
                if (filteredV2V.length > 0 && videoTab === 'refs') {
                    const sectionLabel = document.createElement('div');
                    sectionLabel.className = 'text-[10px] font-bold text-orange-400/70 uppercase tracking-widest px-3 py-2 mt-1 border-t border-white/5';
                    sectionLabel.textContent = 'Video Tools';
                    list.appendChild(sectionLabel);
                    filteredV2V.forEach(m => list.appendChild(makeModelItem(m, true)));
                }
            };

            renderModels();
            const searchInput = dropdown.querySelector('#v-model-search');
            searchInput.onclick = (e) => e.stopPropagation();
            searchInput.oninput = (e) => renderModels(e.target.value);

        } else if (type === 'ar') {
            dropdown.classList.add('max-w-[240px]');
            dropdown.innerHTML = `<div class="text-[10px] font-bold text-muted uppercase tracking-widest px-3 py-2 border-b border-white/5 mb-2">Aspect Ratio</div>`;
            const list = document.createElement('div');
            list.className = 'flex flex-col gap-1';
            const availableArs = getCurrentAspectRatios(selectedModel);
            availableArs.forEach(r => {
                const item = document.createElement('div');
                item.className = 'flex items-center justify-between p-3.5 hover:bg-white/5 rounded-2xl cursor-pointer transition-all group';
                item.innerHTML = `
                    <div class="flex items-center gap-4">
                        <div class="w-6 h-6 border-2 border-white/20 rounded-md shadow-inner flex items-center justify-center group-hover:border-primary/50 transition-colors">
                             <div class="w-3 h-3 bg-white/10 rounded-sm"></div>
                        </div>
                        <span class="text-xs font-bold text-white opacity-80 group-hover:opacity-100 transition-opacity">${r}</span>
                    </div>
                     ${selectedAr === r ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff5a1f" stroke-width="4"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                `;
                item.onclick = (e) => {
                    e.stopPropagation();
                    selectedAr = r;
                    setLabel('v-ar-btn-label', r);
                    closeDropdown();
                };
                list.appendChild(item);
            });
            dropdown.appendChild(list);

        } else if (type === 'duration') {
            dropdown.classList.add('max-w-[200px]');
            dropdown.innerHTML = `<div class="text-[10px] font-bold text-secondary uppercase tracking-widest px-3 py-2 border-b border-white/5 mb-2">Duration</div>`;
            const list = document.createElement('div');
            list.className = 'flex flex-col gap-1';
            const durations = getCurrentDurations(selectedModel);
            durations.forEach(d => {
                const item = document.createElement('div');
                item.className = 'flex items-center justify-between p-3.5 hover:bg-white/5 rounded-2xl cursor-pointer transition-all group';
                item.innerHTML = `
                    <span class="text-xs font-bold text-white opacity-80 group-hover:opacity-100">${d}s</span>
                     ${selectedDuration === d ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff5a1f" stroke-width="4"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                `;
                item.onclick = (e) => {
                    e.stopPropagation();
                    selectedDuration = d;
                    setLabel('v-duration-btn-label', `${d}s`);
                    closeDropdown();
                };
                list.appendChild(item);
            });
            dropdown.appendChild(list);

        } else if (type === 'quality') {
            dropdown.classList.add('max-w-[200px]');
            dropdown.innerHTML = `<div class="text-[10px] font-bold text-secondary uppercase tracking-widest px-3 py-2 border-b border-white/5 mb-2">Quality</div>`;
            const list = document.createElement('div');
            list.className = 'flex flex-col gap-1';
            getQualitiesForModel(selectedModel).forEach(q => {
                const item = document.createElement('div');
                item.className = 'flex items-center justify-between p-3.5 hover:bg-white/5 rounded-2xl cursor-pointer transition-all group';
                item.innerHTML = `
                    <span class="text-xs font-bold text-white opacity-80 group-hover:opacity-100 capitalize">${q}</span>
                    ${selectedQuality === q ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff5a1f" stroke-width="4"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                `;
                item.onclick = (e) => {
                    e.stopPropagation();
                    selectedQuality = q;
                    setLabel('v-quality-btn-label', q);
                    closeDropdown();
                };
                list.appendChild(item);
            });
            dropdown.appendChild(list);

        } else if (type === 'resolution') {
            dropdown.classList.add('max-w-[200px]');
            dropdown.innerHTML = `<div class="text-[10px] font-bold text-secondary uppercase tracking-widest px-3 py-2 border-b border-white/5 mb-2">Resolution</div>`;
            const list = document.createElement('div');
            list.className = 'flex flex-col gap-1';
            const resolutions = getCurrentResolutions(selectedModel);
            resolutions.forEach(r => {
                const item = document.createElement('div');
                item.className = 'flex items-center justify-between p-3.5 hover:bg-white/5 rounded-2xl cursor-pointer transition-all group';
                item.innerHTML = `
                    <span class="text-xs font-bold text-white opacity-80 group-hover:opacity-100">${r}</span>
                     ${selectedResolution === r ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff5a1f" stroke-width="4"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                `;
                item.onclick = (e) => {
                    e.stopPropagation();
                    selectedResolution = r;
                    setLabel('v-resolution-btn-label', r);
                    closeDropdown();
                };
                list.appendChild(item);
            });
            dropdown.appendChild(list);

        } else if (type === 'mode') {
            dropdown.classList.add('max-w-[200px]');
            dropdown.innerHTML = `<div class="text-[10px] font-bold text-secondary uppercase tracking-widest px-3 py-2 border-b border-white/5 mb-2">Mode</div>`;
            const list = document.createElement('div');
            list.className = 'flex flex-col gap-1';
            getCurrentModes(selectedModel).forEach(m => {
                const item = document.createElement('div');
                item.className = 'flex items-center justify-between p-3.5 hover:bg-white/5 rounded-2xl cursor-pointer transition-all group';
                item.innerHTML = `
                    <span class="text-xs font-bold text-white opacity-80 group-hover:opacity-100 capitalize">${m}</span>
                    ${selectedMode === m ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff5a1f" stroke-width="4"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                `;
                item.onclick = (e) => {
                    e.stopPropagation();
                    selectedMode = m;
                    setLabel('v-mode-btn-label', m);
                    closeDropdown();
                };
                list.appendChild(item);
            });
            dropdown.appendChild(list);
        }

        // Position dropdown
        const btnRect = anchorBtn.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        if (window.innerWidth < 768) {
            dropdown.style.left = '50%';
            dropdown.style.transform = 'translateX(-50%) translate(0, 8px)';
        } else {
            dropdown.style.left = `${btnRect.left - containerRect.left}px`;
            dropdown.style.transform = 'translate(0, 8px)';
        }
        dropdown.style.bottom = `${containerRect.bottom - btnRect.top + 8}px`;
    };

    const closeDropdown = () => {
        dropdown.classList.add('opacity-0', 'pointer-events-none');
        dropdown.classList.remove('opacity-100', 'pointer-events-auto');
        dropdownOpen = null;
    };

    const toggleDropdown = (type, btn) => (e) => {
        e.stopPropagation();
        if (dropdownOpen === type) closeDropdown();
        else { dropdownOpen = type; showDropdown(type, btn); }
    };

    modelBtn.onclick = toggleDropdown('model', modelBtn);
    arBtn.onclick = toggleDropdown('ar', arBtn);
    durationBtn.onclick = toggleDropdown('duration', durationBtn);
    resolutionBtn.onclick = toggleDropdown('resolution', resolutionBtn);
    qualityBtn.onclick = toggleDropdown('quality', qualityBtn);
    modeBtn.onclick = toggleDropdown('mode', modeBtn);

    window.addEventListener('click', closeDropdown);
    container.appendChild(dropdown);

    // ==========================================
    // 4. CANVAS AREA + HISTORY
    // ==========================================
    const generationHistory = [];

    const historySidebar = document.createElement('div');
    historySidebar.className = 'fixed right-0 top-0 h-full w-20 md:w-24 bg-black/60 backdrop-blur-xl border-l border-white/5 z-50 flex flex-col items-center py-4 gap-3 overflow-y-auto transition-all duration-500 translate-x-full opacity-0';
    historySidebar.id = 'video-history-sidebar';

    const historyLabel = document.createElement('div');
    historyLabel.className = 'text-[9px] font-bold text-muted uppercase tracking-widest mb-2';
    historyLabel.textContent = 'History';
    historySidebar.appendChild(historyLabel);

    const historyList = document.createElement('div');
    historyList.className = 'flex flex-col gap-2 w-full px-2';
    historySidebar.appendChild(historyList);
    container.appendChild(historySidebar);

    // Main canvas
    const canvas = document.createElement('div');
    canvas.className = 'absolute inset-0 flex flex-col items-center justify-center p-4 min-[800px]:p-16 z-10 opacity-0 pointer-events-none transition-all duration-1000 translate-y-10 scale-95';

    const videoContainer = document.createElement('div');
    videoContainer.className = 'relative group';

    const resultVideo = document.createElement('video');
    resultVideo.className = 'max-h-[60vh] max-w-[80vw] rounded-3xl shadow-3xl border border-white/10 interactive-glow object-contain';
    resultVideo.controls = true;
    resultVideo.loop = true;
    resultVideo.autoplay = true;
    resultVideo.muted = true;
    resultVideo.playsInline = true;
    videoContainer.appendChild(resultVideo);

    // Canvas Controls
    const canvasControls = document.createElement('div');
    canvasControls.className = 'mt-6 flex gap-3 opacity-0 transition-opacity delay-500 duration-500 justify-center';

    const regenerateBtn = document.createElement('button');
    regenerateBtn.className = 'bg-white/10 hover:bg-white/20 px-6 py-2.5 rounded-2xl text-xs font-bold transition-all border border-white/5 backdrop-blur-lg text-white cta-generate';
    regenerateBtn.textContent = '↻ Regenerate';

    const downloadBtn = document.createElement('button');
    downloadBtn.className = 'bg-primary text-black px-6 py-2.5 rounded-2xl text-xs font-bold transition-all shadow-glow active:scale-95';
    downloadBtn.textContent = '↓ Download';

    const extendBtn = document.createElement('button');
    extendBtn.className = 'hidden bg-white/10 hover:bg-white/20 px-6 py-2.5 rounded-2xl text-xs font-bold transition-all border border-primary/30 text-primary backdrop-blur-lg';
    extendBtn.textContent = '↗ Extend';
    extendBtn.title = 'Extend this video using Seedance 2.0 Extend';

    const newPromptBtn = document.createElement('button');
    newPromptBtn.className = 'bg-white/10 hover:bg-white/20 px-6 py-2.5 rounded-2xl text-xs font-bold transition-all border border-white/5 backdrop-blur-lg text-white';
    newPromptBtn.textContent = '+ New';

    canvasControls.appendChild(regenerateBtn);
    canvasControls.appendChild(extendBtn);
    canvasControls.appendChild(downloadBtn);
    canvasControls.appendChild(newPromptBtn);

    canvas.appendChild(videoContainer);
    canvas.appendChild(canvasControls);
    canvas.appendChild(costLine.badge);
    container.appendChild(canvas);

    // --- Helper: Show video in canvas ---
    const showVideoInCanvas = (videoUrl, genModel) => {
        hero.classList.add('hidden');
        promptWrapper.classList.add('hidden');

        // Show extend button only for seedance-v2.0-t2v and i2v (not extend itself)
        const isSeedance2 = genModel && (genModel === 'seedance-v2.0-t2v' || genModel === 'seedance-v2.0-i2v');
        extendBtn.classList.toggle('hidden', !isSeedance2);

        resultVideo.src = videoUrl;
        resultVideo.onloadeddata = () => {
            canvas.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-10', 'scale-95');
            canvas.classList.add('opacity-100', 'translate-y-0', 'scale-100');
            canvasControls.classList.remove('opacity-0');
            canvasControls.classList.add('opacity-100');
        };
    };

    // --- Helper: Add to history ---
    const addToHistory = (entry) => {
        generationHistory.unshift(entry);
        localStorage.setItem('video_history', JSON.stringify(generationHistory.slice(0, 30)));
        historySidebar.classList.remove('translate-x-full', 'opacity-0');
        historySidebar.classList.add('translate-x-0', 'opacity-100');
        renderHistory();
    };

    const renderHistory = () => {
        historyList.innerHTML = '';
        generationHistory.forEach((entry, idx) => {
            const thumb = document.createElement('div');
            thumb.className = `relative group/thumb cursor-pointer rounded-xl overflow-hidden border-2 transition-all duration-300 ${idx === 0 ? 'border-primary shadow-glow' : 'border-white/10 hover:border-white/30'}`;

            thumb.innerHTML = `
                <video src="${entry.url}" preload="metadata" muted class="w-full aspect-square object-cover"></video>
                <div class="absolute inset-0 bg-black/60 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center gap-1">
                    <button class="hist-download p-1.5 bg-primary rounded-lg text-black hover:scale-110 transition-transform" title="Download">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                    </button>
                </div>
            `;

            thumb.onclick = (e) => {
                if (e.target.closest('.hist-download')) {
                    downloadFile(entry.url, `video-${entry.id || idx}.mp4`);
                    return;
                }
                // Restore extend context when viewing a seedance-v2.0 generation
                if (entry.model === 'seedance-v2.0-t2v' || entry.model === 'seedance-v2.0-i2v') {
                    lastGenerationId = entry.id;
                    lastGenerationModel = entry.model;
                } else {
                    lastGenerationId = null;
                    lastGenerationModel = null;
                }
                showVideoInCanvas(entry.url, entry.model);
                historyList.querySelectorAll('div').forEach(t => {
                    t.classList.remove('border-primary', 'shadow-glow');
                    t.classList.add('border-white/10');
                });
                thumb.classList.remove('border-white/10');
                thumb.classList.add('border-primary', 'shadow-glow');
            };

            historyList.appendChild(thumb);
        });
    };

    // --- Helper: Download file ---
    const downloadFile = async (url, filename) => {
        try {
            // Falls back to this site's media proxy if the result host is blocked.
            const response = await fetchMedia(url);
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
        } catch (err) {
            // Fallback: let this site's media proxy serve the file as a download
            window.open(proxiedMediaUrl(url, filename), '_blank');
        }
    };

    // --- Load history from localStorage ---
    try {
        const saved = JSON.parse(localStorage.getItem('video_history') || '[]');
        if (saved.length > 0) {
            saved.forEach(e => generationHistory.push(e));
            historySidebar.classList.remove('translate-x-full', 'opacity-0');
            historySidebar.classList.add('translate-x-0', 'opacity-100');
            renderHistory();
        }
    } catch (e) { /* ignore */ }

    // --- Resume any pending video generations from a previous session ---
    (async () => {
        const pending = getPendingJobs('video');
        if (!pending.length) return;

        const apiKey = getKieKey();
        const cfLogged = !!localStorage.getItem('cf_backend');
        if (!apiKey && !localStorage.getItem('cf_backend')) return; // can't poll without key; jobs remain for next time

        const banner = document.createElement('div');
        banner.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-[200] bg-[#111] border border-white/10 text-white text-sm px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3';
        banner.innerHTML = `<span class="animate-spin text-primary">◌</span> <span class="banner-text">Resuming ${pending.length} pending generation${pending.length > 1 ? 's' : ''}…</span>`;
        document.body.appendChild(banner);

        let remaining = pending.length;
        pending.forEach(async (job) => {
            const elapsedAttempts = Math.floor((Date.now() - job.submittedAt) / job.interval);
            const attemptsLeft = Math.max(1, job.maxAttempts - elapsedAttempts);
            try {
                const result = await kie.pollForResult(job.requestId, apiKey, attemptsLeft, job.interval);
                const url = result.outputs?.[0] || result.url || result.output?.url;
                if (url) {
                    addToHistory({ id: job.requestId, url, ...job.historyMeta, timestamp: new Date().toISOString() });
                }
            } catch (e) {
                console.warn('[VideoStudio] Pending job failed on resume:', job.requestId, e.message);
            } finally {
                removePendingJob(job.requestId);
                remaining--;
                if (remaining === 0) banner.remove();
                else banner.querySelector('.banner-text').textContent = `Resuming ${remaining} pending generation${remaining > 1 ? 's' : ''}…`;
            }
        });
    })();

    // --- Button Handlers ---
    downloadBtn.onclick = () => {
        const current = resultVideo.src;
        if (current) {
            const entry = generationHistory.find(e => e.url === current);
            downloadFile(current, `video-${entry?.id || 'clip'}.mp4`);
        }
    };

    regenerateBtn.onclick = () => generateBtn.click();

    const resetToPromptBar = () => {
        canvas.classList.add('opacity-0', 'pointer-events-none', 'translate-y-10', 'scale-95');
        canvas.classList.remove('opacity-100', 'translate-y-0', 'scale-100');
        canvasControls.classList.add('opacity-0');
        canvasControls.classList.remove('opacity-100');
        hero.classList.remove('hidden', 'opacity-0', 'scale-95', '-translate-y-10', 'pointer-events-none');
        promptWrapper.classList.remove('hidden', 'opacity-40');
    };

    newPromptBtn.onclick = () => {
        resetToPromptBar();
        textarea.value = '';
        picker.reset(); endPicker.reset(); refPicker.reset();
        uploadedImageUrl = null; endFrameUrl = null; refImageUrls = [];
        imageMode = videoTab === 'frames';
        uploadedVideoUrl = null;
        v2vMode = false;
        showVideoIcon();
        chooseModelForState();
        textarea.disabled = false;
        textarea.focus();
    };

    extendBtn.onclick = () => {
        if (!lastGenerationId) return;
        resetToPromptBar();
        textarea.value = '';
        setTab('refs');
        picker.reset();
        uploadedImageUrl = null;
        imageMode = false;
        selectedModel = 'seedance-v2.0-extend';
        selectedModelName = 'Seedance 2.0 Extend';
        setLabel('v-model-btn-label', selectedModelName);
        updateControlsForModel(selectedModel);
        textarea.placeholder = 'Optional: describe how to continue the video...';
        textarea.focus();
    };

    // ==========================================
    // 5. GENERATION LOGIC
    // ==========================================
    generateBtn.onclick = async () => {
        const typed = textarea.value.trim();
        const model = getCurrentModel();
        if (!selectedModel || !model) { askForModel(modelBtn); return; }
        // @image1 / @video1 labels: check they exist, then reword for this model
        const refImageCount = videoTab === 'refs' ? refPicker.getSelectedUrls().length : 0;
        const refVideoCount = videoTab === 'refs' && v2vMode && uploadedVideoUrl ? 1 : 0;
        const board = mood.getBoard();
        const boardCount = moodboardRoom(refImageCount);
        const labelProblem = checkRefLabels(typed, refImageCount + boardCount, refVideoCount);
        if (labelProblem) { alert(labelProblem); return; }
        const addon = moodboardPrompt(board, refImageCount + 1, boardCount);
        const prompt = translateRefLabels([typed, addon].filter(Boolean).join('\n\n'), v2vMode ? model?.kieModel : (model?.refs?.kieModel || model?.id));
        // Moodboard pictures are uploaded to Kie.ai (again, if their last upload expired) when needed.
        let boardUrls = null;
        const getBoardUrls = async () => {
            if (boardUrls) return boardUrls;
            boardUrls = boardCount ? await boardImageUrls(board.id, boardCount, (t) => { generateBtn.innerHTML = `<span class="animate-spin inline-block mr-2 text-black">◌</span> ${t}`; }) : [];
            if (boardCount) generateBtn.innerHTML = `<span class="animate-spin inline-block mr-2 text-black">◌</span> Generating...`;
            return boardUrls;
        };
        const isExtendMode = model?.requiresRequestId;

        if (v2vMode) {
            if (!uploadedVideoUrl) {
                alert('Please upload a video first.');
                return;
            }
            if (model?.promptRequired && !prompt) {
                alert('Please describe the video you want.');
                return;
            }
        } else if (isExtendMode) {
            if (!lastGenerationId) {
                alert('No Seedance 2.0 generation found to extend. Generate a video first.');
                return;
            }
        } else if (imageMode) {
            if (!uploadedImageUrl) {
                alert('Please upload a start frame image first.');
                return;
            }
        } else {
            if (!prompt) {
                alert('Please enter a prompt to generate a video.');
                return;
            }
        }

        const apiKey = getKieKey();
        const cfLogged = !!localStorage.getItem('cf_backend');
        if (!apiKey && !cfLogged) {
            AuthModal(() => generateBtn.click());
            return;
        }

        hero.classList.add('opacity-0', 'scale-95', '-translate-y-10', 'pointer-events-none');
        generateBtn.disabled = true;
        generateBtn.innerHTML = `<span class="animate-spin inline-block mr-2 text-black">◌</span> Generating...`;

        let hadError = false;
        let capturedRequestId = null;
        const historyMeta = { prompt, model: selectedModel, aspect_ratio: selectedAr, duration: selectedDuration };

        const onRequestId = (rid) => {
            capturedRequestId = rid;
            savePendingJob({ requestId: rid, studioType: 'video', historyMeta, maxAttempts: 900, interval: 2000, submittedAt: Date.now() });
        };

        try {
            if (v2vMode) {
                const v2vParams = { model: selectedModel, video_url: uploadedVideoUrl, prompt, onRequestId, image_urls: [...refPicker.getSelectedUrls(), ...await getBoardUrls()] };
                if (getCurrentAspectRatios(selectedModel).length > 0) v2vParams.aspect_ratio = selectedAr;
                if (getCurrentDurations(selectedModel).length > 0) v2vParams.duration = selectedDuration;
                if (getCurrentResolutions(selectedModel).length > 0) v2vParams.resolution = selectedResolution;
                const res = await kie.processV2V(v2vParams);
                console.log('[VideoStudio] V2V response:', res);
                if (res && res.url) {
                    if (capturedRequestId) removePendingJob(capturedRequestId);
                    const genId = res.id || capturedRequestId || Date.now().toString();
                    lastGenerationId = null;
                    lastGenerationModel = null;
                    addToHistory({ id: genId, url: res.url, prompt, model: selectedModel, timestamp: new Date().toISOString() });
                    showVideoInCanvas(res.url, selectedModel);
                    costLine.setUsed(creditsUsed(res));
                } else {
                    throw new Error('No video URL returned by API');
                }
                generateBtn.disabled = false;
                generateBtn.innerHTML = `Generate<span class="cta-arrow">↗</span>`;
                return;
            }

            if (imageMode) {
                const i2vParams = {
                    model: selectedModel,
                    image_url: uploadedImageUrl,
                    onRequestId,
                };
                if (prompt) i2vParams.prompt = prompt;
                i2vParams.aspect_ratio = selectedAr;
                const durations = getCurrentDurations(selectedModel);
                if (durations.length > 0) i2vParams.duration = selectedDuration;
                const resolutions = getCurrentResolutions(selectedModel);
                if (resolutions.length > 0) i2vParams.resolution = selectedResolution;
                if (selectedQuality) i2vParams.quality = selectedQuality;
                if (selectedMode) i2vParams.mode = selectedMode;
                if (endFrameUrl && model?.lastFrame) i2vParams.last_frame_url = endFrameUrl;

                const res = await kie.generateI2V(i2vParams);
                console.log('[VideoStudio] I2V response:', res);

                if (res && res.url) {
                    if (capturedRequestId) removePendingJob(capturedRequestId);
                    const genId = res.id || capturedRequestId || Date.now().toString();
                    if (selectedModel === 'seedance-v2.0-i2v') {
                        lastGenerationId = genId;
                        lastGenerationModel = selectedModel;
                    } else {
                        lastGenerationId = null;
                        lastGenerationModel = null;
                    }
                    addToHistory({ id: genId, url: res.url, prompt, model: selectedModel, aspect_ratio: selectedAr, duration: selectedDuration, timestamp: new Date().toISOString() });
                    showVideoInCanvas(res.url, selectedModel);
                    costLine.setUsed(creditsUsed(res));
                } else {
                    throw new Error('No video URL returned by API');
                }
                generateBtn.disabled = false;
                generateBtn.innerHTML = `Generate<span class="cta-arrow">↗</span>`;
                return;
            }

            const params = { model: selectedModel, onRequestId };

            if (prompt) params.prompt = prompt;

            // Extend mode: pass stored request_id, skip aspect_ratio
            if (isExtendMode) {
                params.request_id = lastGenerationId;
            } else {
                params.aspect_ratio = selectedAr;
            }

            const durations = getCurrentDurations(selectedModel);
            if (durations.length > 0) params.duration = selectedDuration;

            const resolutions = getCurrentResolutions(selectedModel);
            if (resolutions.length > 0) params.resolution = selectedResolution;

            if (selectedQuality) params.quality = selectedQuality;
            if (selectedMode) params.mode = selectedMode;

            const refs = videoTab === 'refs' ? [...refPicker.getSelectedUrls(), ...await getBoardUrls()] : [];
            if (refs.length && !model?.refs) {
                throw new Error(`${selectedModelName} can't use reference images — pick another model`);
            }
            const res = refs.length && model?.refs
                ? await kie.generateRefVideo({ ...params, image_urls: refs })
                : await kie.generateVideo(params);

            console.log('[VideoStudio] Full response:', res);

            if (res && res.url) {
                if (capturedRequestId) removePendingJob(capturedRequestId);
                const genId = res.id || capturedRequestId || Date.now().toString();
                // Store request_id for seedance-v2.0 models (enables Extend button)
                if (selectedModel === 'seedance-v2.0-t2v' || selectedModel === 'seedance-v2.0-i2v') {
                    lastGenerationId = genId;
                    lastGenerationModel = selectedModel;
                } else {
                    lastGenerationId = null;
                    lastGenerationModel = null;
                }

                addToHistory({
                    id: genId,
                    url: res.url,
                    prompt,
                    model: selectedModel,
                    aspect_ratio: selectedAr,
                    duration: selectedDuration,
                    timestamp: new Date().toISOString()
                });
                showVideoInCanvas(res.url, selectedModel);
                    costLine.setUsed(creditsUsed(res));
            } else {
                console.error('[VideoStudio] No video URL in response:', res);
                throw new Error('No video URL returned by API');
            }
        } catch (e) {
            hadError = true;
            if (capturedRequestId) removePendingJob(capturedRequestId);
            console.error(e);
            // Restore hero so the page doesn't look broken after a failed generation
            hero.classList.remove('opacity-0', 'scale-95', '-translate-y-10', 'pointer-events-none');
            generateBtn.innerHTML = `Error — see message`;
            refreshBalance();
            // Show the whole message (the button only has room for a few words).
            setTimeout(() => alert(e.message), 50);
            setTimeout(() => {
                generateBtn.innerHTML = `Generate<span class="cta-arrow">↗</span>`;
            }, 4000);
        } finally {
            generateBtn.disabled = false;
            // Only reset the label on success; the catch timeout handles the error case
            if (!hadError) generateBtn.innerHTML = `Generate<span class="cta-arrow">↗</span>`;
        }
    };

    // Opened from the Library with "Use this prompt"
    const prefill = takePrefill('video');
    if (prefill) {
        textarea.value = prefill.prompt;
        const all = [...t2vModels, ...refModels, ...v2vModels];
        const hit = all.find(x => x.id === prefill.model) || all.find(x => kieIdOf(x.id) === prefill.model || x.imageModel === prefill.model);
        if (hit) { selectedModel = hit.id; chooseModelForState(); }
    }

    return container;
}
