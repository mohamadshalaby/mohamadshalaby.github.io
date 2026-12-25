const filters = document.querySelector('.talk-filters');
const year = document.getElementById('year-filter');
const material = document.getElementById('material-filter');
const count = document.getElementById('talk-count');
const reset = document.getElementById('reset-filters');
const talks = [...document.querySelectorAll('.talk-entry')];

function showRecording(talk, open) {
    const button = talk.querySelector('.recording-toggle');
    if (!button) return;
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const video = panel.querySelector('video');
    if (!open && !video.paused) video.pause();
    panel.hidden = !open;
    button.setAttribute('aria-expanded', open);
    button.textContent = open ? 'Hide video' : 'Show video';
}

for (const talk of talks) {
    const date = talk.querySelector('.talk-date').textContent.trim();
    talk.dataset.year = date.slice(-4);
    const button = talk.querySelector('.recording-toggle');
    if (button) {
        const video = talk.querySelector('video');
        const status = document.createElement('p');
        status.setAttribute('role', 'status');
        video.after(status);
        video.addEventListener('error', () => {
            status.textContent = 'The recording could not play here. Try the direct link or check back later.';
        });
        video.addEventListener('playing', () => { status.textContent = ''; });
        showRecording(talk, false);
        button.hidden = false;
        button.addEventListener('click', () => {
            const open = button.getAttribute('aria-expanded') === 'false';
            for (const item of talks) showRecording(item, open && item === talk);
        });
    }
}

for (const value of new Set(talks.map(talk => talk.dataset.year))) {
    year.add(new Option(value, value));
}

function filterTalks() {
    let visible = 0;
    for (const talk of talks) {
        const matchesYear = !year.value || talk.dataset.year === year.value;
        const matchesMaterial = !material.value || (material.value === 'slides'
            ? talk.querySelector('.slides')
            : talk.querySelector('.recording, .external-recording'));
        talk.hidden = !matchesYear || !matchesMaterial;
        if (talk.hidden) showRecording(talk, false);
        else visible++;
    }
    count.textContent = visible ? visible + (visible === 1 ? ' talk' : ' talks') : 'No matching talks. Try another year or clear the filters.';
}

filters.addEventListener('change', filterTalks);
reset.addEventListener('click', () => {
    year.value = material.value = '';
    filterTalks();
});
filters.hidden = false;
filterTalks();
