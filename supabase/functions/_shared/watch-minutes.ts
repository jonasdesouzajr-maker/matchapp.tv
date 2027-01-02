// Both metadata writers use whole minutes, rounded up so an overrun is never hidden.
export function minutes(value: unknown): number | null {
    if (typeof value === 'string') {
        const raw = value.trim();
        if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
        const [whole, fraction] = raw.split('.');
        value = Number(whole) + (/[1-9]/.test(fraction || '') ? 1 : 0);
    }
    return typeof value === 'number' && value > 0 && value <= 1440 ? Math.ceil(value) : null;
}

export function watchRuntime(record: Record<string, unknown>, kind: 'movie'|'tv'): number | null {
    if (kind === 'movie') return minutes(record.runtime);
    if (!Array.isArray(record.episode_run_time)) return null;
    // The provider gives representative episode lengths. A particular episode can vary.
    let longest = 0;
    for (const value of record.episode_run_time) longest = Math.max(longest, minutes(value) || 0);
    return longest || null;
}

export function discoverCap(value: unknown, shortFilm: boolean): number | null {
    const n = typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1440 ? value : null;
    return shortFilm ? Math.min(n ?? 39, 39) : n;
}
