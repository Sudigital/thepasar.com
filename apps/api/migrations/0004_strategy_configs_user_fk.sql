alter table strategy_configs
  add constraint strategy_configs_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

create index if not exists strategy_configs_user_created_idx
  on strategy_configs (user_id, created_at desc);
