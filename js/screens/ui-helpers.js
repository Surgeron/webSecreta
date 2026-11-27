const HTML_ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
};

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

export function countUniqueWords(categories) {
    if (!Array.isArray(categories)) return 0;

    const seen = new Set();
    for (const category of categories) {
        if (!Array.isArray(category?.words)) continue;
        for (const rawWord of category.words) {
            const cleanWord = String(rawWord ?? '').trim();
            if (!cleanWord) continue;
            seen.add(cleanWord.toLowerCase());
        }
    }
    return seen.size;
}

function icon(paths, extraClass = '') {
    return `<svg class="icon-svg ${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

export const ICONS = {
    arrowLeft: icon('<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>'),
    arrowRight: icon('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
    arrowUp: icon('<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>'),
    plus: icon('<path d="M12 5v14"/><path d="M5 12h14"/>'),
    minus: icon('<path d="M5 12h14"/>'),
    close: icon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    edit: icon('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/>'),
    trash: icon('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>'),
    lock: icon('<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    check: icon('<path d="M5 12.5 9.5 17 19 7"/>'),
    shuffle: icon('<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'),
    users: icon('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
    layers: icon('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'),
    spark: icon('<path d="M12 3v3"/><path d="M12 18v3"/><path d="m4.9 4.9 2.1 2.1"/><path d="m17 17 2.1 2.1"/><path d="M3 12h3"/><path d="M18 12h3"/><path d="m4.9 19.1 2.1-2.1"/><path d="m17 7 2.1-2.1"/>'),
    alert: icon('<circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/>'),
    brandMark: `
        <svg class="home-brand-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <rect x="8" y="8" width="48" height="48" rx="14" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
            <path d="M22 42L32 18L42 42" stroke="#FF4D3D" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="32" cy="36" r="4.5" stroke="#2DD4BF" stroke-width="2.2"/>
            <circle cx="48" cy="16" r="2.5" fill="#F5C451"/>
        </svg>
    `,
};
