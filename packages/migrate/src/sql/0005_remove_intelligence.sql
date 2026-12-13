-- 分区父表删除列会级联到各月分区。

ALTER TABLE check_snapshots DROP COLUMN IF EXISTS intelligence;

ALTER TABLE check_challenges DROP COLUMN IF EXISTS difficulty;
