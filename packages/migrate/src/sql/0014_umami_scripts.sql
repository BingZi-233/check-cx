-- 跟踪代码和记录器代码分别开关。

ALTER TABLE runtime_settings
  ADD COLUMN IF NOT EXISTS umami_tracker_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS umami_recorder_enabled boolean NOT NULL DEFAULT false;
