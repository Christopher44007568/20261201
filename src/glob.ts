function globToRegExp(pattern: string): RegExp {
  let source = '^';
  const normalized = pattern.replace(/^\.\//, '').replace(/\\/g, '/');
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character === '*') {
      const isDouble = normalized[index + 1] === '*';
      if (isDouble) {
        const followedBySlash = normalized[index + 2] === '/';
        source += followedBySlash ? '(?:.*/)?' : '.*';
        index += followedBySlash ? 2 : 1;
      } else {
        source += '[^/]*';
      }
      continue;
    }
    if (character === '?') {
      source += '[^/]';
      continue;
    }
    source += character.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`${source}$`, 'i');
}

export function matchesGlob(path: string, pattern: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  if (globToRegExp(pattern).test(normalized)) return true;
  if (!pattern.includes('/')) {
    const name = normalized.slice(normalized.lastIndexOf('/') + 1);
    return globToRegExp(pattern).test(name);
  }
  return false;
}

export function matchesAny(path: string, patterns: string[] = []): boolean {
  return patterns.some((pattern) => matchesGlob(path, pattern));
}

export function matchesScope(path: string, scope = '.'): boolean {
  if (!scope || scope === '.' || scope === '**') return true;
  const normalized = path.replace(/\\/g, '/');
  const cleanScope = scope.replace(/^\.\//, '').replace(/\/$/, '');
  if (!cleanScope.includes('*') && !cleanScope.includes('?')) {
    return normalized === cleanScope || normalized.startsWith(`${cleanScope}/`);
  }
  return matchesGlob(normalized, cleanScope)
    || matchesGlob(`${normalized}/`, cleanScope.replace(/\/$/, '') + '/');
}
