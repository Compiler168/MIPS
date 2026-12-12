/**
 * Safe localStorage persistence for user settings, saved programs, and tour status.
 * All operations are wrapped in try/catch so restricted environments never error.
 */

const SETTINGS_KEY = 'mips_sim_settings_v2';
const PROGRAMS_KEY = 'mips_sim_programs_v1';
const TOUR_KEY = 'mips_sim_tour_seen_v1';

const DEFAULT_SETTINGS = Object.freeze({
    stageSpeed: 'very-slow',
    registerFormat: 'dec',
    animationEnabled: true
});

function getStorage() {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage;
        }
    } catch {
        // Ignore restricted storage access
    }
    return null;
}

export function loadSettings() {
    const storage = getStorage();
    if (!storage) {
        return { ...DEFAULT_SETTINGS };
    }
    try {
        const raw = storage.getItem(SETTINGS_KEY);
        if (!raw) {
            return { ...DEFAULT_SETTINGS };
        }
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

export function saveSettings(partial) {
    const storage = getStorage();
    if (!storage) {
        return false;
    }
    try {
        storage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadSettings(), ...partial }));
        return true;
    } catch {
        return false;
    }
}

export function loadSavedPrograms() {
    const storage = getStorage();
    if (!storage) {
        return [];
    }
    try {
        const raw = storage.getItem(PROGRAMS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function saveUserProgram({ name, code }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) {
        return { ok: false, error: 'Enter a program name first.' };
    }

    const storage = getStorage();
    if (!storage) {
        return { ok: false, error: 'Browser storage is unavailable.' };
    }

    try {
        const programs = loadSavedPrograms();
        const idx = programs.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());
        const entry = {
            id: idx >= 0 ? programs[idx].id : `prog_${Date.now()}`,
            name: cleanName,
            code,
            updatedAt: new Date().toISOString()
        };

        if (idx >= 0) {
            programs[idx] = entry;
        } else {
            programs.unshift(entry);
        }

        storage.setItem(PROGRAMS_KEY, JSON.stringify(programs));
        return { ok: true, programs, entry };
    } catch {
        return { ok: false, error: 'Could not save program.' };
    }
}

export function deleteUserProgram(id) {
    const storage = getStorage();
    if (!storage) {
        return [];
    }
    try {
        const remaining = loadSavedPrograms().filter((p) => p.id !== id);
        storage.setItem(PROGRAMS_KEY, JSON.stringify(remaining));
        return remaining;
    } catch {
        return loadSavedPrograms();
    }
}

export function hasSeenTour() {
    const storage = getStorage();
    if (!storage) {
        return false;
    }
    try {
        return storage.getItem(TOUR_KEY) === '1';
    } catch {
        return false;
    }
}

export function markTourSeen() {
    const storage = getStorage();
    if (!storage) {
        return;
    }
    try {
        storage.setItem(TOUR_KEY, '1');
    } catch {
        // Ignore
    }
}
