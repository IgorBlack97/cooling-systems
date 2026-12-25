-- Runs once, when the data volume is created.
CREATE DATABASE IF NOT EXISTS cooling_crm_test;
GRANT ALL PRIVILEGES ON cooling_crm_test.* TO 'cooling'@'%';
