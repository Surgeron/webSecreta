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
