import * as migration_20261214_035931_initial_d1 from './20261214_035931_initial_d1';
import * as migration_20261214_040000_inventory_guards from './20261214_040000_inventory_guards';

export const migrations = [
  {
    up: migration_20261214_035931_initial_d1.up,
    down: migration_20261214_035931_initial_d1.down,
    name: '20261214_035931_initial_d1'
  },
  {
    up: migration_20261214_040000_inventory_guards.up,
    down: migration_20261214_040000_inventory_guards.down,
    name: '20261214_040000_inventory_guards'
  },
];
