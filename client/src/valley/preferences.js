const key = 'shaft13.options';
const defaults = {
  music: 85,
  ambient: 80,
  effects: 90,
  quality: 'auto',
  timing: true,
  alerts: true,
  still: false,
  zoom: 9,
};
export function preferences() {
  try {
    const values = JSON.parse(localStorage.getItem(key)) || {};
    const result = { ...defaults };
    if (['auto', 'low', 'medium', 'high', 'ultra', 'cinematic'].includes(values.quality)) result.quality = values.quality;
    for (const key of ['timing', 'alerts', 'still']) if (typeof values[key] === 'boolean') result[key] = values[key];
    for (const key of ['ambient', 'music', 'effects', 'zoom']) {
      const n = values[key];
      if (Number.isFinite(n) && (key === 'zoom' ? n >= 5 && n <= 15 : n >= 0 && n <= 100)) result[key] = n;
    }
    return result;
  } catch {
    return { ...defaults };
  }
}
export function savePreferences(options) {
  try {
    localStorage.setItem(key, JSON.stringify(options));
  } catch {
    /* session only */
  }
}
