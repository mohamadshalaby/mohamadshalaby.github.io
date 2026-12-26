const template = document.getElementById('sync-template');

function clock(seconds) {
    const ticks = Math.round(seconds * 100);
    const remainder = ((ticks % 6000) / 100).toFixed(2).padStart(5, '0');
    return Math.floor(ticks / 6000) + ':' + remainder;
}

// Each run has two views of the same time steps and its own playback state.
function setupPair(panel) {
    const videos = [...panel.querySelectorAll('video')];
    const [primary, secondary] = videos;
    const head = panel.querySelector('.sim-head');
    head.append(template.content.cloneNode(true));
    const play = head.querySelector('.pair-play');
    const controls = head.querySelector('.pair-controls');
    const slider = controls.querySelector('input');
    const unlinkButton = controls.querySelector('button');
    const time = controls.querySelector('.pair-time');
    const message = head.querySelector('.sync-message');
    const failure = head.querySelector('.pair-error');
    const model = head.querySelector('h3').textContent;
    let playing = false;
    let waiting = false;
    let startAt = 0;
    let duration = 0;

    slider.setAttribute('aria-label', 'Seek both videos for ' + model);
    unlinkButton.setAttribute('aria-label', 'Unlink videos for ' + model);

    function setPlaying(active) {
        playing = active;
        play.textContent = active ? 'Pause both' : 'Play both';
        play.setAttribute('aria-label', play.textContent + ' videos for ' + model);
    }
    setPlaying(false);

    function pause() {
        setPlaying(false);
        waiting = false;
        message.textContent = '';
        for (const video of videos) video.pause();
        if (!controls.hidden) secondary.playbackRate = 1;
    }

    function unlink() {
        pause();
        controls.hidden = true;
        for (const video of videos) video.controls = true;
    }

    function onError() {
        if (controls.hidden) return;
        unlink();
        failure.textContent = 'Could not sync the videos. Use the individual players to try again.';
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

    async function playBoth() {
        try {
            await Promise.all(videos.map(video => video.play()));
        } catch (error) {
            // Pausing or buffering can interrupt a pending play request.
            if (playing && error.name !== 'AbortError') onError();
        }
    }

    function ready() {
        if (controls.hidden || !slider.disabled || !videos.every(v => Number.isFinite(v.duration))) return;
        duration = Math.min(primary.duration, secondary.duration);
        slider.max = duration;
        slider.disabled = false;
        message.textContent = '';
        seek(startAt >= duration ? 0 : startAt);
        if (playing) playBoth();
    }

    function link() {
        // Continue from the furthest view when switching from individual playback.
        startAt = Math.max(primary.currentTime, secondary.currentTime);
        controls.hidden = false;
        slider.disabled = true;
        slider.value = 0;
        time.textContent = '';
        failure.textContent = '';
        message.textContent = 'Loading…';
        for (const video of videos) {
            video.pause();
            video.controls = false;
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
        message.textContent = 'Buffering…';
        for (const video of videos) video.pause();
    }

    function resume() {
        if (!waiting || !videos.every(video => video.readyState > 2)) return;
        waiting = false;
        message.textContent = '';
        playBoth();
    }

    // Correct small gaps by changing speed to avoid decoding a new frame on every tick.
    function follow() {
        const gap = primary.currentTime - secondary.currentTime;
        if (Math.abs(gap) > 1) secondary.currentTime = primary.currentTime;
        else secondary.playbackRate = Math.abs(gap) < 0.03 ? 1 : Math.min(2, Math.max(0.5, 1 + gap));
    }

    unlinkButton.addEventListener('click', () => {
        unlink();
        play.focus({ preventScroll: true });
    });
    slider.addEventListener('input', () => seek(slider.valueAsNumber));
    play.addEventListener('click', () => {
        if (playing) return pause();
        setPlaying(true);
        if (controls.hidden) return link();
        if (slider.disabled) {
            message.textContent = 'Loading…';
            return; // The metadata event starts playback.
        }
        if (primary.ended || secondary.ended || primary.currentTime >= duration) seek(0);
        playBoth();
    });

    for (const video of videos) {
        video.addEventListener('loadedmetadata', ready);
        video.addEventListener('error', onError);
        video.querySelector('source').addEventListener('error', onError);
        video.addEventListener('ended', () => {
            if (!playing) return;
            pause();
            seek(duration);
        });
        video.addEventListener('pause', () => {
            if (playing && !waiting && !slider.disabled && video.paused && !video.ended) pause();
        });
        video.addEventListener('waiting', hold);
        video.addEventListener('canplay', resume);
    }
    primary.addEventListener('timeupdate', () => {
        if (controls.hidden || slider.disabled) return;
        updateTime();
        if (playing && !waiting && !primary.seeking && !secondary.seeking) follow();
    });
    return pause;
}

const pausePairs = Array.from(document.querySelectorAll('.sim-panel'), setupPair);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) pausePairs.forEach(pause => pause());
});
