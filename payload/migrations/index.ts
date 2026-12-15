import * as migration_20261215_022348_initial from './20261215_022348_initial';
import * as migration_20261215_033822_storage_object_key from './20261215_033822_storage_object_key';

export const migrations = [
  {
    up: migration_20261215_022348_initial.up,
    down: migration_20261215_022348_initial.down,
    name: '20261215_022348_initial',
  },
  {
    up: migration_20261215_033822_storage_object_key.up,
    down: migration_20261215_033822_storage_object_key.down,
    name: '20261215_033822_storage_object_key'
  },
];
