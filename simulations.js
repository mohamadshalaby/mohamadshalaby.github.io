const tabList = document.querySelector('.sim-tabs');
const tabs = [...tabList.querySelectorAll('[role="tab"]')];
const template = document.getElementById('sync-template');

function clock(seconds) {
    const ticks = Math.round(seconds * 100);
    const remainder = ((ticks % 6000) / 100).toFixed(2).padStart(5, '0');
    return Math.floor(ticks / 6000) + ':' + remainder;
}

// Each model has two views of the same time steps. Keep independent controls
// available by default, and only request metadata when the reader opts in.
function setupPair(panel) {
    const videos = [...panel.querySelectorAll('video')];
    const [primary, secondary] = videos;
    const bar = template.content.firstElementChild.cloneNode(true);
    const enabled = bar.querySelector('input[type="checkbox"]');
    const controls = bar.querySelector('.pair-controls');
    const play = controls.querySelector('button');
    const slider = controls.querySelector('input');
    const time = controls.querySelector('.pair-time');
    const message = bar.querySelector('.sync-message');
    let playing = false;
    let waiting = false;
    let startAt = 0;
    let duration = 0;

    panel.querySelector('.video-container2').before(bar);

    function pause() {
        playing = waiting = false;
        secondary.playbackRate = 1;
        play.textContent = 'Play both';
        for (const video of videos) {
            if (!video.paused) video.pause();
        }
    }

    function updateTime() {
        slider.value = primary.currentTime;
        slider.setAttribute('aria-valuetext', clock(primary.currentTime) + ' of ' + clock(duration));
        time.textContent = clock(primary.currentTime) + ' / ' + clock(duration);
    }

    function seek(seconds) {
        for (const video of videos) video.currentTime = seconds;
        updateTime();
    }

    function ready() {
        if (!enabled.checked || !videos.every(v => Number.isFinite(v.duration))) return;
        // Limit seeks to the interval covered by both views.
        duration = Math.min(primary.duration, secondary.duration);
        slider.max = duration;
        slider.disabled = play.disabled = false;
        message.textContent = '';
        seek(Math.min(startAt, duration));
    }

    function setSync() {
        pause();
        controls.hidden = !enabled.checked;
        message.textContent = '';
        for (const video of videos) video.controls = !enabled.checked;
        if (!enabled.checked) return;
        startAt = primary.currentTime || secondary.currentTime;
        play.disabled = slider.disabled = true;
        message.textContent = 'Loading both videos…';
        for (const video of videos) {
            video.playbackRate = 1;
            if (!video.readyState) {
                video.preload = 'metadata';
                video.load();
            }
        }
        ready();
    }

    // When one view runs out of data, hold the other until both can go on.
    function hold() {
        if (!playing || waiting || videos.every(video => video.readyState > 2)) return;
        waiting = true;
        for (const video of videos) video.pause();
    }

    function resume() {
        if (!waiting || !videos.every(video => video.readyState > 2)) return;
        waiting = false;
        for (const video of videos) video.play().catch(() => {});
    }

    // Close small gaps by playing slightly faster or slower. A jump would
    // freeze the picture while the browser decodes up to the new position.
    function follow() {
        const gap = primary.currentTime - secondary.currentTime;
        if (Math.abs(gap) > 1) secondary.currentTime = primary.currentTime;
        else secondary.playbackRate = Math.abs(gap) < 0.03 ? 1 : Math.min(2, Math.max(0.5, 1 + gap));
    }

    function onError() {
        if (!enabled.checked) return;
        enabled.checked = false;
        setSync();
        message.textContent = 'Could not sync the videos. Use the individual players to try again.';
    }

    enabled.addEventListener('change', setSync);
    slider.addEventListener('input', () => seek(slider.valueAsNumber));
    play.addEventListener('click', async () => {
        if (playing) return pause();
        if (primary.ended || secondary.ended || primary.currentTime >= duration) seek(0);
        playing = true;
        play.textContent = 'Pause both';
        try {
            await Promise.all(videos.map(video => video.play()));
        } catch (error) {
            // Switching tabs or pausing can cancel a pending play request.
            if (playing && error.name !== 'AbortError') onError();
        }
    });

    for (const video of videos) {
        video.addEventListener('loadedmetadata', ready);
        video.addEventListener('error', onError);
        video.querySelector('source').addEventListener('error', onError);
        video.addEventListener('ended', () => {
            if (!enabled.checked || !playing) return;
            pause();
            seek(duration);
        });
        video.addEventListener('pause', () => {
            if (enabled.checked && playing && !waiting && video.paused && !video.ended) pause();
        });
        video.addEventListener('waiting', hold);
        video.addEventListener('canplay', resume);
    }
    primary.addEventListener('timeupdate', () => {
        if (!enabled.checked || slider.disabled) return;
        updateTime();
        if (playing && !waiting && !primary.seeking && !secondary.seeking) follow();
    });
    return pause;
}

const models = tabs.map(tab => {
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    return { tab, panel, pause: setupPair(panel) };
});

function selectTab(selected) {
    for (const { tab, panel, pause } of models) {
        const active = selected === tab;
        if (!active) pause();
        tab.setAttribute('aria-selected', active);
        tab.tabIndex = active ? 0 : -1;
        panel.hidden = !active;
    }
}

tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
        const positions = {
            ArrowLeft: (index + tabs.length - 1) % tabs.length,
            ArrowRight: (index + 1) % tabs.length,
            Home: 0,
            End: tabs.length - 1
        };
        const next = tabs[positions[event.key]];
        if (!next) return;
        event.preventDefault();
        selectTab(next);
        next.focus();
    });
});

tabList.hidden = false;
selectTab(models.find(model => model.panel.id === location.hash.slice(1))?.tab || tabs[0]);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) models.forEach(model => model.pause());
});
