'use strict';

const numericVersion = /^(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})$/;
const dependencyId = /^[a-z0-9][a-z0-9.-]*(?:\/[a-z0-9][a-z0-9.-]*)*$/;

function comparePackageVersions(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string' ||
      !numericVersion.test(first) || !numericVersion.test(second)) throw Error('Expected a numeric major.minor.patch version.');
  const left = first.split('.').map(Number);
  const right = second.split('.').map(Number);
  return (left[0] - right[0]) || (left[1] - right[1]) || (left[2] - right[2]);
}

function validateDependency(entry) {
  if (!entry || typeof entry.id !== 'string' || entry.id.length > 100 || !dependencyId.test(entry.id)) {
    throw Error('A dependency needs a valid ID.');
  }
  const keys = Object.keys(entry);
  if (keys.length === 2 && Object.hasOwn(entry, 'version') &&
      typeof entry.version === 'string' && numericVersion.test(entry.version)) return;
  if (keys.length === 3 && Object.hasOwn(entry, 'minVersion') && Object.hasOwn(entry, 'maxVersionExclusive') &&
      comparePackageVersions(entry.minVersion, entry.maxVersionExclusive) < 0) return;
  throw Error(entry.id + ': use an exact version or an inclusive minimum with an exclusive maximum.');
}

function resolvePackageDependencies(requested, catalog) {
  if (!Array.isArray(requested) || requested.length > 12) throw Error('A manifest can declare up to 12 dependencies.');
  const active = new Set();
  const resolved = new Map();

  function visit(entry) {
    const found = catalog.get(entry.id);
    if (!found) throw Error('Missing dependency: ' + entry.id + '. Use a build that bundles it.');
    const exact = entry.version !== undefined;
    const matches = exact ? comparePackageVersions(found.version, entry.version) === 0 ||
      (found.compatibleVersions ?? []).includes(entry.version) :
      comparePackageVersions(found.version, entry.minVersion) >= 0 &&
      comparePackageVersions(found.version, entry.maxVersionExclusive) < 0;
    if (!matches) {
      const range = exact ? entry.version : entry.minVersion + ' to below ' + entry.maxVersionExclusive;
      throw Error('Incompatible dependency: ' + entry.id + ' requires ' + range + ', but this build has ' + found.version + '.');
    }
    if (active.has(entry.id)) throw Error('Dependency cycle at ' + entry.id + '.');
    if (resolved.has(entry.id)) return;
    active.add(entry.id);
    visitList(found.dependencies ?? []);
    active.delete(entry.id);
    resolved.set(entry.id, found);
  }

  function visitList(entries) {
    const seen = new Set();
    for (const entry of entries) {
      validateDependency(entry);
      if (seen.has(entry.id)) throw Error('Duplicate dependency: ' + entry.id + '.');
      seen.add(entry.id);
      visit(entry);
    }
  }

  visitList(requested);
  return resolved;
}

if (typeof module === 'object') module.exports = { comparePackageVersions, resolvePackageDependencies };
