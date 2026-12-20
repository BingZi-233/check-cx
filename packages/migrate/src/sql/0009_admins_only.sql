-- 邀请名单里不再有成员。已有成员改为管理员，分组保留不动。

UPDATE admin_users
SET role = 'admin', updated_at = now()
WHERE role <> 'admin';
