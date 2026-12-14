import * as migration_20261209_164511_initial from './20261209_164511_initial';
import * as migration_20261210_005307_review_fixes from './20261210_005307_review_fixes';
import * as migration_20261210_030030_auth_no_lockout from './20261210_030030_auth_no_lockout';
import * as migration_20261210_085555_day4_booking from './20261210_085555_day4_booking';
import * as migration_20261210_150449_day6_guides from './20261210_150449_day6_guides';
import * as migration_20261214_033418_media_storage_fields from './20261214_033418_media_storage_fields';

export const migrations = [
  {
    up: migration_20261209_164511_initial.up,
    down: migration_20261209_164511_initial.down,
    name: '20261209_164511_initial',
  },
  {
    up: migration_20261210_005307_review_fixes.up,
    down: migration_20261210_005307_review_fixes.down,
    name: '20261210_005307_review_fixes',
  },
  {
    up: migration_20261210_030030_auth_no_lockout.up,
    down: migration_20261210_030030_auth_no_lockout.down,
    name: '20261210_030030_auth_no_lockout',
  },
  {
    up: migration_20261210_085555_day4_booking.up,
    down: migration_20261210_085555_day4_booking.down,
    name: '20261210_085555_day4_booking',
  },
  {
    up: migration_20261210_150449_day6_guides.up,
    down: migration_20261210_150449_day6_guides.down,
    name: '20261210_150449_day6_guides',
  },
  {
    up: migration_20261214_033418_media_storage_fields.up,
    down: migration_20261214_033418_media_storage_fields.down,
    name: '20261214_033418_media_storage_fields'
  },
];
