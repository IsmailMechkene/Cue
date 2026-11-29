// Finds a guide step's control on a fresh snapshot without asking the model, so the ring can
// appear as soon as the screen is read. Guide steps name controls by their exact label
// ("Click Font in the Format menu"); when exactly one clickable control carries the longest
// label the step names, that's it. Anything less certain returns null and waits for the server,
// which checks every step anyway. Pure (unit-tested).

const CLICKABLE = new Set([
  'Button', 'CheckBox', 'ComboBox', 'Edit', 'Hyperlink', 'ListItem', 'MenuItem', 'RadioButton',
  'SplitButton', 'TabItem', 'TreeItem', 'DataItem', 'HeaderItem',
]);
const MIN_LENGTH = 2;

/** "&Font..." → "font": no access-key ampersand, trailing dots or extra spaces, lower case. */
function label(name) {
  return String(name ?? '')
    .replace(/&(?=\S)/g, '')
    .replace(/(\.\.\.|…)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** True when `phrase` appears in `text` as whole words. */
function names(text, phrase) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(text);
}

/**
 * The id of the one clickable, enabled element whose label the step names, or null.
 * @param {string} say the step's instruction
 * @param {{ id: string, name?: string, role?: string, enabled?: boolean }[]} elements
 * @returns {string | null}
 */
function matchStep(say, elements) {
  const text = label(say);
  let best = '';
  /** @type {string[]} */
  let ids = [];
  let tied = false;
  for (const el of elements ?? []) {
    if (!CLICKABLE.has(el.role) || el.enabled === false) continue;
    const l = label(el.name);
    if (l.length < MIN_LENGTH || !names(text, l)) continue;
    if (l.length > best.length) {
      best = l;
      ids = [el.id];
      tied = false;
    } else if (l === best) {
      ids.push(el.id);
    } else if (l.length === best.length) {
      tied = true; // two different labels of the same length: can't tell which one is meant
    }
  }
  return ids.length === 1 && !tied ? ids[0] : null;
}

module.exports = { matchStep, label };
