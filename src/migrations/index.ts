import * as migration_20261209_164511_initial from './20261209_164511_initial';
import * as migration_20261210_005307_review_fixes from './20261210_005307_review_fixes';

export const migrations = [
  {
    up: migration_20261209_164511_initial.up,
    down: migration_20261209_164511_initial.down,
    name: '20261209_164511_initial',
  },
  {
    up: migration_20261210_005307_review_fixes.up,
    down: migration_20261210_005307_review_fixes.down,
    name: '20261210_005307_review_fixes'
  },
];
